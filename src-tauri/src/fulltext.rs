//! Full-text search across installed ZIMs.
//!
//! The README promises "Offline Full-Text Search: Search across all mounted
//! offline archives and personal notes simultaneously". Title search alone
//! does not do that, so each installed ZIM gets a word index built on the
//! device: an SQLite FTS5 table of every article's plain text.
//!
//! The index is derived data that only this app reads, so it lives in the
//! app's private data directory (`fulltext.db`), never in the shared folder.
//! It is built in the background the first time a ZIM is searched, a batch
//! at a time, so searching works while it grows; `complete` says whether the
//! whole ZIM has been read yet. Removing a ZIM removes its rows.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};

use domain::identity::ArticleKey;
use futures_util::StreamExt;
use ports::zim::{ZimArchive, ZimEntryKind};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

/// Rows written per transaction while indexing.
const BATCH: usize = 200;
/// Longest text kept per article; enough for any search, bounded on disk.
const MAX_BODY_CHARS: usize = 200_000;

/// ZIMs whose index is being built right now, so one build runs per ZIM.
fn running() -> &'static Mutex<HashSet<String>> {
    static RUNNING: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    RUNNING.get_or_init(|| Mutex::new(HashSet::new()))
}

pub fn db_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("fulltext.db")
}

/// Open the index, creating its tables on first use.
pub fn open(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA busy_timeout=5000;
         CREATE VIRTUAL TABLE IF NOT EXISTS fulltext_articles USING fts5(
             title, body,
             pack_id UNINDEXED, article_key UNINDEXED,
             tokenize = 'unicode61 remove_diacritics 2'
         );
         CREATE TABLE IF NOT EXISTS fulltext_packs(
             pack_id TEXT PRIMARY KEY,
             complete INTEGER NOT NULL DEFAULT 0,
             indexed INTEGER NOT NULL DEFAULT 0,
             updated_at_ms INTEGER NOT NULL
         );",
    )
    .map_err(|e| e.to_string())?;
    Ok(conn)
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TextHit {
    pub article_key: String,
    pub title: String,
    /// A short stretch of the article around the match, plain text.
    pub snippet: String,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TextSearchPage {
    pub pack_id: String,
    pub items: Vec<TextHit>,
    pub has_more: bool,
    /// False while the ZIM is still being read into the index.
    pub complete: bool,
    /// Articles in the index so far.
    pub indexed: u64,
}

/// Turn what the person typed into an FTS5 query: every word must appear,
/// and the last word may be unfinished. Quotes keep FTS5 syntax out.
pub fn match_expression(query: &str) -> Option<String> {
    let words: Vec<String> = query
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(|w| w.to_lowercase())
        .collect();
    if words.is_empty() {
        return None;
    }
    let last = words.len() - 1;
    Some(
        words
            .iter()
            .enumerate()
            .map(|(i, w)| if i == last { format!("\"{w}\"*") } else { format!("\"{w}\"") })
            .collect::<Vec<_>>()
            .join(" "),
    )
}

/// Search one ZIM's index. Pure over the database, so it is tested without
/// an archive.
pub fn search(
    conn: &Connection,
    pack_id: &str,
    query: &str,
    offset: u32,
    limit: u32,
) -> Result<TextSearchPage, String> {
    let (complete, indexed) = conn
        .query_row(
            "SELECT complete, indexed FROM fulltext_packs WHERE pack_id=?1",
            [pack_id],
            |r| Ok((r.get::<_, i64>(0)? != 0, r.get::<_, i64>(1)? as u64)),
        )
        .optional()
        .map_err(|e| e.to_string())?
        .unwrap_or((false, 0));
    let mut items = Vec::new();
    let mut has_more = false;
    if let Some(expr) = match_expression(query) {
        let mut stmt = conn
            .prepare(
                "SELECT article_key, title,
                        snippet(fulltext_articles, 1, '', '', '…', 16)
                   FROM fulltext_articles
                  WHERE fulltext_articles MATCH ?1 AND pack_id = ?2
                  ORDER BY bm25(fulltext_articles, 8.0, 1.0)
                  LIMIT ?3 OFFSET ?4",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![expr, pack_id, limit as i64 + 1, offset as i64], |r| {
                Ok(TextHit { article_key: r.get(0)?, title: r.get(1)?, snippet: r.get(2)? })
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            items.push(row.map_err(|e| e.to_string())?);
        }
        if items.len() > limit as usize {
            items.truncate(limit as usize);
            has_more = true;
        }
    }
    Ok(TextSearchPage { pack_id: pack_id.to_string(), items, has_more, complete, indexed })
}

/// Add a batch of articles to one ZIM's index in one transaction.
pub fn add_batch(
    conn: &mut Connection,
    pack_id: &str,
    batch: &[(String, String, String)],
    now_ms: i64,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    {
        let mut insert = tx
            .prepare(
                "INSERT INTO fulltext_articles(title, body, pack_id, article_key)
                 VALUES (?1, ?2, ?3, ?4)",
            )
            .map_err(|e| e.to_string())?;
        for (key, title, body) in batch {
            insert.execute(params![title, body, pack_id, key]).map_err(|e| e.to_string())?;
        }
    }
    tx.execute(
        "INSERT INTO fulltext_packs(pack_id, complete, indexed, updated_at_ms)
         VALUES (?1, 0, ?2, ?3)
         ON CONFLICT(pack_id) DO UPDATE SET indexed = indexed + ?2, updated_at_ms = ?3",
        params![pack_id, batch.len() as i64, now_ms],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

pub fn mark_complete(conn: &Connection, pack_id: &str, now_ms: i64) -> Result<(), String> {
    conn.execute(
        "INSERT INTO fulltext_packs(pack_id, complete, indexed, updated_at_ms)
         VALUES (?1, 1, 0, ?2)
         ON CONFLICT(pack_id) DO UPDATE SET complete = 1, updated_at_ms = ?2",
        params![pack_id, now_ms],
    )
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Drop one ZIM's rows, so a half-built or removed index leaves nothing behind.
pub fn forget(conn: &Connection, pack_id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM fulltext_articles WHERE pack_id=?1", [pack_id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM fulltext_packs WHERE pack_id=?1", [pack_id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn is_complete(conn: &Connection, pack_id: &str) -> Result<bool, String> {
    Ok(conn
        .query_row("SELECT complete FROM fulltext_packs WHERE pack_id=?1", [pack_id], |r| {
            r.get::<_, i64>(0)
        })
        .optional()
        .map_err(|e| e.to_string())?
        .unwrap_or(0)
        != 0)
}

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Read every article of `archive` into the index. A build that stopped
/// part way (the app closed) starts again from the beginning, so a ZIM is
/// never left marked complete with articles missing.
pub async fn build(db: PathBuf, pack_id: String, archive: Arc<dyn ZimArchive>) -> Result<(), String> {
    {
        let conn = open(&db)?;
        if is_complete(&conn, &pack_id)? {
            return Ok(());
        }
        forget(&conn, &pack_id)?;
    }
    let mut stream = archive.entries().await.map_err(|e| e.to_string())?;
    let mut batch: Vec<(String, String, String)> = Vec::with_capacity(BATCH);
    let flush = |db: &Path, pack_id: &str, batch: &mut Vec<(String, String, String)>| -> Result<(), String> {
        if batch.is_empty() {
            return Ok(());
        }
        let mut conn = open(db)?;
        add_batch(&mut conn, pack_id, batch, now_ms())?;
        batch.clear();
        Ok(())
    };
    while let Some(entry) = stream.next().await {
        let Ok(entry) = entry else { continue };
        if entry.kind != ZimEntryKind::Article || entry.redirect_target.is_some() {
            continue;
        }
        // An article that cannot be read (outside a cut-to-size ZIM's kept
        // part, for example) is simply not searchable; the rest still is.
        let Ok(doc) = archive.article(&ArticleKey(entry.entry_key.0.clone())).await else {
            continue;
        };
        let body: String = doc.normalized_text.chars().take(MAX_BODY_CHARS).collect();
        let title = if doc.title.is_empty() { entry.title.clone() } else { doc.title.clone() };
        batch.push((doc.article_key.0.clone(), title, body));
        if batch.len() >= BATCH {
            let db = db.clone();
            let pack = pack_id.clone();
            let mut taken = std::mem::take(&mut batch);
            tokio::task::spawn_blocking(move || flush(&db, &pack, &mut taken))
                .await
                .map_err(|e| e.to_string())??;
        }
    }
    let db2 = db.clone();
    let pack = pack_id.clone();
    tokio::task::spawn_blocking(move || {
        flush(&db2, &pack, &mut batch)?;
        mark_complete(&open(&db2)?, &pack, now_ms())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Start building `pack_id`'s index in the background unless it is complete
/// or already being built.
pub fn ensure(db: PathBuf, pack_id: String, archive: Arc<dyn ZimArchive>) {
    {
        let Ok(mut set) = running().lock() else { return };
        if !set.insert(pack_id.clone()) {
            return;
        }
    }
    tokio::spawn(async move {
        let _ = build(db, pack_id.clone(), archive).await;
        if let Ok(mut set) = running().lock() {
            set.remove(&pack_id);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_db() -> PathBuf {
        std::env::temp_dir().join(format!("fulltext-test-{}.db", ulid::Ulid::new()))
    }

    #[test]
    fn match_expression_needs_every_word_and_completes_the_last() {
        assert_eq!(match_expression("Boil  WATER"), Some("\"boil\" \"water\"*".into()));
        assert_eq!(match_expression("tourni\"quet OR"), Some("\"tourni\" \"quet\" \"or\"*".into()));
        assert_eq!(match_expression("  ...  "), None);
    }

    #[test]
    fn finds_words_in_article_text_not_only_titles() {
        let path = temp_db();
        let mut conn = open(&path).unwrap();
        add_batch(
            &mut conn,
            "pack-a",
            &[
                ("C/water".into(), "Water".into(), "Bring water to a rolling boil for one minute.".into()),
                ("C/fire".into(), "Fire safety".into(), "Keep a bucket of sand near the stove.".into()),
            ],
            1,
        )
        .unwrap();
        add_batch(&mut conn, "pack-b", &[("C/other".into(), "Other".into(), "rolling boil".into())], 1)
            .unwrap();
        let page = search(&conn, "pack-a", "rolling bo", 0, 10).unwrap();
        assert_eq!(page.items.len(), 1);
        assert_eq!(page.items[0].article_key, "C/water");
        assert!(page.items[0].snippet.contains("rolling boil"));
        assert!(!page.complete);
        assert_eq!(page.indexed, 2);
        let sand = search(&conn, "pack-a", "sand", 0, 10).unwrap();
        assert_eq!(sand.items[0].title, "Fire safety");
        mark_complete(&conn, "pack-a", 2).unwrap();
        assert!(search(&conn, "pack-a", "water", 0, 10).unwrap().complete);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn pages_and_forget() {
        let path = temp_db();
        let mut conn = open(&path).unwrap();
        let rows: Vec<_> = (0..5)
            .map(|i| (format!("C/{i}"), format!("Page {i}"), "shelter".to_string()))
            .collect();
        add_batch(&mut conn, "p", &rows, 1).unwrap();
        let first = search(&conn, "p", "shelter", 0, 3).unwrap();
        assert_eq!(first.items.len(), 3);
        assert!(first.has_more);
        let rest = search(&conn, "p", "shelter", 3, 3).unwrap();
        assert_eq!(rest.items.len(), 2);
        assert!(!rest.has_more);
        forget(&conn, "p").unwrap();
        assert!(search(&conn, "p", "shelter", 0, 3).unwrap().items.is_empty());
        let _ = std::fs::remove_file(&path);
    }
}
