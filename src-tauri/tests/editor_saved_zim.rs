//! A ZIM written by the app's editor (src/lib/zimEdit.ts, fixture made by
//! its save step) opens in the native engine the desktop and Android apps use,
//! with its title and edited text. (In the app, ZIM files in the shared folder
//! are read by the web view's parser, covered by tests/zimEdit.test.ts; this
//! checks the file is also a well-formed ZIM for the native engine.)
use domain::identity::ArticleKey;
use ports::zim::{ZimArchive as _, ZimOpenRequest};

const FIXTURE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/editor-saved.zim");

#[tokio::test]
async fn editor_saved_zim_opens_in_the_native_engine() {
    let archive = zim_anzimmerman::archive::open_archive(&ZimOpenRequest {
        path: FIXTURE.into(),
        expected_sha256: None,
        expected_size_bytes: None,
    })
    .await
    .expect("the editor's ZIM opens");
    assert_eq!(archive.metadata().title, "Editor fixture");

    let doc = archive.article(&ArticleKey("C/water".into())).await.expect("the article reads");
    let html = String::from_utf8_lossy(&doc.raw_html);
    assert!(html.contains("Boil water for three minutes above 2000 m."), "{html}");
    assert!(html.contains("data-block-type=\"caution\""), "{html}");

    let report = archive.verify_structure().await.expect("structure check runs");
    assert!(report.valid, "{:?}", report.errors);
}

/// The word index reads every article of a real ZIM (articles in the current
/// `C` namespace included) and finds words that are only in the text.
#[tokio::test]
async fn full_text_index_finds_words_inside_articles() {
    let archive = zim_anzimmerman::archive::open_archive(&ZimOpenRequest {
        path: FIXTURE.into(),
        expected_sha256: None,
        expected_size_bytes: None,
    })
    .await
    .expect("the editor's ZIM opens");
    let db = std::env::temp_dir().join(format!("fulltext-zim-{}.db", ulid::Ulid::new()));
    enzime_reader_lib::fulltext::build(db.clone(), "pack".into(), std::sync::Arc::new(archive))
        .await
        .expect("the index builds");
    let conn = enzime_reader_lib::fulltext::open(&db).unwrap();
    let page = enzime_reader_lib::fulltext::search(&conn, "pack", "three minutes", 0, 10).unwrap();
    assert!(page.complete);
    assert_eq!(page.items.first().map(|h| h.article_key.as_str()), Some("C/water"), "{page:?}");
    assert!(page.items[0].snippet.to_lowercase().contains("three minutes"), "{page:?}");
    let _ = std::fs::remove_file(&db);
}
