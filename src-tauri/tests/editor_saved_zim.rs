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
