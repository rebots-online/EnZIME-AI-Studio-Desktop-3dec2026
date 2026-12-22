//! Shared model library: model files used by several `mba.robin.*` apps are
//! kept once in the shared storage root and reused by every app.
//!
//! Layout (identical to SanctissiMissa's desktop `model_store.rs`, so the two
//! apps find each other's files):
//!
//! ```text
//! <shared root>/models/sha256/<digest>/<fileName>   the bytes
//! <shared root>/models/sha256/<digest>/meta.json    {"bytes","fileName","completeAt"}
//! <shared root>/models/sha256/<digest>/.complete    written after the digest check
//! <shared root>/models/staging/<key>/<fileName>     download in progress
//! <shared root>/locks/<key>.lock                    cross-app writer lock (TTL steal)
//! ```
//!
//! Because the store is content-addressed, an app also needs to know which
//! digest a named Hugging Face file has without going online. That mapping
//! lives in a small index beside the store, written by whichever app first
//! fetched the file:
//!
//! ```text
//! <shared root>/models/hf/<owner>__<repo>.json
//!   {"repo": "...", "files": {"onnx/model_quantized.onnx": {"sha256": "...", "bytes": n}}}
//! ```
//!
//! Lookup order for each file: every shared root's index → the digest folder
//! with its `.complete` marker → reuse. Only files that no app has stored yet
//! are downloaded, into the primary root.
//!
//! The shared root is `SharedStoragePolicy` (Android `/storage/emulated/0/mba.robin`,
//! desktop the per-user data folder shared with the other apps).

use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{Emitter, Manager};

use crate::state::AppState;

/// Where model files come from (APP_MODEL_BASE_URL in .env).
const MODEL_BASE: &str = env!("APP_MODEL_BASE_URL");
/// A writer that has not touched its lock for this long is presumed gone.
const LOCK_TTL: Duration = Duration::from_secs(10 * 60);

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct IndexEntry {
    sha256: String,
    bytes: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct RepoIndex {
    repo: String,
    #[serde(default)]
    files: BTreeMap<String, IndexEntry>,
}

/// One resolved file, returned to the interface.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedModelFile {
    pub file: String,
    pub path: String,
    pub sha256: String,
    pub bytes: u64,
    /// True when the file was already in shared storage (this app or another).
    pub reused: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress<'a> {
    repo: &'a str,
    file: &'a str,
    loaded: u64,
    total: u64,
}

#[derive(Deserialize)]
struct TreeEntry {
    #[serde(rename = "type")]
    kind: String,
    path: String,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    lfs: Option<TreeLfs>,
}

#[derive(Deserialize)]
struct TreeLfs {
    oid: String,
    size: u64,
}

fn valid_repo(repo: &str) -> bool {
    let mut parts = repo.split('/');
    let ok = |p: Option<&str>| {
        p.map(|s| !s.is_empty() && s != "." && s != ".." && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b)))
            .unwrap_or(false)
    };
    ok(parts.next()) && ok(parts.next()) && parts.next().is_none()
}

fn valid_file(file: &str) -> bool {
    !file.is_empty()
        && !file.starts_with('/')
        && file.split('/').all(|p| {
            !p.is_empty() && p != "." && p != ".." && p.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        })
}

fn file_name(file: &str) -> &str {
    file.rsplit('/').next().unwrap_or(file)
}

fn index_path(root: &Path, repo: &str) -> PathBuf {
    root.join("models").join("hf").join(format!("{}.json", repo.replace('/', "__")))
}

fn digest_dir(root: &Path, sha256: &str) -> PathBuf {
    root.join("models").join("sha256").join(sha256)
}

fn read_index(root: &Path, repo: &str) -> RepoIndex {
    fs::read_to_string(index_path(root, repo))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| RepoIndex { repo: repo.to_string(), files: BTreeMap::new() })
}

fn write_index(root: &Path, repo: &str, file: &str, entry: &IndexEntry) -> Result<(), String> {
    let path = index_path(root, repo);
    fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
    // Re-read just before writing so entries another app added meanwhile stay.
    let mut index = read_index(root, repo);
    index.repo = repo.to_string();
    index.files.insert(file.to_string(), entry.clone());
    let tmp = path.with_extension(format!("json.{}.tmp", std::process::id()));
    fs::write(&tmp, serde_json::to_vec_pretty(&index).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

/// The stored object for `entry`, if a complete and intact copy exists under `root`.
fn stored(root: &Path, entry: &IndexEntry, name: &str) -> Option<PathBuf> {
    let dir = digest_dir(root, &entry.sha256);
    if !dir.join(".complete").is_file() {
        return None;
    }
    let path = dir.join(name);
    let meta = fs::metadata(&path).ok()?;
    (meta.is_file() && meta.len() == entry.bytes).then_some(path)
}

fn find_existing(roots: &[PathBuf], repo: &str, file: &str) -> Option<(PathBuf, IndexEntry)> {
    let name = file_name(file);
    roots.iter().find_map(|root| {
        let index = read_index(root, repo);
        let entry = index.files.get(file)?;
        stored(root, entry, name).map(|p| (p, entry.clone()))
    })
}

struct Lock(PathBuf, String);

impl Lock {
    fn acquire(root: &Path, key: &str) -> Result<Self, String> {
        let dir = root.join("locks");
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = dir.join(format!("{key}.lock"));
        let token = format!(
            "{}-{}",
            std::process::id(),
            SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_millis()
        );
        for _ in 0..2 {
            match fs::OpenOptions::new().write(true).create_new(true).open(&path) {
                Ok(mut f) => {
                    f.write_all(token.as_bytes()).ok();
                    return Ok(Self(path, token));
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                    let stale = fs::metadata(&path)
                        .and_then(|m| m.modified())
                        .map(|m| m.elapsed().unwrap_or(Duration::ZERO) > LOCK_TTL)
                        .unwrap_or(false);
                    if stale {
                        fs::remove_file(&path).ok();
                        continue;
                    }
                    return Err("shared_model_busy: another app is downloading this file right now. Try again in a minute.".into());
                }
                Err(e) => return Err(e.to_string()),
            }
        }
        Err("shared_model_busy: another app is downloading this file right now. Try again in a minute.".into())
    }
}

impl Drop for Lock {
    fn drop(&mut self) {
        if fs::read_to_string(&self.0).map(|t| t == self.1).unwrap_or(false) {
            fs::remove_file(&self.0).ok();
        }
    }
}

async fn fetch_tree(client: &reqwest::Client, repo: &str) -> Result<BTreeMap<String, TreeEntry>, String> {
    let url = format!("{MODEL_BASE}/api/models/{repo}/tree/main?recursive=true");
    let resp = client.get(&url).send().await.map_err(|e| format!("shared_model_offline: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("shared_model_unavailable: the model list answered {}", resp.status()));
    }
    let body = resp.bytes().await.map_err(|e| format!("shared_model_offline: {e}"))?;
    let entries: Vec<TreeEntry> = serde_json::from_slice(&body).map_err(|e| e.to_string())?;
    Ok(entries.into_iter().filter(|e| e.kind == "file").map(|e| (e.path.clone(), e)).collect())
}

async fn download(
    app: &tauri::AppHandle,
    client: &reqwest::Client,
    root: &Path,
    repo: &str,
    file: &str,
    expected: Option<(&str, u64)>,
) -> Result<(PathBuf, IndexEntry), String> {
    let name = file_name(file);
    let key: String = format!("{repo}__{file}")
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '.' { c } else { '_' })
        .collect();
    let _lock = Lock::acquire(root, &key)?;

    // Another app may have finished it while we waited for the lock.
    if let Some(found) = find_existing(&[root.to_path_buf()], repo, file) {
        return Ok(found);
    }
    if let Some((sha, bytes)) = expected {
        let entry = IndexEntry { sha256: sha.to_string(), bytes };
        if let Some(path) = stored(root, &entry, name) {
            write_index(root, repo, file, &entry)?;
            return Ok((path, entry));
        }
    }

    let staging = root.join("models").join("staging").join(&key);
    fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    let part = staging.join(name);
    let url = format!("{MODEL_BASE}/{repo}/resolve/main/{file}");
    let mut resp = client.get(&url).send().await.map_err(|e| format!("shared_model_offline: {e}"))?;
    if !resp.status().is_success() {
        fs::remove_dir_all(&staging).ok();
        return Err(format!("shared_model_unavailable: {file} answered {}", resp.status()));
    }
    let total = resp.content_length().or(expected.map(|e| e.1)).unwrap_or(0);
    let mut out = fs::File::create(&part).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut loaded = 0u64;
    let mut last_emit = 0u64;
    loop {
        let chunk = match resp.chunk().await {
            Ok(Some(c)) => c,
            Ok(None) => break,
            Err(e) => {
                drop(out);
                fs::remove_dir_all(&staging).ok();
                return Err(format!("shared_model_offline: the download of {file} stopped ({e})"));
            }
        };
        hasher.update(&chunk);
        out.write_all(&chunk).map_err(|e| e.to_string())?;
        loaded += chunk.len() as u64;
        if loaded - last_emit >= 1 << 20 || (total > 0 && loaded == total) {
            last_emit = loaded;
            app.emit("shared-model-progress", Progress { repo, file, loaded, total }).ok();
        }
    }
    out.sync_all().map_err(|e| e.to_string())?;
    drop(out);

    let digest = hex::encode(hasher.finalize());
    if let Some((sha, bytes)) = expected {
        if digest != sha || loaded != bytes {
            fs::remove_dir_all(&staging).ok();
            return Err(format!("shared_model_corrupt: {file} did not match its published digest"));
        }
    }
    let entry = IndexEntry { sha256: digest.clone(), bytes: loaded };
    let published = digest_dir(root, &digest);
    let target = published.join(name);
    if stored(root, &entry, name).is_none() {
        fs::create_dir_all(&published).map_err(|e| e.to_string())?;
        fs::rename(&part, &target).map_err(|e| e.to_string())?;
        let meta = serde_json::json!({
            "bytes": loaded,
            "fileName": name,
            "completeAt": SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_millis() as u64,
        });
        fs::write(published.join("meta.json"), meta.to_string()).map_err(|e| e.to_string())?;
        fs::write(published.join(".complete"), "1").map_err(|e| e.to_string())?;
    }
    fs::remove_dir_all(&staging).ok();
    write_index(root, repo, file, &entry)?;
    Ok((target, entry))
}

/// Resolve `files` of the Hugging Face repository `repo` to local paths in
/// shared storage, reusing what any app already stored and downloading the
/// rest once. Emits `shared-model-progress` while downloading.
#[tauri::command]
pub async fn shared_model_ensure(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    repo: String,
    files: Vec<String>,
) -> Result<Vec<SharedModelFile>, String> {
    if !valid_repo(&repo) {
        return Err(format!("shared_model_invalid: '{repo}' is not a model repository name"));
    }
    if let Some(bad) = files.iter().find(|f| !valid_file(f)) {
        return Err(format!("shared_model_invalid: '{bad}' is not a file in a model repository"));
    }
    let roots = state.shared_storage.roots().await?;
    // The internal root as the platform reports it now (Android may name a
    // different primary volume than the compiled default).
    let primary = roots
        .iter()
        .find(|r| r.medium == crate::shared_storage::StorageMedium::Internal)
        .map(|r| r.path.clone())
        .unwrap_or_else(|| state.shared_storage.primary().path.clone());
    let roots: Vec<PathBuf> = roots
        .into_iter()
        .map(|r| r.path)
        .chain(state.shared_storage.legacy_read_roots(&state.app_data_dir))
        .collect();
    fs::create_dir_all(&primary).map_err(|e| {
        format!("shared_storage_unavailable: cannot create '{}' ({e})", primary.display())
    })?;
    let mut search = vec![primary.clone()];
    search.extend(roots.into_iter().filter(|r| *r != primary));

    let mut out = Vec::with_capacity(files.len());
    let mut missing = Vec::new();
    for file in &files {
        match find_existing(&search, &repo, file) {
            Some((path, entry)) => out.push(SharedModelFile {
                file: file.clone(),
                path: path.to_string_lossy().into_owned(),
                sha256: entry.sha256,
                bytes: entry.bytes,
                reused: true,
            }),
            None => missing.push(file.clone()),
        }
    }
    if missing.is_empty() {
        return allow_reads(&app, out);
    }

    let client = reqwest::Client::builder()
        .user_agent(concat!("EnZIME-Reader/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let tree = fetch_tree(&client, &repo).await?;
    for file in missing {
        let listed = tree
            .get(&file)
            .ok_or_else(|| format!("shared_model_unavailable: {repo} has no file {file}"))?;
        let expected = listed.lfs.as_ref().map(|l| (l.oid.as_str(), l.size));
        let (path, entry) = download(&app, &client, &primary, &repo, &file, expected).await?;
        if expected.is_none() && entry.bytes != listed.size {
            return Err(format!("shared_model_corrupt: {file} is not the size the model list gives"));
        }
        out.push(SharedModelFile {
            file,
            path: path.to_string_lossy().into_owned(),
            sha256: entry.sha256,
            bytes: entry.bytes,
            reused: false,
        });
    }
    allow_reads(&app, out)
}

/// Let the web view read exactly these files through the asset protocol.
/// A root on an SD card or an older location may fall outside the static
/// scope in `tauri.conf.json`, so each resolved file is allowed by path.
fn allow_reads(app: &tauri::AppHandle, files: Vec<SharedModelFile>) -> Result<Vec<SharedModelFile>, String> {
    let scope = app.asset_protocol_scope();
    for f in &files {
        scope.allow_file(&f.path).map_err(|e| e.to_string())?;
    }
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_checked() {
        assert!(valid_repo("onnx-community/Kokoro-82M-v1.0-ONNX"));
        assert!(!valid_repo("../x"));
        assert!(!valid_repo("a/b/c"));
        assert!(valid_file("onnx/model_quantized.onnx"));
        assert!(valid_file("voices/af_heart.bin"));
        assert!(!valid_file("../secret"));
        assert!(!valid_file("/etc/passwd"));
        assert!(!valid_file("a//b"));
    }

    #[test]
    fn reuses_an_object_another_app_published() {
        let root = std::env::temp_dir().join(format!("enzime-models-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let digest = "ab".repeat(32);
        let dir = digest_dir(&root, &digest);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("af_heart.bin"), b"voice").unwrap();
        fs::write(dir.join(".complete"), "1").unwrap();
        let repo = "onnx-community/Kokoro-82M-v1.0-ONNX";
        write_index(&root, repo, "voices/af_heart.bin", &IndexEntry { sha256: digest.clone(), bytes: 5 }).unwrap();
        let (path, entry) = find_existing(&[root.clone()], repo, "voices/af_heart.bin").unwrap();
        assert_eq!(entry.sha256, digest);
        assert_eq!(path, dir.join("af_heart.bin"));
        assert!(find_existing(&[root.clone()], repo, "voices/am_adam.bin").is_none());
        fs::remove_dir_all(&root).ok();
    }
}
