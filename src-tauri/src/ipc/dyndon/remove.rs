//! Taking an installed book off the device (`pack_remove`).
//!
//! The `packs` row stays: bookmarks, reading positions and annotations hang
//! off it and must outlive the book file. What goes is the stored payload on
//! disk, the `pack_locations` rows that point at it, and the active-version
//! pointer, so `pack_list` stops listing the book.
use super::*;

/// Removes every stored payload of `pack_id` and returns the bytes freed.
pub async fn remove_dyndon_pack(state: &AppState, pack_id: &str) -> Result<u64, String> {
    let locations = {
        let conn = state.conn.lock().map_err(err_str)?;
        let known: Option<String> = conn
            .query_row(
                "SELECT pack_id FROM packs WHERE pack_id=?1",
                [pack_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(err_str)?;
        if known.is_none() {
            return Err("pack_not_found: that book is not on this device.".into());
        }
        let mut query = conn
            .prepare(
                "SELECT l.pack_version_id,l.storage_root_id,l.relative_path,l.byte_length \
                 FROM pack_locations l JOIN pack_versions v ON v.pack_version_id=l.pack_version_id \
                 WHERE v.pack_id=?1",
            )
            .map_err(err_str)?;
        let rows = query
            .query_map([pack_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, u64>(3)?,
                ))
            })
            .map_err(err_str)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(err_str)?
    };

    // Let go of the open archive and its store before the files go.
    state.archives.lock().map_err(err_str)?.remove(pack_id);

    let mut freed = 0u64;
    for (version, root, relative, bytes) in &locations {
        let record = DynDonPlanRecord {
            install_plan_id: String::new(),
            pack_id: pack_id.to_string(),
            pack_version_id: version.clone(),
            destination_storage_root_id: root.clone(),
            store_relative_path: relative.clone(),
            summary: PlanSummary {
                selected_count: 0,
                selected_bytes: 0,
                skipped_count: 0,
                metadata_reserved_bytes: 0,
                workspace_reserved_bytes: 0,
                disk_budget_bytes: 0,
            },
        };
        // A location whose storage is detached or whose folder is already gone
        // has nothing left to delete; its row is still cleared below.
        let Ok(store_path) = persistence::path(state, &record) else {
            continue;
        };
        state
            .dyndon_stores
            .lock()
            .map_err(err_str)?
            .remove(&store_path);
        match tokio::fs::remove_dir_all(&store_path).await {
            Ok(()) => freed += bytes,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => {
                return Err(format!(
                    "pack_remove_failed: the book's files could not be deleted ({error}). \
                     Nothing else was changed."
                ));
            }
        }
    }

    let mut conn = state.conn.lock().map_err(err_str)?;
    let tx = conn.transaction().map_err(err_str)?;
    tx.execute(
        "DELETE FROM pack_locations WHERE pack_version_id IN \
         (SELECT pack_version_id FROM pack_versions WHERE pack_id=?1)",
        [pack_id],
    )
    .map_err(err_str)?;
    tx.execute(
        "UPDATE packs SET active_pack_version_id=NULL,updated_at_ms=?2 WHERE pack_id=?1",
        params![pack_id, now_ms()],
    )
    .map_err(err_str)?;
    tx.commit().map_err(err_str)?;
    Ok(freed)
}
