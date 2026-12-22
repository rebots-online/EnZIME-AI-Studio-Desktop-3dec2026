pub mod analytics;
pub mod billing;
pub mod ipc;
mod reader_resources;
pub mod settings;
pub mod shared_storage;
pub mod state;
pub mod store;
pub mod models;
pub mod shared_files;
pub mod notes;
pub mod fulltext;

use std::path::PathBuf;

use state::AppState;
use tauri::Manager;

/// Resolve the M1 database location. Prefers the platform app-data directory
/// (via the Tauri path resolver); falls back to a directory next to the
/// current executable for dev runs where the resolver is unavailable.
fn resolve_db_path(app: &tauri::App) -> Result<PathBuf, Box<dyn std::error::Error>> {
    let dir = match app.path().app_data_dir() {
        Ok(d) => d,
        Err(_) => {
            let exe = std::env::current_exe()?;
            exe.parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(|| PathBuf::from("."))
        }
    };
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("enzime.db"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    reader_resources::register(tauri::Builder::default())
        .plugin(tauri_plugin_opener::init())
        // Registers the Android Kotlin class `mba.robin.enzime.
        // SharedStoragePlugin` with Tauri's mobile plugin boundary and keeps
        // its PluginHandle for shared-storage volume enumeration and access
        // recovery. Desktop registers nothing.
        .plugin(shared_storage::init())
        // Registers the Android Kotlin class `mba.robin.enzime.RevenueCatPlugin`
        // (Google Play purchases). Desktop registers nothing.
        .plugin(store::init())
        .setup(|app| {
            let db_path = resolve_db_path(app)?;
            let conn = storage_sqlite::open_with_pragmas(&db_path)
                .map_err(|e| Box::<dyn std::error::Error>::from(e.to_string()))?;
            storage_sqlite::MigrationRunner::new(&conn)
                .apply_initial()
                .map_err(|e| Box::<dyn std::error::Error>::from(e.to_string()))?;
            storage_sqlite::apply_dyndon_schema(&conn)?;
            // The app-data directory holds the private profile/SQLite/
            // annotation state; the large-resource roots are owned by
            // shared_storage. Resolve it from the Tauri path API; fall back
            // to the DB's parent dir for dev runs where the resolver is
            // unavailable.
            let app_data_dir = match app.path().app_data_dir() {
                Ok(d) => d,
                Err(_) => db_path
                    .parent()
                    .map(|p| p.to_path_buf())
                    .unwrap_or_else(|| PathBuf::from(".")),
            };
            let state = AppState::new(conn, app_data_dir)
                .map_err(|e| Box::<dyn std::error::Error>::from(e.to_string()))?;
            // The local private layer must exist before the first note is
            // taken; creating it at boot keeps every command path simple.
            state
                .annotations
                .ensure_local_layer()
                .map_err(|e| Box::<dyn std::error::Error>::from(e.to_string()))?;
            tauri::async_runtime::block_on(ipc::dyndon::restore_dyndon_archives(&state))?;
            // Paid capabilities come from the last verified artifact — offline.
            tauri::async_runtime::block_on(billing::load_active(&state))?;
            app.manage(state);
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let state = handle.state::<AppState>();
                billing::refresh_in_background(&state).await;
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ipc::app_bootstrap,
            ipc::home_snapshot,
            ipc::readiness_get,
            ipc::reader_open,
            ipc::reader_article,
            ipc::reader_search_titles,
            ipc::reader_search_text,
            // M1 Library / DynDon vertical (§14.4 wire contract).
            ipc::storage_roots_list,
            ipc::shared_storage_request_access,
            models::shared_model_ensure,
            shared_files::zim_save,
            shared_files::zim_read,
            shared_files::zim_read_range,
            shared_files::zim_exists,
            shared_files::zim_remove,
            shared_files::zim_sha256,
            shared_files::zim_list,
            shared_files::zim_stream_begin,
            shared_files::zim_stream_chunk,
            shared_files::zim_stream_commit,
            notes::notes_list,
            notes::note_put,
            ipc::pack_list,
            ipc::catalog_search,
            ipc::install_plan,
            ipc::install_start,
            ipc::install_cancel,
            ipc::job_list,
            // Annotation vertical (§14.4 notes contract) — multimodal-notes USP.
            ipc::annotations::annotation_list,
            reader_resources::annotation_assets_list,
            ipc::annotations::annotation_create,
            ipc::annotations::annotation_update,
            ipc::annotations::annotation_delete,
            ipc::annotations::annotation_restore,
            ipc::annotations::annotation_asset_begin,
            ipc::annotations::annotation_asset_chunk,
            ipc::annotations::annotation_asset_commit,
            ipc::annotations::notebook_tree,
            ipc::annotations::notebook_create,
            ipc::annotations::notebook_update,
            ipc::annotations::tag_list,
            ipc::annotations::tag_create,
            ipc::annotations::sidecar_layers,
            ipc::annotations::sidecar_import_plan,
            ipc::annotations::sidecar_import_commit,
            // Billing + offline entitlement (§13, §14.4 entitlement_*).
            billing::billing_status,
            billing::billing_plans,
            billing::billing_checkout,
            billing::billing_portal,
            billing::entitlement_decisions,
            billing::entitlement_refresh,
            billing::entitlement_restore,
            // Google Play purchases through RevenueCat (Android).
            store::store_status,
            store::store_configure,
            store::store_customer,
            store::store_offerings,
            store::store_purchase,
            store::store_restore,
            store::store_identify,
            store::store_present_paywall,
            // Opt-in GA4 analytics.
            analytics::analytics_state,
            analytics::analytics_set_consent,
            analytics::analytics_track,
            // Interface state and links (DOCS/ARCHITECTURE.md §7.5).
            ipc::settings_get,
            ipc::settings_set,
            ipc::shell_open_external,
            ipc::shell_free_bytes,
            ipc::pack_remove,
            ipc::export_save_text,
        ])
        .run(tauri::generate_context!())
        .expect("error while running EnZIME Reader");
}
