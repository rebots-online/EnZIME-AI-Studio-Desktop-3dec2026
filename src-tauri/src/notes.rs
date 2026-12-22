//! This app's notes and annotations, in its private storage.
//!
//! Notes, highlights, photos, sketches and voice notes belong to this app
//! alone, so they live under the app's own data folder, not in the shared
//! `mba.robin` folder that holds ZIM files and models:
//!
//! ```text
//! <app data>/annotations/notes/<note id>.json    one note per file
//! ```
//!
//! A note file is a `mba.robin.annotations.note.v1` record: the note itself in
//! the `mba.robin.annotations.v1` `AnchoredNote` shape, plus `savedAt` (ISO
//! time) and `originApp`. Deleting a note writes a record with `deleted: true`.
//! When two records for one note meet, the later `savedAt` wins.
//!
//! Version 1.35.66109 wrote notes into the shared folder. Each time the notes
//! are listed, records there whose `originApp` is this app are copied into
//! private storage, read back and compared, and only then removed from the
//! shared folder. Other apps' records are never touched.
//!
//! Every write goes to a temporary file, is flushed and renamed into place, so
//! a crash never leaves half a note.

use std::fs;
use std::path::{Path, PathBuf};

use crate::shared_files::write_atomic;
use crate::state::AppState;

const NOTES: &str = "annotations/notes";
const NOTE_FORMAT: &str = "mba.robin.annotations.note.v1";
/// This app's id, from `.env` through `build.rs`.
pub const THIS_APP: &str = env!("VITE_APP_NAMESPACE");

/// A note id is letters, digits, `-` and `_`.
pub fn valid_note_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 128 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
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
        return Err(format!("notes_invalid: '{id}' is not a note id"));
    }
    if record.get("format").and_then(|v| v.as_str()) != Some("mba.robin.annotations.note.v1") {
        return Err("notes_invalid: a note record needs format mba.robin.annotations.note.v1".into());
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

/// Copies this app's notes out of the shared folders into private storage.
/// A shared record is removed only after its private copy reads back equal,
/// or when private storage already holds a newer record for that note.
/// Returns how many shared records were brought back.
pub fn bring_back_from_shared(private: &Path, shared: &[PathBuf], this_app: &str) -> usize {
    let mut moved = 0;
    for root in shared {
        let dir = root.join(NOTES);
        let Ok(entries) = fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let Some(id) = name.strip_suffix(".json") else { continue };
            if !valid_note_id(id) {
                continue;
            }
            let Ok(text) = fs::read_to_string(&path) else { continue };
            let Ok(record) = serde_json::from_str::<serde_json::Value>(&text) else { continue };
            if record.get("format").and_then(|v| v.as_str()) != Some(NOTE_FORMAT)
                || record.get("originApp").and_then(|v| v.as_str()) != Some(this_app)
            {
                continue;
            }
            let mine = private.join(NOTES).join(format!("{id}.json"));
            let kept_newer = match fs::read_to_string(&mine).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
                Some(have) if saved_at(&have) >= saved_at(&record) => true,
                _ => {
                    if put_note(private, &[private.to_path_buf()], id, &record).is_err() {
                        continue;
                    }
                    false
                }
            };
            let safe = kept_newer
                || fs::read_to_string(&mine)
                    .ok()
                    .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
                    .is_some_and(|copy| copy == record);
            if safe && fs::remove_file(&path).is_ok() {
                moved += 1;
            }
        }
    }
    moved
}

/// The private notes folder's root: the app's own data folder.
fn private_root(state: &AppState) -> PathBuf {
    state.app_data_dir.clone()
}

/// Every shared root this or an older version may have written notes to.
async fn shared_roots(state: &AppState) -> Vec<PathBuf> {
    let mut all: Vec<PathBuf> = state.shared_storage.roots().await.map(|r| r.into_iter().map(|r| r.path).collect()).unwrap_or_default();
    all.push(state.shared_storage.primary().path.clone());
    for p in state.shared_storage.legacy_read_roots(&state.app_data_dir) {
        all.push(p);
    }
    all.dedup();
    all
}

#[tauri::command]
pub async fn notes_list(state: tauri::State<'_, AppState>) -> Result<Vec<serde_json::Value>, String> {
    let private = private_root(&state);
    let shared = shared_roots(&state).await;
    bring_back_from_shared(&private, &shared, THIS_APP);
    Ok(list_notes(&[private]))
}

#[tauri::command]
pub async fn note_put(state: tauri::State<'_, AppState>, id: String, record: serde_json::Value) -> Result<bool, String> {
    let private = private_root(&state);
    put_note(&private, &[private.clone()], &id, &record)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn note(id: &str, app: &str, saved: &str, text: &str) -> serde_json::Value {
        json!({"format": NOTE_FORMAT, "originApp": app, "savedAt": saved,
               "note": {"id": id, "zimId": "a.zim", "htmlContent": text}})
    }

    #[test]
    fn note_ids_are_checked() {
        assert!(valid_note_id("note-123_a"));
        assert!(!valid_note_id("../x"));
        assert!(!valid_note_id(""));
    }

    /// Notes are kept in private storage; an older edit cannot overwrite a newer one.
    #[test]
    fn notes_stay_private_and_newest_wins() {
        let dir = tempfile::tempdir().unwrap();
        let private = dir.path().join("app-data");
        let only = vec![private.clone()];
        assert!(put_note(&private, &only, "n1", &note("n1", "me", "2026-12-22T10:00:00Z", "first")).unwrap());
        assert!(put_note(&private, &only, "n1", &note("n1", "me", "2026-12-22T11:00:00Z", "second")).unwrap());
        assert!(!put_note(&private, &only, "n1", &note("n1", "me", "2026-12-22T10:30:00Z", "stale")).unwrap());
        assert_eq!(list_notes(&only)[0]["note"]["htmlContent"], "second");
        assert!(private.join("annotations/notes/n1.json").exists());
        let leftovers: Vec<_> = fs::read_dir(private.join("annotations/notes")).unwrap().flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).collect();
        assert!(leftovers.is_empty());
    }

    /// Notes the last version put in the shared folder come back to private
    /// storage without loss; another app's notes there are left alone.
    #[test]
    fn shared_notes_from_the_last_version_come_back() {
        let dir = tempfile::tempdir().unwrap();
        let private = dir.path().join("app-data");
        let shared = dir.path().join("mba.robin");
        let roots = vec![shared.clone()];
        put_note(&shared, &roots, "a", &note("a", "me", "2026-12-22T09:00:00Z", "from 1.35")).unwrap();
        put_note(&shared, &roots, "b", &note("b", "me", "2026-12-22T09:00:00Z", "older shared")).unwrap();
        put_note(&shared, &roots, "c", &note("c", "other.app", "2026-12-22T09:00:00Z", "not mine")).unwrap();
        put_note(&private, &[private.clone()], "b", &note("b", "me", "2026-12-22T12:00:00Z", "newer private")).unwrap();

        assert_eq!(bring_back_from_shared(&private, &roots, "me"), 2);
        let mine = list_notes(&[private.clone()]);
        assert_eq!(mine.len(), 2);
        let text = |id: &str| mine.iter().find(|r| r["note"]["id"] == id).unwrap()["note"]["htmlContent"].clone();
        assert_eq!(text("a"), "from 1.35");
        assert_eq!(text("b"), "newer private");
        assert!(!shared.join("annotations/notes/a.json").exists());
        assert!(!shared.join("annotations/notes/b.json").exists());
        assert!(shared.join("annotations/notes/c.json").exists());
        // Running again changes nothing.
        assert_eq!(bring_back_from_shared(&private, &roots, "me"), 0);
    }

    /// After a restart the same files are read back; a half-written temporary
    /// file from a crash is ignored and the last complete note stays.
    #[test]
    fn restart_reads_back_and_ignores_partial_writes() {
        let dir = tempfile::tempdir().unwrap();
        let private = dir.path().join("app-data");
        let only = vec![private.clone()];
        put_note(&private, &only, "n2", &note("n2", "me", "2026-12-22T09:00:00Z", "kept")).unwrap();
        fs::write(private.join("annotations/notes/.n2.json.1.2.tmp"), b"{\"format\":").unwrap();
        fs::write(private.join("annotations/notes/broken.json"), b"not json").unwrap();
        let seen = list_notes(&only);
        assert_eq!(seen.len(), 1);
        assert_eq!(seen[0]["note"]["htmlContent"], "kept");
        let mut gone = note("n2", "me", "2026-12-22T12:00:00Z", "");
        gone["deleted"] = json!(true);
        put_note(&private, &only, "n2", &gone).unwrap();
        assert_eq!(list_notes(&only)[0]["deleted"], true);
    }
}
