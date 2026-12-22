//! Books and notes in the shared `mba.robin` folder, so every one of our apps
//! on the device sees the same copy.
//!
//! Layout under each shared root (the internal root is written; every root,
//! plus the older read-only roots, is read):
//!
//! ```text
//! <root>/zim/<book>.zim                      imported and cut-to-size books
//! <root>/annotations/notes/<note id>.json    one note per file
//! ```
//!
//! A note file is a `mba.robin.annotations.note.v1` record: the note itself in
//! the `mba.robin.annotations.v1` `AnchoredNote` shape, plus `savedAt` (ISO
//! time) and `originApp`. Deleting a note writes a record with `deleted: true`
//! so another app's copy does not bring it back. When two apps change the
//! same note, the record with the later `savedAt` wins.
//!
//! Every write goes to a temporary file in the same folder, is flushed to
//! disk and then renamed over the target, so a crash or a second app never
//! leaves half a file. Credentials, purchase state and analytics are not here:
//! they stay in the app's private settings.

use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::ipc::{InvokeBody, Request, Response};

use crate::shared_storage::StorageMedium;
use crate::state::AppState;

const BOOKS: &str = "zim";
const NOTES: &str = "annotations/notes";

/// A book name is one plain file name ending `.zim`.
pub fn valid_book(name: &str) -> bool {
    name.ends_with(".zim")
        && name.len() <= 255
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0'])
        && name != ".zim"
}

/// A note id is letters, digits, `-` and `_`.
pub fn valid_note_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 128 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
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

/// The first copy of a book found in the read roots.
pub fn find_book(roots: &[PathBuf], name: &str) -> Option<PathBuf> {
    roots.iter().map(|r| r.join(BOOKS).join(name)).find(|p| p.is_file())
}

/// Saves a book unless an identical copy is already there. A different book
/// under the same name is never overwritten: that would take it from another app.
pub fn save_book(primary: &Path, roots: &[PathBuf], name: &str, bytes: &[u8]) -> Result<(), String> {
    if !valid_book(name) {
        return Err(format!("shared_files_invalid: '{name}' is not a book file name"));
    }
    let digest = hex::encode(Sha256::digest(bytes));
    if let Some(existing) = find_book(roots, name) {
        if sha256_file(&existing)? == digest {
            return Ok(());
        }
        return Err(format!(
            "shared_book_name_taken: another book called '{name}' is already in the shared folder. Rename the file and try again."
        ));
    }
    let target = primary.join(BOOKS).join(name);
    write_atomic(&target, bytes)?;
    if sha256_file(&target)? != digest {
        let _ = fs::remove_file(&target);
        return Err("shared_book_write_failed: the saved copy did not match. Check free space and try again.".into());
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
pub async fn book_save(state: tauri::State<'_, AppState>, request: Request<'_>) -> Result<(), String> {
    // The name travels hex-encoded: a header carries only plain ASCII.
    let name = request
        .headers()
        .get("x-book-name-hex")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| hex::decode(v).ok())
        .and_then(|v| String::from_utf8(v).ok())
        .ok_or("shared_files_invalid: the book name is missing")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("shared_files_invalid: the book bytes are missing".into());
    };
    let (primary, all) = roots(&state).await?;
    save_book(&primary, &all, &name, bytes)
}

/// The whole book. Fails with `shared_book_missing` when no folder holds it.
/// Books too big to pass in one piece arrive in chunks into a staging file next
/// to the shelf, then are checked and renamed into place by `book_stream_commit`.
static STREAMS: std::sync::Mutex<Option<std::collections::HashMap<String, (PathBuf, PathBuf, PathBuf, Vec<PathBuf>)>>> =
    std::sync::Mutex::new(None);

/// Places a staged file: an identical copy already there wins, a different book
/// under the same name is refused, otherwise the staged file is renamed in.
pub fn place_staged(staged: &Path, target: &Path, roots: &[PathBuf], name: &str) -> Result<(), String> {
    let digest = sha256_file(staged)?;
    if let Some(existing) = find_book(roots, name) {
        let _ = fs::remove_file(staged);
        if sha256_file(&existing)? == digest {
            return Ok(());
        }
        return Err(format!(
            "shared_book_name_taken: another book called '{name}' is already in the shared folder. Rename the file and try again."
        ));
    }
    File::open(staged).and_then(|f| f.sync_all()).map_err(|e| e.to_string())?;
    fs::rename(staged, target).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn book_stream_begin(state: tauri::State<'_, AppState>, name: String) -> Result<String, String> {
    if !valid_book(&name) {
        return Err(format!("shared_files_invalid: '{name}' is not a book file name"));
    }
    let (primary, all) = roots(&state).await?;
    let dir = primary.join(BOOKS);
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
pub async fn book_stream_chunk(request: Request<'_>) -> Result<(), String> {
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
pub async fn book_stream_commit(token: String, cancel: Option<bool>) -> Result<(), String> {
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
pub async fn book_read(state: tauri::State<'_, AppState>, name: String) -> Result<Response, String> {
    let (_, all) = roots(&state).await?;
    let path = valid_book(&name)
        .then(|| find_book(&all, &name))
        .flatten()
        .ok_or("shared_book_missing: the book file is no longer on this device.")?;
    Ok(Response::new(fs::read(path).map_err(|e| e.to_string())?))
}

#[tauri::command]
pub async fn book_read_range(
    state: tauri::State<'_, AppState>,
    name: String,
    offset: u64,
    length: u64,
) -> Result<Response, String> {
    let (_, all) = roots(&state).await?;
    let path = find_book(&all, &name).ok_or("shared_book_missing: the book file is no longer on this device.")?;
    Ok(Response::new(read_range(&path, offset, length)?))
}

#[tauri::command]
pub async fn book_exists(state: tauri::State<'_, AppState>, name: String) -> Result<bool, String> {
    if !valid_book(&name) {
        return Ok(false);
    }
    let (_, all) = roots(&state).await?;
    Ok(find_book(&all, &name).is_some())
}

#[tauri::command]
pub async fn book_remove(state: tauri::State<'_, AppState>, name: String) -> Result<(), String> {
    if !valid_book(&name) {
        return Ok(());
    }
    let (primary, _) = roots(&state).await?;
    let path = primary.join(BOOKS).join(&name);
    match fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub async fn book_sha256(state: tauri::State<'_, AppState>, name: String) -> Result<String, String> {
    let (_, all) = roots(&state).await?;
    let path = find_book(&all, &name).ok_or("shared_book_missing: the book file is no longer on this device.")?;
    sha256_file(&path)
}

#[derive(Serialize)]
pub struct SharedBook {
    pub name: String,
    pub bytes: u64,
}

/// Every book in the shared folders, so the app can show ones another app added.
#[tauri::command]
pub async fn book_list(state: tauri::State<'_, AppState>) -> Result<Vec<SharedBook>, String> {
    let (_, all) = roots(&state).await?;
    let mut out: Vec<SharedBook> = Vec::new();
    for root in all {
        let Ok(entries) = fs::read_dir(root.join(BOOKS)) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if valid_book(&name) && !out.iter().any(|b| b.name == name) {
                if let Ok(meta) = entry.metadata() {
                    if meta.is_file() {
                        out.push(SharedBook { name, bytes: meta.len() });
                    }
                }
            }
        }
    }
    Ok(out)
}

/// The `savedAt` of a note record, or "" when it has none.
fn saved_at(record: &serde_json::Value) -> String {
    record.get("savedAt").and_then(|v| v.as_str()).unwrap_or("").to_string()
}

/// All note records, newest record per note id across the read roots.
pub fn list_notes(roots: &[PathBuf]) -> Vec<serde_json::Value> {
    let mut best: std::collections::BTreeMap<String, serde_json::Value> = Default::default();
    for root in roots {
        let Ok(entries) = fs::read_dir(root.join(NOTES)) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let Some(id) = name.strip_suffix(".json") else { continue };
            if !valid_note_id(id) {
                continue;
            }
            let Ok(text) = fs::read_to_string(entry.path()) else { continue };
            let Ok(record) = serde_json::from_str::<serde_json::Value>(&text) else { continue };
            if record.get("format").and_then(|v| v.as_str()) != Some("mba.robin.annotations.note.v1") {
                continue;
            }
            match best.get(id) {
                Some(have) if saved_at(have) >= saved_at(&record) => {}
                _ => {
                    best.insert(id.to_string(), record);
                }
            }
        }
    }
    best.into_values().collect()
}

/// Writes one note record unless the folder already holds a newer one.
/// Returns false when a newer record from another app was kept.
pub fn put_note(primary: &Path, roots: &[PathBuf], id: &str, record: &serde_json::Value) -> Result<bool, String> {
    if !valid_note_id(id) {
        return Err(format!("shared_files_invalid: '{id}' is not a note id"));
    }
    if record.get("format").and_then(|v| v.as_str()) != Some("mba.robin.annotations.note.v1") {
        return Err("shared_files_invalid: a note record needs format mba.robin.annotations.note.v1".into());
    }
    let incoming = saved_at(record);
    for root in roots {
        if let Ok(text) = fs::read_to_string(root.join(NOTES).join(format!("{id}.json"))) {
            if let Ok(have) = serde_json::from_str::<serde_json::Value>(&text) {
                if saved_at(&have) > incoming {
                    return Ok(false);
                }
            }
        }
    }
    let bytes = serde_json::to_vec_pretty(record).map_err(|e| e.to_string())?;
    write_atomic(&primary.join(NOTES).join(format!("{id}.json")), &bytes)?;
    Ok(true)
}

#[tauri::command]
pub async fn notes_list(state: tauri::State<'_, AppState>) -> Result<Vec<serde_json::Value>, String> {
    let (_, all) = roots(&state).await?;
    Ok(list_notes(&all))
}

#[tauri::command]
pub async fn note_put(state: tauri::State<'_, AppState>, id: String, record: serde_json::Value) -> Result<bool, String> {
    let (primary, all) = roots(&state).await?;
    put_note(&primary, &all, &id, &record)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn note(id: &str, saved: &str, text: &str) -> serde_json::Value {
        json!({"format": "mba.robin.annotations.note.v1", "originApp": "test", "savedAt": saved,
               "note": {"id": id, "zimId": "a.zim", "htmlContent": text}})
    }

    #[test]
    fn names_are_checked() {
        assert!(valid_book("field-guide.zim"));
        assert!(!valid_book("../x.zim"));
        assert!(!valid_book("a/b.zim"));
        assert!(!valid_book(".zim"));
        assert!(!valid_book("notes.txt"));
        assert!(valid_note_id("note-123_a"));
        assert!(!valid_note_id("../x"));
        assert!(!valid_note_id(""));
    }

    /// Two apps on one device: one saves a book and a note, the other sees both,
    /// and neither can overwrite the other's different book of the same name.
    #[test]
    fn two_apps_share_books_and_notes() {
        let dir = tempfile::tempdir().unwrap();
        let shared = dir.path().join("mba.robin");
        let roots = vec![shared.clone()];

        save_book(&shared, &roots, "guide.zim", b"ZIM\x04first").unwrap();
        // The second app sees the same file and an identical save is a no-op.
        assert_eq!(find_book(&roots, "guide.zim").unwrap(), shared.join("zim/guide.zim"));
        save_book(&shared, &roots, "guide.zim", b"ZIM\x04first").unwrap();
        // A different book under that name is refused, never overwritten.
        let err = save_book(&shared, &roots, "guide.zim", b"ZIM\x04other").unwrap_err();
        assert!(err.starts_with("shared_book_name_taken"));
        assert_eq!(fs::read(shared.join("zim/guide.zim")).unwrap(), b"ZIM\x04first");
        assert_eq!(read_range(&shared.join("zim/guide.zim"), 4, 3).unwrap(), b"fir");

        assert!(put_note(&shared, &roots, "n1", &note("n1", "2026-12-22T10:00:00Z", "app one")).unwrap());
        let seen = list_notes(&roots);
        assert_eq!(seen.len(), 1);
        assert_eq!(seen[0]["note"]["htmlContent"], "app one");
        // The second app edits it later; the first app's older copy is refused.
        assert!(put_note(&shared, &roots, "n1", &note("n1", "2026-12-22T11:00:00Z", "app two")).unwrap());
        assert!(!put_note(&shared, &roots, "n1", &note("n1", "2026-12-22T10:30:00Z", "stale")).unwrap());
        assert_eq!(list_notes(&roots)[0]["note"]["htmlContent"], "app two");
        // No temporary files are left behind.
        let leftovers: Vec<_> = fs::read_dir(shared.join("annotations/notes")).unwrap().flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).collect();
        assert!(leftovers.is_empty());
    }

    /// A big book arrives in pieces and is placed only when complete.
    #[test]
    fn staged_book_is_placed_whole() {
        let dir = tempfile::tempdir().unwrap();
        let shared = dir.path().join("mba.robin");
        let roots = vec![shared.clone()];
        fs::create_dir_all(shared.join("zim")).unwrap();
        let staged = shared.join("zim/.big.zim.1.part");
        fs::write(&staged, b"ZIM\x04part one").unwrap();
        fs::OpenOptions::new().append(true).open(&staged).unwrap().write_all(b" part two").unwrap();
        assert!(list_books_named(&roots).is_empty());
        place_staged(&staged, &shared.join("zim/big.zim"), &roots, "big.zim").unwrap();
        assert_eq!(fs::read(shared.join("zim/big.zim")).unwrap(), b"ZIM\x04part one part two");
        assert!(!staged.exists());
    }

    fn list_books_named(roots: &[PathBuf]) -> Vec<PathBuf> {
        roots.iter().filter_map(|r| find_book(&[r.clone()], "big.zim")).collect()
    }

    /// After a restart the same files are read back; a half-written temporary
    /// file from a crash is ignored and the last complete note stays.
    #[test]
    fn restart_reads_back_and_ignores_partial_writes() {
        let dir = tempfile::tempdir().unwrap();
        let shared = dir.path().join("mba.robin");
        let roots = vec![shared.clone()];
        put_note(&shared, &roots, "n2", &note("n2", "2026-12-22T09:00:00Z", "kept")).unwrap();
        fs::write(shared.join("annotations/notes/.n2.json.1.2.tmp"), b"{\"format\":").unwrap();
        fs::write(shared.join("annotations/notes/broken.json"), b"not json").unwrap();
        let seen = list_notes(&roots);
        assert_eq!(seen.len(), 1);
        assert_eq!(seen[0]["note"]["htmlContent"], "kept");
        // Deletion is a record, so an older copy elsewhere cannot bring the note back.
        let other = dir.path().join("card/mba.robin");
        let both = vec![shared.clone(), other.clone()];
        put_note(&other, &[other.clone()], "n2", &note("n2", "2026-12-22T08:00:00Z", "old copy")).unwrap();
        let mut gone = note("n2", "2026-12-22T12:00:00Z", "");
        gone["deleted"] = json!(true);
        put_note(&shared, &both, "n2", &gone).unwrap();
        assert_eq!(list_notes(&both)[0]["deleted"], true);
    }
}
