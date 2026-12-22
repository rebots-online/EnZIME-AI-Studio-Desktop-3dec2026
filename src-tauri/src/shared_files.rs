//! ZIM files in the shared `mba.robin` folder, so every one of our apps on the
//! device uses the same copy and nothing is downloaded twice.
//!
//! Layout under each shared root (the internal root is written; every root,
//! plus the older read-only roots, is read):
//!
//! ```text
//! <root>/zim/<name>.zim    imported and cut-to-size ZIM files
//! ```
//!
//! Every write goes to a temporary file in the same folder, is flushed to
//! disk and then renamed over the target, so a crash or a second app never
//! leaves half a file. Notes and annotations are this app's own and live in
//! its private storage (`notes.rs`); credentials, purchase state and
//! analytics stay in the app's private settings too.

use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::ipc::{InvokeBody, Request, Response};

use crate::shared_storage::StorageMedium;
use crate::state::AppState;

const ZIMS: &str = "zim";
/// A ZIM name is one plain file name ending `.zim`.
pub fn valid_zim(name: &str) -> bool {
    name.ends_with(".zim")
        && name.len() <= 255
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0'])
        && name != ".zim"
}

/// Writes `bytes` to `target` through a flushed temporary file and a rename.
pub fn write_atomic(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let dir = target.parent().ok_or("shared_files_invalid: no folder")?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let tmp = dir.join(format!(
        ".{}.{}.{}.tmp",
        target.file_name().and_then(|n| n.to_str()).unwrap_or("file"),
        std::process::id(),
        nanos
    ));
    let result = (|| {
        let mut f = File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(bytes).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
        drop(f);
        fs::rename(&tmp, target).map_err(|e| e.to_string())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let mut f = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        let n = f.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

/// The folder written to first, then every folder read from, in order.
async fn roots(state: &AppState) -> Result<(PathBuf, Vec<PathBuf>), String> {
    let found = state.shared_storage.roots().await?;
    let primary = found
        .iter()
        .find(|r| r.medium == StorageMedium::Internal)
        .map(|r| r.path.clone())
        .unwrap_or_else(|| state.shared_storage.primary().path.clone());
    let mut all = vec![primary.clone()];
    for p in found.into_iter().map(|r| r.path).chain(state.shared_storage.legacy_read_roots(&state.app_data_dir)) {
        if !all.contains(&p) {
            all.push(p);
        }
    }
    Ok((primary, all))
}

/// The first copy of a ZIM found in the read roots.
pub fn find_zim(roots: &[PathBuf], name: &str) -> Option<PathBuf> {
    roots.iter().map(|r| r.join(ZIMS).join(name)).find(|p| p.is_file())
}

/// Saves a ZIM unless an identical copy is already there. A different ZIM
/// under the same name is never overwritten: that would take it from another app.
pub fn save_zim(primary: &Path, roots: &[PathBuf], name: &str, bytes: &[u8]) -> Result<(), String> {
    if !valid_zim(name) {
        return Err(format!("shared_files_invalid: '{name}' is not a ZIM file name"));
    }
    let digest = hex::encode(Sha256::digest(bytes));
    if let Some(existing) = find_zim(roots, name) {
        if sha256_file(&existing)? == digest {
            return Ok(());
        }
        return Err(format!(
            "shared_zim_name_taken: another ZIM called '{name}' is already in the shared folder. Rename the file and try again."
        ));
    }
    let target = primary.join(ZIMS).join(name);
    write_atomic(&target, bytes)?;
    if sha256_file(&target)? != digest {
        let _ = fs::remove_file(&target);
        return Err("shared_zim_write_failed: the saved copy did not match. Check free space and try again.".into());
    }
    Ok(())
}

pub fn read_range(path: &Path, offset: u64, length: u64) -> Result<Vec<u8>, String> {
    let mut f = File::open(path).map_err(|e| e.to_string())?;
    f.seek(SeekFrom::Start(offset)).map_err(|e| e.to_string())?;
    let mut buf = Vec::with_capacity(length.min(64 << 20) as usize);
    f.take(length).read_to_end(&mut buf).map_err(|e| e.to_string())?;
    Ok(buf)
}

#[tauri::command]
pub async fn zim_save(state: tauri::State<'_, AppState>, request: Request<'_>) -> Result<(), String> {
    // The name travels hex-encoded: a header carries only plain ASCII.
    let name = request
        .headers()
        .get("x-zim-name-hex")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| hex::decode(v).ok())
        .and_then(|v| String::from_utf8(v).ok())
        .ok_or("shared_files_invalid: the ZIM name is missing")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("shared_files_invalid: the ZIM bytes are missing".into());
    };
    let (primary, all) = roots(&state).await?;
    save_zim(&primary, &all, &name, bytes)
}

/// The whole ZIM. Fails with `shared_zim_missing` when no folder holds it.
/// ZIMs too big to pass in one piece arrive in chunks into a staging file next
/// to the shelf, then are checked and renamed into place by `zim_stream_commit`.
static STREAMS: std::sync::Mutex<Option<std::collections::HashMap<String, (PathBuf, PathBuf, PathBuf, Vec<PathBuf>)>>> =
    std::sync::Mutex::new(None);

/// Places a staged file: an identical copy already there wins, a different ZIM
/// under the same name is refused, otherwise the staged file is renamed in.
pub fn place_staged(staged: &Path, target: &Path, roots: &[PathBuf], name: &str) -> Result<(), String> {
    let digest = sha256_file(staged)?;
    if let Some(existing) = find_zim(roots, name) {
        let _ = fs::remove_file(staged);
        if sha256_file(&existing)? == digest {
            return Ok(());
        }
        return Err(format!(
            "shared_zim_name_taken: another ZIM called '{name}' is already in the shared folder. Rename the file and try again."
        ));
    }
    File::open(staged).and_then(|f| f.sync_all()).map_err(|e| e.to_string())?;
    fs::rename(staged, target).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn zim_stream_begin(state: tauri::State<'_, AppState>, name: String) -> Result<String, String> {
    if !valid_zim(&name) {
        return Err(format!("shared_files_invalid: '{name}' is not a ZIM file name"));
    }
    let (primary, all) = roots(&state).await?;
    let dir = primary.join(ZIMS);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let token = format!("{}-{}", std::process::id(), nanos);
    let staged = dir.join(format!(".{name}.{token}.part"));
    File::create(&staged).map_err(|e| e.to_string())?;
    STREAMS
        .lock()
        .map_err(|_| "shared_files_busy")?
        .get_or_insert_with(Default::default)
        .insert(token.clone(), (staged, dir.join(&name), PathBuf::from(&name), all));
    Ok(token)
}

#[tauri::command]
pub async fn zim_stream_chunk(request: Request<'_>) -> Result<(), String> {
    let token = request
        .headers()
        .get("x-stream-token")
        .and_then(|v| v.to_str().ok())
        .ok_or("shared_files_invalid: the stream token is missing")?
        .to_string();
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("shared_files_invalid: the chunk bytes are missing".into());
    };
    let staged = STREAMS
        .lock()
        .map_err(|_| "shared_files_busy")?
        .as_ref()
        .and_then(|m| m.get(&token).map(|e| e.0.clone()))
        .ok_or("shared_files_invalid: unknown stream")?;
    let mut f = fs::OpenOptions::new().append(true).open(&staged).map_err(|e| e.to_string())?;
    f.write_all(bytes).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn zim_stream_commit(token: String, cancel: Option<bool>) -> Result<(), String> {
    let (staged, target, name, roots) = STREAMS
        .lock()
        .map_err(|_| "shared_files_busy")?
        .as_mut()
        .and_then(|m| m.remove(&token))
        .ok_or("shared_files_invalid: unknown stream")?;
    if cancel.unwrap_or(false) {
        let _ = fs::remove_file(&staged);
        return Ok(());
    }
    let name = name.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || place_staged(&staged, &target, &roots, &name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn zim_read(state: tauri::State<'_, AppState>, name: String) -> Result<Response, String> {
    let (_, all) = roots(&state).await?;
    let path = valid_zim(&name)
        .then(|| find_zim(&all, &name))
        .flatten()
        .ok_or("shared_zim_missing: the ZIM file is no longer on this device.")?;
    Ok(Response::new(fs::read(path).map_err(|e| e.to_string())?))
}

#[tauri::command]
pub async fn zim_read_range(
    state: tauri::State<'_, AppState>,
    name: String,
    offset: u64,
    length: u64,
) -> Result<Response, String> {
    let (_, all) = roots(&state).await?;
    let path = find_zim(&all, &name).ok_or("shared_zim_missing: the ZIM file is no longer on this device.")?;
    Ok(Response::new(read_range(&path, offset, length)?))
}

#[tauri::command]
pub async fn zim_exists(state: tauri::State<'_, AppState>, name: String) -> Result<bool, String> {
    if !valid_zim(&name) {
        return Ok(false);
    }
    let (_, all) = roots(&state).await?;
    Ok(find_zim(&all, &name).is_some())
}

#[tauri::command]
pub async fn zim_remove(state: tauri::State<'_, AppState>, name: String) -> Result<(), String> {
    if !valid_zim(&name) {
        return Ok(());
    }
    let (primary, _) = roots(&state).await?;
    let path = primary.join(ZIMS).join(&name);
    match fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub async fn zim_sha256(state: tauri::State<'_, AppState>, name: String) -> Result<String, String> {
    let (_, all) = roots(&state).await?;
    let path = find_zim(&all, &name).ok_or("shared_zim_missing: the ZIM file is no longer on this device.")?;
    sha256_file(&path)
}

#[derive(Serialize)]
pub struct SharedZim {
    pub name: String,
    pub bytes: u64,
}

/// Every ZIM in the shared folders, so the app can show ones another app added.
#[tauri::command]
pub async fn zim_list(state: tauri::State<'_, AppState>) -> Result<Vec<SharedZim>, String> {
    let (_, all) = roots(&state).await?;
    let mut out: Vec<SharedZim> = Vec::new();
    for root in all {
        let Ok(entries) = fs::read_dir(root.join(ZIMS)) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if valid_zim(&name) && !out.iter().any(|b| b.name == name) {
                if let Ok(meta) = entry.metadata() {
                    if meta.is_file() {
                        out.push(SharedZim { name, bytes: meta.len() });
                    }
                }
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_checked() {
        assert!(valid_zim("field-guide.zim"));
        assert!(!valid_zim("../x.zim"));
        assert!(!valid_zim("a/b.zim"));
        assert!(!valid_zim(".zim"));
        assert!(!valid_zim("notes.txt"));
    }

    /// Two apps on one device: one saves a ZIM, the other sees it, and neither
    /// can overwrite the other's different ZIM of the same name.
    #[test]
    fn two_apps_share_zims() {
        let dir = tempfile::tempdir().unwrap();
        let shared = dir.path().join("mba.robin");
        let roots = vec![shared.clone()];

        save_zim(&shared, &roots, "guide.zim", b"ZIM\x04first").unwrap();
        // The second app sees the same file and an identical save is a no-op.
        assert_eq!(find_zim(&roots, "guide.zim").unwrap(), shared.join("zim/guide.zim"));
        save_zim(&shared, &roots, "guide.zim", b"ZIM\x04first").unwrap();
        // A different ZIM under that name is refused, never overwritten.
        let err = save_zim(&shared, &roots, "guide.zim", b"ZIM\x04other").unwrap_err();
        assert!(err.starts_with("shared_zim_name_taken"));
        assert_eq!(fs::read(shared.join("zim/guide.zim")).unwrap(), b"ZIM\x04first");
        assert_eq!(read_range(&shared.join("zim/guide.zim"), 4, 3).unwrap(), b"fir");

        // No temporary files are left behind.
        let leftovers: Vec<_> = fs::read_dir(shared.join("zim")).unwrap().flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).collect();
        assert!(leftovers.is_empty());
    }

    /// A big ZIM arrives in pieces and is placed only when complete.
    #[test]
    fn staged_zim_is_placed_whole() {
        let dir = tempfile::tempdir().unwrap();
        let shared = dir.path().join("mba.robin");
        let roots = vec![shared.clone()];
        fs::create_dir_all(shared.join("zim")).unwrap();
        let staged = shared.join("zim/.big.zim.1.part");
        fs::write(&staged, b"ZIM\x04part one").unwrap();
        fs::OpenOptions::new().append(true).open(&staged).unwrap().write_all(b" part two").unwrap();
        assert!(list_zims_named(&roots).is_empty());
        place_staged(&staged, &shared.join("zim/big.zim"), &roots, "big.zim").unwrap();
        assert_eq!(fs::read(shared.join("zim/big.zim")).unwrap(), b"ZIM\x04part one part two");
        assert!(!staged.exists());
    }

    fn list_zims_named(roots: &[PathBuf]) -> Vec<PathBuf> {
        roots.iter().filter_map(|r| find_zim(&[r.clone()], "big.zim")).collect()
    }
}
