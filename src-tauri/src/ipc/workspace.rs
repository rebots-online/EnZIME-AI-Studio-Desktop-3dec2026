//! Commands the redesigned interface needs and the vendored shell did not
//! have (DOCS/ARCHITECTURE.md §7.5): the interface's own state as JSON in the
//! §6.2 `settings` table, and opening a link outside the app.

use super::*;

/// Keys the interface may read and write. Shell-owned settings (billing,
/// analytics consent, storage policy) use other keys and stay out of reach.
const INTERFACE_KEY_PREFIX: &str = "ui.";

fn interface_key(key: &str) -> Result<String, String> {
    let trimmed = key.trim();
    let valid = !trimmed.is_empty()
        && trimmed.len() <= 96
        && trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.');
    if !valid {
        return Err(format!(
            "settings_key_invalid: '{key}' is not a key the interface can store under \
             (1 to 96 letters, digits, '.', '_' or '-')."
        ));
    }
    Ok(format!("{INTERFACE_KEY_PREFIX}{trimmed}"))
}

fn json_value_type(value: &serde_json::Value) -> &'static str {
    match value {
        serde_json::Value::Bool(_) => "boolean",
        serde_json::Value::Number(n) if n.is_i64() || n.is_u64() => "integer",
        serde_json::Value::Number(_) => "number",
        serde_json::Value::String(_) => "string",
        serde_json::Value::Array(_) => "array",
        // The table has no 'null' type; a stored null is kept as an empty object.
        serde_json::Value::Object(_) | serde_json::Value::Null => "object",
    }
}

/// `settings_get({ key })`. Returns the stored JSON text, or `null` when the
/// key was never written.
#[tauri::command]
pub async fn settings_get(
    state: tauri::State<'_, AppState>,
    key: String,
) -> Result<Option<String>, String> {
    let stored_key = interface_key(&key)?;
    let conn = state.conn.clone();
    tokio::task::spawn_blocking(move || -> Result<Option<String>, String> {
        let g = conn.lock().map_err(err_str)?;
        g.query_row(
            "SELECT value_json FROM settings WHERE key = ?1",
            params![stored_key],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(err_str)
    })
    .await
    .map_err(err_str)?
}

/// `settings_set({ key, valueJson })`. Replaces the whole value. `valueJson`
/// must be valid JSON text.
#[tauri::command]
pub async fn settings_set(
    state: tauri::State<'_, AppState>,
    key: String,
    value_json: String,
) -> Result<(), String> {
    let stored_key = interface_key(&key)?;
    let parsed: serde_json::Value = serde_json::from_str(&value_json).map_err(|e| {
        format!("settings_value_invalid: the value for '{key}' is not valid JSON ({e}).")
    })?;
    let (value_type, stored_json) = match parsed {
        serde_json::Value::Null => ("object", "{}".to_string()),
        ref other => (json_value_type(other), value_json),
    };
    let conn = state.conn.clone();
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let g = conn.lock().map_err(err_str)?;
        g.execute(
            "INSERT INTO settings (key, value_json, value_type, updated_at_ms)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json,
                 value_type = excluded.value_type, updated_at_ms = excluded.updated_at_ms",
            params![stored_key, stored_json, value_type, now_ms()],
        )
        .map_err(err_str)?;
        Ok(())
    })
    .await
    .map_err(err_str)?
}

/// `shell_open_external({ url })`. Opens an `https` address in the device's
/// own browser or store app. Any other scheme is refused.
#[tauri::command]
pub async fn shell_open_external(app: tauri::AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") || trimmed.len() > 2048 {
        return Err("open_external_refused: only https addresses can be opened from here.".into());
    }
    app.opener()
        .open_url(trimmed, None::<&str>)
        .map_err(|e| format!("open_external_failed: the link did not open ({e})."))
}

/// `shell_free_bytes()`. Free bytes on the volume holding the app's private
/// data (where the interface's own small books and notes live), or `null`
/// when the system does not report it.
#[tauri::command]
pub async fn shell_free_bytes(state: tauri::State<'_, AppState>) -> Result<Option<u64>, String> {
    Ok(fs2::available_space(&state.app_data_dir).ok())
}

/// `pack_remove({ packId })`. Takes an installed book off the device and
/// returns the bytes freed. Notes, bookmarks and reading positions made in
/// the book are kept.
#[tauri::command]
pub async fn pack_remove(
    state: tauri::State<'_, AppState>,
    pack_id: String,
) -> Result<u64, String> {
    let freed = dyndon::remove_dyndon_pack(&state, &pack_id).await?;
    // Its word index goes with it; a failure here leaves only unused rows.
    let db = crate::fulltext::db_path(&state.app_data_dir);
    let pack = pack_id.clone();
    let _ = tokio::task::spawn_blocking(move || {
        crate::fulltext::open(&db).and_then(|c| crate::fulltext::forget(&c, &pack))
    })
    .await;
    Ok(freed)
}

/// `export_save_text({ filename, content })`. Writes a UTF-8 text file the
/// person asked for (notes backup, theme file) into the device's Downloads
/// folder, or Documents when there is no Downloads folder, and returns the
/// full path it was written to.
#[tauri::command]
pub async fn export_save_text(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    filename: String,
    content: String,
) -> Result<String, String> {
    use tauri::Manager;
    let name = filename.trim();
    let valid = !name.is_empty()
        && name.len() <= 120
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_');
    if !valid {
        return Err(format!(
            "export_name_invalid: '{filename}' is not a file name the app can save under."
        ));
    }
    let mut folders = Vec::new();
    if let Ok(dir) = app.path().download_dir() {
        folders.push(dir);
    }
    if let Ok(dir) = app.path().document_dir() {
        folders.push(dir);
    }
    folders.push(state.app_data_dir.join("exports"));
    let mut last_error = String::new();
    for folder in folders {
        if let Err(error) = tokio::fs::create_dir_all(&folder).await {
            last_error = error.to_string();
            continue;
        }
        let target = folder.join(name);
        let partial = folder.join(format!("{name}.part"));
        let written = async {
            tokio::fs::write(&partial, content.as_bytes()).await?;
            tokio::fs::rename(&partial, &target).await
        }
        .await;
        match written {
            Ok(()) => return Ok(target.to_string_lossy().into_owned()),
            Err(error) => {
                let _ = tokio::fs::remove_file(&partial).await;
                last_error = error.to_string();
            }
        }
    }
    Err(format!(
        "export_failed: the file was not saved ({last_error}). Free some space and save it again."
    ))
}
