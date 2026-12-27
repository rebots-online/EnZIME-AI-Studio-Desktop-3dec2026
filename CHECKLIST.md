# EnZIME v5 — Assignable Implementation & GTM Checklist (`CHECKLIST.md`)

```yaml
Project:          EnZIME v5 (Pro-Prepper Pro Lite)
Document:         CHECKLIST.md
Version:          5.0.0-rc1
Date:             2026-12-08
Status:           Active Execution (Phase 0 Published)
Priority update:  2026-12-13 · S11 · CHK-08H · owner: hosted integration engineer
Product decision: 2026-12-17 · K01–K04 · target acceptance · full EnZIME and appliance
Architecture:     DOCS/ARCHITECTURE.md · Primary product requirement
Source Revisions:
  - EnZIME v5 UI Repo (AI Studio):  branch `main` -> normalized to `origin/master`
  - EnZIME v4 Engine Repo:          https://github.com/rebots-online/EnZIME-v4
                                    branch `master` @ 25764bae0a9d52d53dd94c9681bdc4ea9e7291bf (v1.29.08988)
  - Vendored AnZimmermanLib:        vendor.anzimmerman.c73245e (commit b1d44d4, key fix c73245e)
  - Vendored Tauri 2:               vendor.tauri.v2.11.1 (commit e5ae5b93cdd310045191cc0526f253140ad64b87)
  - Vendored wllama3:               vendor.wllama.3.5.1 (commit 766d28e03eeac044fe055327d06b83d3f9b84544)
Dependencies:     DOCS/ARCHITECTURE.md (v5.0.0-rc1)
Assignment Rule:  Every item below is independently assignable and specifies what the coder changes,
                  which existing EnZIME-v4 component is reused, and how the operator verifies it in the built app.
```

---

<!-- BEGIN SC8 v1.0 -->
## Portfolio requirements — SC8 v1.0

```yaml
Template:      SC8 v1.0, Admin-Manual d92893a
Project:       EnZIME: Prepper Edition (lite), rebots-online/EnZIME-AI-Studio-Desktop-3dec2026
Owner:         Robin L. M. Cheung, MBA
Date:          2026-12-22
Architecture:  DOCS/ARCHITECTURE.md
Surfaces:      web (PWA), Windows, Linux, Android
Evidence:      dist/v<VERSION>/rubric-runs/ (rubric DOCS/TEST_RUBRIC.md)
```

- [ ] **HOME-01 · Entry and history (SC9)** — Accept when every first-use and returning Home exposes What's New, an eligible in-feed card and reachable history, including direct entry to an active workspace. No interruption, focus theft or fabricated content. *Implemented 2026-12-22, not yet observed:* `src/lib/whatsNew.tsx` (card on Home in `src/views/HomeView.tsx`, header entry with unread mark and history in `src/components/AppShell.tsx`). Rubric HOME-01.
- [ ] **HOME-02 · Publication and targeting (SC9)** — Accept when one authorized publisher can schedule, localize, target, withdraw and expire announcements across selected apps without a binary update. Release facts match the release manifest. Ineligible content stays hidden. *Open:* items are bundled with the build (`ANNOUNCEMENTS`); a shared publisher and feed are not built. Assigned after the lite release.
- [ ] **HOME-03 · State and offline use (SC9)** — Accept when unread, read and dismissed states survive restart, revisions deduplicate, cached content respects expiry and core work continues offline. Push and login are optional. *Implemented 2026-12-22, not yet observed:* read and dismissed state keyed by id@revision in the app's settings (`whats_new_state_v1`); content is bundled, so it works offline. Expiry is not modelled yet. Rubric HOME-03.
- [ ] **HOME-04 · Measurement (SC9)** — Accept when permitted impressions, opens, actions, dismissals and attributed outcomes use stable IDs, avoid duplicate counts and respect telemetry choices. With collection disabled, the full feature remains usable and sends no analytics. *Open:* no events are sent; the feature works without them. Assigned after the lite release.
- [ ] **UI-01 · Design authority (SC10)** — Accept when each screen maps to accessible versioned design source, the product brand rules, semantic tokens and a named component implementation. *Open:* brand sheet exists (prepper site `DOCS/BRAND.md`; icon and theme colour applied); the screen redesign waits until after release (Robin, 2026-12-22).
- [ ] **UI-02 · Interaction and accessibility (SC10)** — Accept when navigation, controls, focus, feedback, content states and supported input modes meet the product profile on each declared surface. *Open:* to be observed on installed builds with the rubric.
- [ ] **UI-03 · Visual regression (SC10)** — Accept when the rubric identifies the approved baseline, comparison states, device or viewport matrix, evidence location and disposition of visual differences for each affected surface. *Open:* no approved baseline until the redesign.
<!-- END SC8 v1.0 -->

## Flagship acceptance — adapt a field guide offline

Use a pump manual, a parts catalogue and a passage note recording which spare is actually on hand. Begin with the archives and model installed. Disconnect the internet. Record the build, device, source editions and observed result for each card. These cards track the full product and appliance independently of Lite beta acceptance.

- [ ] **K01 · Annotation storage · CHK-03.** Save the spare-part observation with a photo. Restart offline. Reopen the exact passage from the note and confirm both the quotation and photo survive.
- [ ] **K02 · Local inference · K01 and CHK-09.** Ask which listed spare fits. Require a local draft citing the manual, catalogue and observation. Open each citation. Change the note to contradict the catalogue and verify the conflict is visible. Verify zero outbound provider requests.
- [ ] **K03 · Reader and notes · K02.** Correct and accept the draft as a personalized checklist. Revise the observation. Confirm the checklist flags the changed premise, preserves the accepted version and saves a replacement only on approval. Reject another draft and confirm it never replaces personal work.
- [ ] **K04 · DynDon and recovery · K03, CHK-05 and CHK-06.** Keep the relevant manual section and omit the catalogue detail. Preview the impact, interrupt one resize and verify the original still opens. Complete a second resize, restart offline and reopen the accepted checklist, photo and retained passage. Confirm the omitted citation names its source and shows its unavailable state. Measure actual bytes freed. Test restoration with the source absent, then reconnect the matching local archive and reopen the citation.

## Phase 0 — Repository Normalization & Baseline Publication

- [x] **CHK-00 · Pin Revisions, Normalize `origin/master` Policy & Publish `DOCS/ARCHITECTURE.md` + `CHECKLIST.md`** *(Gate: Pre-36h · Deps: None)*
  - **What the coder changes:** Publish `DOCS/ARCHITECTURE.md` and `CHECKLIST.md` with pinned `EnZIME-v4@25764ba` SHAs, vendor lock versions, and explicit `main` -> `origin/master` branch normalization policy.
  - **Existing v4 component reused:** `VENDOR/VENDOR-LOCK.md`, `version.json`, `DOCS/ARCHITECTURE.md`.
  - **Operator verification in built app:** Confirm `DOCS/ARCHITECTURE.md` and `CHECKLIST.md` exist at repo root with pinned SHAs and clean build passes (`npm run build && npm run lint`).

---

## Milestone 1 — T+36h Pro-Prepper Lite Core (Offline Workflow, Dual Browse Library, DynDon & Annotations)

- [x] **CHK-01 · Offline-Ready Shell, Self-Hosted Assets & Bundled Starter `.zim`** *(Milestone: 36h · Deps: CHK-00)*
  - **What the coder changes:** Bundle starter real binary `.zim` archive (built with ZIM spec header + directory entries + articles), configure `vite-plugin-pwa` with Workbox precaching, manifest, PNG/maskable icons, and remove fake hardcoded latency/checksum strings.
  - **Existing v4 component reused:** `VENDOR/AnZIMmermanLib-src` (ZIM v6 binary layout), `apps/reader/src-tauri/tauri.conf.json`.
  - **Operator verification in built app:** Native: first launch in airplane mode shows starter `.zim` in Library with zero broken assets. PWA: load once online -> install -> go offline -> cold restart -> shell and starter `.zim` load cleanly.

- [x] **CHK-02 · Wire v5 Library, Import & Reader to Real `.zim` Engine (`AnZimmermanLib` / Clean-Room Parser)** *(Milestone: 36h · Deps: CHK-00 · Web/PWA engine complete; native Tauri Rust bridge pending native CI)*
  - **What the coder changes:** Implement real `.zim` binary parser (uint16 mimetype + parameterLen per `c73245e`, directory URL/title index, cluster blob reader, DOMPurify HTML sanitization) behind `ZimEngineAdapter` (delegating to Tauri `crates/zim-anzimmerman` when native, IndexedDB + browser binary parser on PWA); replace fake local import with real `.zim` file picker + Web Crypto streaming SHA-256 verification; wire real `Delete ZIM` reclamation.
  - **Existing v4 component reused:** `crates/zim-anzimmerman` (`header.rs`, `directory.rs`, `cluster.rs`, `sanitize.rs`), `ipc::pack_list`, `ipc::reader_open`, `ipc::reader_article`, `shared_storage.rs`.
  - **Operator verification in built app:** Open Archive Import (`R03`), pick a real `.zim` file from disk -> real byte size, entry count, and SHA-256 appear -> open it from Library (`R01`) -> navigate articles in Reader (`R05`).

- [x] **CHK-03 · Persistent Passage-Anchored Notes & Offline Round-Trip (M1 First Proof)** *(Milestone: 36h · Deps: CHK-02)*
  - **What the coder changes:** Persist mounted archives, notes, sketches, voice recordings (`MediaRecorder`), photo attachments, bookmarks, and history in IndexedDB (PWA) / SQLite (Tauri); attach deterministic semantic passage anchors (`heading_slug + text_fingerprint`) to every rendered block; replace deprecated `document.execCommand` with modern range formatting; wire clicking any note in `NotesView` (`R06`) to open the exact article and scroll/highlight its anchored passage.
  - **Existing v4 component reused:** `crates/storage-sqlite::annotations`, `crates/annotations`, `crates/object-store`, `ipc/annotations.rs`, v4 `InkCanvas`/`VoiceRecorder`/`PhotoCapture`.
  - **Operator verification in built app:** From Library open a real `.zim` -> navigate to an article -> attach a note to a specific passage -> close app -> reopen in airplane mode -> open Notes (`R06`) -> click saved note -> Reader reopens that exact passage with highlight focus.

- [x] **CHK-04 · Dual Browse Library: Kiwix Library + EnZIME Library** *(Milestone: 36h · Deps: CHK-02)*
  - **What the coder changes:** Add server proxy routes `GET /api/catalog/kiwix` (OPDS feed + `.meta4` Metalink mirror/digest resolver with SSRF allowlist) and `GET /api/catalog/enzime` (EnZIME JSON library + downloadable verified `.zim` payloads); upgrade `CatalogsView` (`R02`) with **Kiwix Library** and **EnZIME Library** source tabs, search/language filters, exact size/digest display, download progress, SHA-256 verification, and offline mount.
  - **Existing v4 component reused:** `crates/catalog-openzim` (`kiwix.rs`, `enzime_json.rs`), `crates/transfer-http`, `ipc::catalog_search`, `ipc::install_*`, `ipc::job_list`.
  - **Operator verification in built app:** Open Browse Library (`R02`), switch between **Kiwix Library** and **EnZIME Library**, download an item from each, confirm SHA-256 verification completes, switch offline, and open both in Reader.

- [x] **CHK-05 · DynDon Global, Per-Domain & Per-Topic Depth Controls + Byte Recovery** *(Milestone: 36h · Deps: CHK-02)*
  - **What the coder changes:** Upgrade `DynDonView` (`D01`), `ExcerptBuilderView` (`D08`), and `StorageLocationsView` (`D07`) with **global** budget + media detail controls, **per-domain** include/exclude toggles (supporting single-domain retention), and **per-topic** depth selection; repack real filtered/stitched `.zim` blobs in IndexedDB / `crates/dyndon`; measure and display actual `beforeBytes -> afterBytes` and bytes recovered; exclude omitted domains/topics from Reader and Search.
  - **Existing v4 component reused:** `crates/dyndon` (`cluster_fit.rs`, `manifest.rs`), `crates/zim-cluster-cache` (`disk/plan.rs`, `disk/selection.rs`), `ipc/dyndon/*`, `ipc::storage_roots_list`.
  - **Operator verification in built app:** Open DynDon (`D01`), select one domain and a subset of its topics, apply resize -> note actual recovered bytes displayed -> reopen resulting archive offline -> confirm retained topics open cleanly and excluded topics do not appear in Reader or Search.

- [x] **CHK-06 · Separate DynDon Resize Anchor-Survival Verification** *(Milestone: 36h · Deps: CHK-03, CHK-05)*
  - **What the coder changes:** Implement cross-edition semantic anchor re-resolution (`semanticAnchor` + fingerprint matching) when opening notes after a DynDon resize/stitch; display an explicit *"Anchored passage excluded in resized edition"* state with full preserved note content when a note's topic was omitted.
  - **Existing v4 component reused:** `crates/annotations`, `crates/storage-sqlite::annotations`, `crates/zim-cluster-cache::disk::catalog`.
  - **Operator verification in built app:** After CHK-03, run a DynDon resize keeping the annotated topic -> reopen offline -> click saved note -> confirm it re-attaches to the passage; run a second resize excluding that topic -> confirm note stays readable/editable/exportable with excluded-passage notice.

- [x] **CHK-07 · Real Offline Search, Bookmarks, History & Readiness Checks** *(Milestone: 36h · Deps: CHK-02, CHK-03)*
  - **What the coder changes:** Wire `SearchView` (`R04`), `BookmarksView` (`R08`), `HomeView` (`X01`), and `ReadinessView` (`X02`) to live IndexedDB/SQLite records and mounted `.zim` entries; fix `bio-2` -> `cite-2` citation mismatch; remove all hardcoded mock metrics.
  - **Existing v4 component reused:** `ipc::reader_search_titles`, `ipc::home_snapshot`, `ipc::readiness_get`, `crates/storage-sqlite::query`.
  - **Operator verification in built app:** Search a keyword across 2 mounted ZIMs offline -> open result -> bookmark it -> cold restart offline -> verify bookmark, history, and Readiness checks reflect actual stored archives and notes.

---

## Milestone 2 — Hosted inference first after Lite beta upload

- [ ] **CHK-08H · P0 · Connect hosted inference in the next Lite build** (architecture §4, S11). Start immediately on successful Lite beta upload. Record the uploaded build ID and source revision. The checked CHK-08 records the scaffold only.
  - Reuse the existing retrieval, provider and citation code. Connect the Reader to the hosted service in the Lite development build. Keep the uploaded Lite beta isolated.
  - Ask one question requiring both a real archive passage and a saved note. Verify each citation opens its source. Disconnect the network and confirm local search remains available.
  - Record the tested revision and result. Verify server-side credit reconciliation before paid use. Verify Lite exposes no local LLM provider, model download or local generation path, even with a higher-tier account.

### Historical scaffold record · superseded by CHK-08H for timing and UI

- [x] **CHK-08 · Hosted Gemini Synthesis Proxy (`POST /api/synthesis`), Cost-Plus Metering & Dual-Source Citations (Roughed In · Disconnected for v1.0 GA)** *(Milestone: 48h · Deps: CHK-03, CHK-07)*
  - **What the coder changes:** Keep Express `POST /api/synthesis` (`@google/genai`, `APP_HOSTED_AI_MODEL || 'gemini-4-hydrogen'`, full cost-plus `1.35×` token metering, HTTP 402 zero-subsidy guard) and the Reader/Research dual-source citation UI **roughed in and disconnected by default for v1.0 GA** (`APP_ENABLE_HOSTED_AI=false`, `VITE_ENABLE_SYNTHESIS_CHATBOT=false`) so v1.0 ships with zero inference exposure.
  - **Existing v4 component reused:** `crates/retrieval`, `crates/application::ask`, v5 `ReaderView` SVG citation tether & `ResearchView`.
  - **Operator verification in built app:** In v1.0 default build, confirm `POST /api/synthesis` returns `HTTP 503` (`disabledForV1: true`) and Reader/Research/Upgrade UI clearly show the chatbot as roughed-in/disconnected with zero credit charges. To run the 48h engineering verification, flip both flags to `true`, top up credits, and confirm dual-source citations + cost-plus deduction.

---

## Milestone 3 — T+72h Working On-Device Inference Proof (higher edition only, permanently excluded from Lite)

- [ ] **CHK-09 · On-Device Inference Provider Slot (`VENDOR/wllama3` / `crates/inference-wllama`)** *(Milestone: 72h · Deps: CHK-08 · Web provider slot complete; native Rust/wllama3 GGUF wiring pending Tauri build)*
  - **What the coder changes:** Abstract synthesis behind `SynthesisProvider` (`hosted_gemini` | `offline_extractive` | `on_device_wllama`); add Preferences (`S01`) provider & GGUF model status panel and Tauri command bindings for `crates/inference-wllama` so the 72h native build runs the identical dual-source cited query air-gapped.
  - **Existing v4 component reused:** `VENDOR/wllama3` (`3.5.1`), `crates/inference-wllama`, `crates/retrieval`.
  - **Operator verification in built app:** In Tauri native build in airplane mode, load a GGUF model and run the exact dual-source (ZIM passage + personal note) question from CHK-08 -> confirm cited output generates locally and both citations reopen their sources.

---

## Store-Launch & GTM Track (Billing, PWA & Multi-Platform Releases)

**Lite beta exception to CHK-10.** Test Lite subscription and restore only. Keep inference credit offers hidden. Hosted credit testing belongs to CHK-08H.

- [x] **CHK-10 · RevenueCat Billing, Full Cost-Plus AI Credits, 5-Note Taste-Test & Day-31 Grace** *(Milestone: GTM · Deps: CHK-03, CHK-05, CHK-08 · Web/PWA gating, prepaid credits, Upgrade sheet & Day-31 QA complete; native Play Kotlin SDK pending Android build)*
  - **What the coder changes:** Implement unified `EntitlementStore` (`free` | `pro_lite` | `pro_plus_local_ai`) + separate prepaid consumable `hostedAiCreditsCents` (zero subsidy on Free or Pro Lite); implement 5-note Free Rich Annotation Taste-Test (starter ZIM unlimited); implement Upgrade Sheet with RevenueCat Play/Web Pro Lite subscription AND `$5`/`$20` consumable full cost-plus AI credit top-ups + Restore Purchases; enforce **Day-31 Offline Grace** (Read/Edit/Basic-Note/Export always allowed, new Pro actions paused with clear banner) plus a Preferences QA toggle to verify Day-31 field behavior.
  - **Existing v4 component reused:** `crates/entitlement` (`policy.rs`, `artifact.rs`, `ts_golden.rs`), `apps/reader/src-tauri/src/billing.rs`, `stores/entitlementStore.ts`.
  - **Operator verification in built app:** On Free tier, create 5 rich notes -> 6th rich note or DynDon resize opens Upgrade Sheet; activate Pro Lite -> offline Pro features unlock while hosted AI still requires prepaid credits; top up credits -> hosted synthesis deducts cost-plus charge; simulate Day-31 expired offline grace -> verify Read, Edit, plain-text Create, and JSON/Sidecar Export still succeed.

- [x] **CHK-11 · PWA Offline Packaging, Install Prompt & Cold-Restart Acceptance** *(Milestone: GTM · Deps: CHK-02, CHK-03)*
  - **What the coder changes:** Configure `vite-plugin-pwa` (`devOptions: { enabled: true }`, Workbox precache, `short_name: "EnZIME"`, `display: "standalone"`, 192px/512px/maskable PNGs + 180px `apple-touch-icon.png`), mount `PWAInstallButton` and `OfflineIndicator` in `AppShell`.
  - **Existing v4 component reused:** v5 Vite/Tailwind shell + `VENDOR/AnZIMmermanLib-src` ZIM binary format.
  - **Operator verification in built app:** Load PWA online -> install via in-app button -> enable airplane mode -> cold restart installed PWA -> open a real local `.zim` file -> save a passage note -> cold restart offline -> click note -> returns to exact passage.

- [ ] **CHK-12 · Multi-Platform CI Matrix (`origin/master`), Legal & Store Submission** *(Milestone: GTM · Deps: CHK-01–CHK-11 · In-app Help & About attributions/disclaimers/privacy complete; native CI signing & store submission pending)*
  - **What the coder changes:** Wire `origin/master` build lanes for Android (Play `.aab` + signed `.apk`), Linux cross-compiled Windows (`.exe` + NSIS), Windows native (`.msi`/`.msix` for MS Store), Linux (`.AppImage`, `.deb`, `.rpm`), and PWA; add real attribution notices (Wikipedia CC BY-SA, FAA, iFixit, Appropedia), medical/aviation disclaimers, and offline-first privacy policy to Help & About (`S03`).
  - **Existing v4 component reused:** `scripts/build-lane.sh`, `scripts/build_set.py`, `scripts/verify-build-set.py`, `DOCS/BUILD-RECIPES.md`.
  - **Operator verification in built app:** Inspect Help & About (`S03`) for attributions, disclaimers, and privacy statement; verify CI artifact SHA-256 manifest across Android, Windows, Linux, and PWA outputs.

---

## Phase AMD-1 — Assimilate the Tauri 2 shell and bind the interface (`DOCS/ARCHITECTURE.md` §7)

Markers: `[ ]` not started, `[X]` written, `✅` observed working by running it. Each Accept line is a re-runnable end-state check.

- [X] **A1-01 · Vendor EnZIME-v4 at its permanent home** ✅ observed 2026-12-10: 2,206 upstream files plus the lock tracked under `VENDORED/`, remote `master` equals local `HEAD`.
  - **Do:** Clone `https://github.com/rebots-online/EnZIME-v4` `master` once, directly to `VENDORED/rebots-online/EnZIME-v4/`. Write `VENDORED/rebots-online/EnZIME-v4.UPSTREAM-VENDOR.lock` (URL, branch, commit, commit date, vendor date, method, verification recipe). Remove the embedded `.git`. Add `!VENDORED/**` to `.gitignore` so no ignore rule hides a vendored file. No LFS. The whole tree is carried, `dist/` included.
  - **Accept:** `git ls-files VENDORED | wc -l` prints 2207; `git ls-remote origin master` equals local `HEAD`.
- [X] **A1-02 · Root Cargo workspace and `src-tauri/`** ✅ observed 2026-12-10: `cargo metadata --locked` resolves 22 workspace members, none outside this repository. `cargo check --locked -p reader` finishes with exit 0 (WebKitGTK 2.52.6 installed in the session for it). Not yet observed: any Tauri build or run.
  - **Do:** Copy `VENDORED/…/apps/reader/src-tauri/` to repo-root `src-tauri/` (the copy is ours to edit; the vendored original stays untouched). Root `Cargo.toml` workspace lists `src-tauri` and the crates by path into `VENDORED/rebots-online/EnZIME-v4/`. Rewrite the path dependencies in `src-tauri/Cargo.toml` accordingly. `tauri.conf.json`: `frontendDist` `../dist`, `beforeBuildCommand` this repository's build, `devUrl` on a high non-patterned port.
  - **Accept:** `cargo metadata --format-version 1` resolves every workspace member from inside this repository with no path outside it.
- [X] **A1-03 · Platform layer and adapter choice** ✅ observed 2026-12-10: `npx tsc --noEmit` prints nothing; the built bundle holds both adapters (`settings_get` and `/api/catalog/enzime` both occur in `dist-web/assets/index-*.js`; the web output folder was `dist/` until row A1-09). `@tauri-apps/plugin-opener` is not added: links open through the new `shell_open_external` command, so the web view needs no plugin permission.
  - **Do:** `src/platform/index.ts` exports `platform: EnzimePlatform`, choosing `tauri/` when `window.__TAURI_INTERNALS__` exists and `browser/` otherwise. Add `@tauri-apps/api` and `@tauri-apps/plugin-opener` at the versions v4 uses.
  - **Accept:** `npx tsc --noEmit` passes; the built bundle contains both adapters.
- [X] **A1-04 · Browser adapter** ✅ observed 2026-12-10 at 360 px wide with `vite preview` (no `server.ts`): all 17 screen codes render with no page error, the bundled book opens, an article reads, a highlighted passage is stored and is still there after a reload. With `server.ts`: an EnZIME pack downloads whole and at 75% through the pre-download dialog and both land in the Library. Not observed: the Kiwix list (the cloud session cannot reach the Kiwix hosts).
  - **Do:** Move today's IndexedDB, file, clipboard, speech, capture and connectivity code behind `src/platform/browser/` with unchanged behaviour. Catalogue calls go to the catalogue hosts directly where the host permits it; no call requires `server.ts` to open or read a book.
  - **Accept:** With `server.ts` not running, the built app opens the bundled book, reads an article and saves a note.
- [ ] **A1-05 · Tauri adapter over the 41 existing commands** — written and type-checked 2026-12-10: key-value state, storage roots, installed books (`pack_list`, `reader_open`, `reader_article`, `reader_search_titles`), catalogue search, install plan/start/job polling, billing status/plans/checkout/restore. Shell-kept books appear in the Library and load one article at a time. Notes no longer go through `annotation_*`: since 2026-12-22 they are one file per note in the shared `mba.robin` folder (`src-tauri/src/shared_files.rs`, `notes_list`/`note_put`), so every one of our apps reads them; imported and cut-to-size books go there too (`book_*`). Nothing observed inside the Tauri app yet.
  - **Do:** `src/platform/tauri/` implements every row of §7.4 with `invoke`, using the command and argument names in that table, and adapts v4 DTOs to the records the screens use.
  - **Accept:** In the built Tauri app, Library lists installed books from `pack_list`, Reader renders an article from `reader_article`, a note round-trips through `annotation_create` and `annotation_list`.
- [X] **A1-06 · Screens call the platform layer only** — written 2026-12-10: `EnzimeContext.tsx`, `WorkspaceViews.tsx`, `PreDownloadDynDonModal.tsx`, `UpgradeModal.tsx`, `ReaderView.tsx`, `DynDonView.tsx`, `ThemeStudioView.tsx`, `AppShell.tsx`, `useDeviceFreeBytes.ts`, `usePWAInstall.ts`, `themes.ts`. `src/lib/revenuecat.ts` moved to `src/platform/browser/revenuecat.ts`. Left in the screens on purpose: the three `<input type="file">` pickers (they work in the web view on every target) and the sidebar-folded flag in `localStorage`. Observed in the browser adapter only (row A1-04).
  - **Do:** `EnzimeContext.tsx`, the views, the hooks and `src/lib/revenuecat.ts` call `platform.*`. No `fetch('/api/…')`, `indexedDB`, `navigator.storage`, `navigator.clipboard` or `invoke` outside `src/platform/`.
  - **Accept:** Reading each file under `src/` outside `src/platform/` shows no direct call of those kinds; every one of the 15 screens renders in both adapters.
- [ ] **A1-07 · Commands the interface needs and v4 lacks (§7.5)** — written, registered and bound 2026-12-10, `cargo check --locked -p reader` exit 0: `settings_get`, `settings_set`, `pack_remove`, plus three found necessary while wiring: `shell_open_external`, `shell_free_bytes`, `export_save_text` (architecture §7.9). `pack_import_local` and `sidecar_export` are superseded and will not be written (architecture §7.9, recorded 2026-12-24): a picked ZIM is streamed to the shared folder through `zim_stream_*`, and notes are exported through `export_save_text`. Bookmarks and history stay in the workspace record stored through `settings_set` (decision in architecture §7.9), so `bookmark_list`, `bookmark_set` and `history_list` are not needed. None invoked from a built app yet.
  - **Do:** Add to `src-tauri/src/ipc/`: `settings_get`, `settings_set`, `pack_remove`, `pack_import_local`, `bookmark_list`, `bookmark_set`, `history_list`, `sidecar_export`; register them in `lib.rs`; bind them in the Tauri adapter.
  - **Accept:** `cargo check -p reader` passes; each command returns real data when invoked from the built app.
- [ ] **A1-08 · Play purchase through RevenueCat** — written 2026-12-10 (architecture §7.10): `RevenueCatPlugin.kt`, `src-tauri/src/store.rs` with eight `store_*` commands, SDK 10.30.7 in the Android Gradle file, the Tauri adapter bound to them, the dashboard paywall opened by `store_present_paywall`. `cargo check --locked -p reader` exit 0, `tsc --noEmit` exit 0, command-name check 0 unregistered. Kotlin not compiled here (no Android SDK). Key name: `VITE_REVENUECAT_ANDROID_PUBLIC_KEY`. Not observed on a device.
  - **Do:** Kotlin plugin beside `SharedStoragePlugin.kt` exposing `billing_offerings` and `billing_purchase`; ids come from RevenueCat at run time, none typed into source; keys read from the environment per the `.env` pointer convention.
  - **Accept:** On an Android device signed in to a Play tester account, the paywall lists the three packages with store prices and a purchase grants `pro_lite`.
- [ ] **A1-09 · `build_all.sh` and the run that certifies** — build set in place 2026-12-10 (architecture §7.11). Observed in the cloud session: preparation phase completes and writes the source and web archives; the native lanes need `cargo tauri`, `cargo cyclonedx` and the signing keystore on the build host. The certifying run on Linux and on a phone has not happened.
  - **Do:** Root `build_all.sh` (from v4's, paths adjusted) builds the interface, the Linux bundle and the Android APK and is the only place the version changes.
  - **Accept:** On Linux and on an Android phone in airplane mode from first launch: open a book, read an article, attach a note, close, reopen, tap the note, land on the passage.
- [x] **A1-10 · Re-attest the documents** ✅ acceptance checked 2026-12-24 at 207b006: the 106 commands registered in `src-tauri/src/lib.rs` were listed and compared with every command-shaped name in `DOCS/FRONTEND_CONNECTIONS.md`, `DOCS/UI_BACKEND_SEAMS.md`, `DOCS/HANDOFF.md` and architecture §1 to §3. Ten names had no registration and each was read in place: seven are paywall placement ids, `zim_blobs` is the browser's storage name, `zim_passage` is a field value and `reader_resources` is a source file. None is a command. Every command the Tauri adapter invokes is registered. The two §7.5 rows never written are marked superseded in §7.9. Not checked: the prose of those documents line by line against the built app.
  - **Do:** Bring `DOCS/FRONTEND_CONNECTIONS.md`, `DOCS/UI_BACKEND_SEAMS.md`, `DOCS/HANDOFF.md` and §1–§3 of the architecture into agreement with the built end state. Additive: superseded text is marked superseded, not removed.
  - **Accept:** Every command named in the documents is registered in `src-tauri/src/lib.rs`.

## ENZIME-LITE-PLAY · 2026-12-20 · §7.12

Owner: release engineering | target: master | dependencies: production signer, Linux self-hosted runner | KStore: ENZIME-LITE-PLAY | execution: serial, record evidence per step
- [ ] LP1 Bind the public production Google SDK key. Attempt actual purchase and restore. Surface genuine failures and permit retry. No credential requirement for compilation.
- [ ] LP2 Run signed universal APK checkpoint from master on push and workflow_dispatch. Verify package, version, ABI, alignment and signer. Attach standalone APK and checksums to a versioned release.
- [ ] LP3 Install APK, exercise reader and annotation persistence, check Play offer and restore. Confirm store configuration, then AAB and native symbols. Validate paid entitlement after relaunch and reconcile receipt before reporting purchase success.
- [ ] LP4 Verify live RevenueCat Web Billing for browser and desktop with the same Lite entitlement. Validate a real order and restore across devices before marking complete.

- [ ] LP2a · release engineering · §7.12.1 · Run bash scripts/lite-apk.sh on the existing signer. Require a clean committed snapshot, real release signature, manifest identity, ABI coverage, 16 KB alignment, revision and checksums before delivery. No Play service key or runner registration prerequisite.

- [ ] LP4a · release engineering · §7.12.2 · Use private .env only for price targets. Maintain blank .env.example fields. Export configured values locally for store provisioning. Compare live store prices with targets before certifying a sale. Never request values in chat.


## GH-NATIVE-20261220 · EnZIME Lite

Owner: release engineering | Date: 2026-12-20 Toronto | Branch: master | Reference: DOCS/ARCHITECTURE.md GH-NATIVE-20261220

- [x] GH2. Commit the hosted build workflow and trigger independent release builds.
- [x] GH3. Verify individual run results and artifact inventory before reporting success. No automatic deployment.

GH2 workflow d47b78bd started [Actions run 50595750583](https://github.com/rebots-online/EnZIME-AI-Studio-Desktop-3dec2026/actions/runs/50595750583). Build results pending.

GH3 • Verified 2026-12-20. [Linux x64 DEB, RPM, AppImage and Apple Silicon DMG](https://github.com/rebots-online/EnZIME-AI-Studio-Desktop-3dec2026/actions/runs/50595750583) succeeded. [Windows retry](https://github.com/rebots-online/EnZIME-AI-Studio-Desktop-3dec2026/actions/runs/50596784584) includes reader.exe, NSIS and MSI using icons/icon.ico. [Android retry](https://github.com/rebots-online/EnZIME-AI-Studio-Desktop-3dec2026/actions/runs/50597285757) completed with the matching Tauri callback and Kotlin 2.1 compiler. Verified artifact digests and APK/AAB integrity. The unsigned ARM64 APK reports mba.robin.enzime, 1.29.8988 (100029), corresponding to build 1.29.08988. The APK and AAB contain identical unstripped app libraries with DWARF. Hosted outputs expire after three days. No signing, device verification, live transaction or deployment in these builds.


## Release automation · RA-20261220 · EnZIME Lite

Owner: release engineering | Toronto 2026-12-20 | master | Source: Admin-Manual CC2, CC4, CC11, CC12, CC14, TC10 | Execution: sequential, scoped pushes | KStore key: enzime/release/20261220

- [x] RA1. Implement pre-build stamping, scoped push, credential resolution, release outputs, links, and evidence checks.
- [x] RA2. Wire the local entry and manual workflows, remove automatic unsigned paths and preserve product-specific requirements.
- [x] RA3. Exercise the actual release controller, inspect workflow contracts and record outstanding live evidence. Commit and push each completed step.


## RA-20261220B · Four-platform hosted release

Owner: release engineering | Date: 2026-12-20 Toronto | Branch: master | Architecture: RA-20261220B | KStore: enzime/release/20261220B | Sequence: architecture → checklist → code → build → evidence | Dependencies: existing controller, locked toolchains, authorized local signer

- [x] RA-B1. Align scripts/release.py, .github/workflows/hosted-native.yml and DOCS/RELEASE-OPERATIONS.md to exactly four platforms. Windows produces standalone EXE and NSIS setup by default; retain existing MSI recipe in an explicitly gated native-Windows branch, disabled today until the certificate and developer-account prerequisites have been supplied and signing verification is implemented; web includes enabled PWA resources in the ZIP; Linux produces three packages; Android produces release APK/AAB plus native symbols ZIP. Preserve historic macOS/MSI outputs. Hosted Android uses the existing signed release path with repository encrypted Actions secrets; never expose credentials or hand back unsigned output. Acceptance inventory expects web 1, linux 3, windows 2, android 3. Keep the single reservation job, no automatic deployments. Verify syntax and matrix before committing.
  - Evidence (2026-12-20): Python AST and YAML parse passed; matrix contains only web, Windows, Linux and Android; default Windows branch is NSIS-only plus standalone EXE; manifest default inventory is 1/3/2/3. Optional native-Windows MSI checks explicit opt-in, installed certificate thumbprint, developer-account configuration, SignTool signing/verification and matching Authenticode signer. Native compilation and optional MSI signing remain unexercised in this step.
- [x] RA-B2. Dispatch the hosted matrix from master with one new stamp, verify run URL, revision and per-platform outcomes. Preserve failure evidence. Provision the four encrypted repository Actions secrets from the shared Admin-Manual keystore and signing.env by direct authenticated CLI without printing any secrets. Record artifacts separately from feature acceptance. No debug APK or fabricated success.
  - Evidence (2026-12-24): run 51619689935 dispatched from master at bbb4cf1, lite, one stamp v1.39.68797 at revision d9165c9. Jobs: reserve, web, Linux, Windows, Android and publish all succeeded; the publish step "Open and check every file" passed. Pre-release v1.39.68797 holds 15 files: web zip; Linux AppImage, deb, rpm; Windows setup and standalone exe; Android release APK, AAB and native symbols; four platform manifests, the release manifest and SHA256SUMS. Android manifest: versionCode 100039, status built, dirty false. Artifacts only: feature acceptance on devices stays open under REL-LITE and A1-09.

---

## REL-LITE-20261222 · EnZIME: Prepper Edition lite · release checklist

One line per requirement for this release, from the README, `DOCS/ZIM_AUTHORING_AND_PAYWALL_SPEC.md` §3
and the owner's instructions of Dec 15 to Dec 22. Ticked only when checked in this release's code; the
proof is beside each line. Code was traced with Codegraph. Nothing here was tried on a real phone or
desktop yet; those checks stay open below.

- [x] **Spec read:** README core features (offline ZIM reading, annotations, search) and spec §3 (WYSIWYG ZIM editor) are the lite scope. Proof: this list.
- [x] **ZIMs shared:** every ZIM (downloaded, imported, cut to size, saved by the editor) is stored in the shared `mba.robin` folder on desktop and Android. Proof: `src-tauri/src/shared_files.rs` tests `two_apps_share_zims`, `staged_zim_is_placed_whole`; commit b837728.
- [x] **Voice model shared and reused:** Kokoro is looked up in the shared content-addressed model store before any download. Proof: `src-tauri/src/models.rs` tests; earlier commit in this release series.
- [x] **Notes and annotations private:** kept in app storage (`annotations/notes/`), one atomic file per note, newest wins. Proof: `src-tauri/src/notes.rs` tests `notes_stay_private_and_newest_wins`, `restart_reads_back_and_ignores_partial_writes`.
- [x] **Notes 1.35 put in the shared folder come back:** this app's records are copied back, checked, then removed from the shared folder; other apps' records are left alone. Proof: `notes.rs` test `shared_notes_from_the_last_version_come_back`.
- [x] **WYSIWYG ZIM editor:** Edit on every article, Write a ZIM on Home; headings, paragraphs and caution boxes edited in place as the reader shows them; saved as a new ZIM (never over the source), read back, then opened. Proof: `tests/zimEdit.test.ts` (copy, companion, new; reopen), `src-tauri/tests/editor_saved_zim.rs` (native engine opens it); commit 04a38e3.
- [x] **Editor plan:** `DOCS/ZIM_AUTHORING_AND_PAYWALL_SPEC.md` §3 "Paywall Gate: `pro_author` entitlement", and the owner on Dec 15 ("editing with upgrade"; Creator Studio in the premium plan). Lite has one paid plan, Pro Lite, so Edit and Write a ZIM ask for it through the existing plan check (`canUseCapability('zim_author')`, placement `zim_author_studio`); the editor stays open unless the store is set up in the build and answered with plans to buy (commit 19fe620), so a direct install from GitHub, a build with no store key or a store that cannot be reached never locks it. v1.37.66294 carries no store key (the workflow passes none, `.env.example` leaves it bare), so its editor is open. Proof: `tests/authorGate.test.ts`. A separate `pro_author` plan comes with Creator Studio, after lite.
- [x] **Annotations:** highlights, sketches, photos and voice notes save and reload. Proof: `tests/noteFiles.test.ts`, `cargo test -p annotations`.
- [x] **Search (README: "Offline Full-Text Search: Search across all mounted offline archives and personal notes simultaneously"):** titles and words inside every article of installed ZIMs, from a word index built on the device (`src-tauri/src/fulltext.rs`, FTS5 in the app's private `fulltext.db`, built in the background on first search, with a snippet and a "still reading" note until done); full text of open articles and notes in `SearchView`. 1.36.66267 had titles only for installed ZIMs; fixed after it. Proof: `fulltext` unit tests, `editor_saved_zim` (index over a real ZIM), `dyndon_install` (index over an installed, restored cut-to-size pack with no network).
- [x] **No chatbot, no hosted AI; Kokoro is the only model:** `VITE_ENABLE_SYNTHESIS_CHATBOT="false"` in `.env.example`.
- [x] **Name, copyright, app id:** "EnZIME: Prepper Edition", "Copyright ©2026 Robin L. M. Cheung, MBA. All Rights Reserved.", `mba.robin.enzimeprepperslite`, all from `.env.example`; no link to the mainstream product (links come only from `.env` through `src/config/app.ts`).
- [x] **Wording:** ZIM, not book, on every screen; no source named in promotional or What's New text; no claim either way about ZIMs being for sale. Proof: commits b837728, 0deb897, 9897c29; What's New revision 3.
- [x] **Catalogue source from `.env`:** `APP_ZIM_CATALOG_URL`, `APP_ZIM_CATALOG_NAME`, `APP_ZIM_DOWNLOAD_HOSTS` in app, server and native code. Proof: `src-tauri/build.rs` REQUIRED keys; `server.ts`.
- [x] **Configuration in `.env` with generic keys; missing values are bare keys** in `.env.example`, listed in `DOCS/CONFIGURATION.md` and the Admin-Manual. Prices come from RevenueCat, none hardcoded.
- [x] **One Android keystore:** release refuses any Android file not signed with `APP_ANDROID_SIGNING_CERT_SHA256`. Proof: commit c744161.
- [x] **Everything a build needs is tracked; secrets only in the Admin-Manual,** with pointers in `.env`. `.codegraph/` (rebuilt by the Admin-Manual's `ensure-codegraph.sh`) is the one local index left out.
- [x] **What's New names only what's in the build:** editor, search, annotations, shared ZIMs and voice, private notes, on-device read-aloud.
- [x] **One four-platform build, published:** v1.37.66294 on GitHub Releases (pre-release), run 51183651501, from 32c11c6 with full-text search and the editor's plan check: web, Windows, Linux, Android; every file opened and checked by `scripts/verify_release_assets.py`; APK and AAB name `mba.robin.enzimeprepperslite` and carry the shared certificate; the web bundle has word search and the editor, and no book or source wording. No chatbot commits on master; chatbot and hosted AI are off in `.env.example`. (v1.36.66267 before it had titles-only search for installed ZIMs.)
- [ ] **On a real device:** editor save and reopen, annotations, search, shared folder reuse with another of our apps. Not possible from the build environment.
- [x] **DynDon install tests:** the four `src-tauri/tests/dyndon_install.rs` tests failing since Dec 10 were out of date: they installed into a private folder, which the Dec 10 shared-storage policy refuses. The app only offers shared roots (`storage_roots_list`), so no install was affected. They now install into the shared root and pass. Commit b7d7d28.

---

## CHATBOT-20261222 · Chatbot edition · gaps against the spec

Owner: chatbot thread | master | Architecture: CHATBOT-20261222 | Spec: README, architecture "Primary product requirement",
K02, K03, CHK-08H, CHK-09, owner's decisions of 2026-12-15 and 2026-12-22. Order: architect, code, test here, then one
four-platform build. `[/]` under way, `[X]` written, `✅` observed working. Proof goes beside each line.
Replaces the Gemini, cost-plus and proxy wording of CHK-08, CHK-08H and CHK-10. CHK-08H's "no local model in Lite" still holds.

Proof so far (2026-12-22): the real conversation code and `server.ts` run against `scripts/ai-standins.mjs`, once as
OpenRouter and once as Venice: 18 of 18 key checks and 20 of 20 conversation checks pass for each. Not yet run: the
installed type check, both web builds, the app in a browser, the on-device engine, the Rust and Gradle builds. No line
is `✅` until it is seen working in the app.

- [X] **CB-01 · Search whole installed ZIMs and notes for the answer.** Accept: a question finds a passage in an article never opened, in an installed ZIM, and a saved note.
  Proof: a question is answered from an article never opened, in a ZIM on the stub shelf, and from a saved note.
- [X] **CB-02 · Conversation.** Follow-up questions keep their context; the conversation survives opening a citation and a restart. Accept: ask, open a citation, go back, ask a follow-up.
  Proof: a follow-up keeps its subject, an unrelated question does not drag it in, and the conversation reloads from storage. Opening a citation needs the app.
- [X] **CB-03 · Cited answers.** Every number in an answer opens its passage or note; numbers pointing at nothing are removed; disagreement between sources is shown; nothing found gives a plain "not in your ZIMs or notes". Accept: K02 question, a contradicting note, and an unanswerable question.
  Proof: a number pointing at nothing is removed and the rest renumbered; a disagreement line is shown; nothing found gives the plain no without calling the provider.
- [X] **CB-04 · Hosted key issued to the app.** 40% of payment as the limit, short expiry, reissued with what is left, no proxy, no trial. Accept: against stand-ins for RevenueCat and the provider, limits, reissue, refund, second device and no-credit cases give the right key or none.
  Proof: limits, reissue with what is left, refund, second device, too many requests and no credit all give the right key or none, for both providers.
- [X] **CB-05 · Hosted answers on every platform,** streamed straight from the provider. Accept: the app's requests go to the provider's address with the customer's key; an expired key is replaced once without the person noticing.
  Proof: the question reaches only the provider and our service sees only the account id; a dead key is replaced once. Other platforms need their builds.
- [X] **CB-06 · Old proxy removed.** `POST /api/synthesis`, the Gemini SDK, cost-plus and hardcoded credit amounts are gone. Accept: no code path sends a question to our server.
  Proof: `POST /api/synthesis`, the Gemini SDK, the cost-plus factor and the credit amounts are deleted from `server.ts`, `package.json` and the app; the lock file no longer lists `@google/genai`.
- [/] **CB-07 · On-device answers on every platform** with wllama3 and a GGUF from shared storage. Accept: same question with no connection, zero outbound requests.
  Proof: `src/chat/onDevice.ts` is written against wllama 3.5.1. An unbought or missing model never falls back to online. The engine itself has not run.
- [X] **CB-08 · On-device purchase rule.** Version current at purchase; newer with updates. Accept: each purchase date and updates state picks the right version.
  Proof: bought December 25 gives the first version, bought after a later release gives that one, updates give the newest, nothing bought gives none.
- [X] **CB-09 · Editable draft.** Correct, reject or accept; accept as a note or a checklist with its evidence. Rejecting changes nothing. Accept: K03 first and last steps.
  Proof: correct, keep, save as note or checklist, and discard checked in the conversation code; discarding leaves the notes as they were.
- [X] **CB-10 · Changed premise.** Editing a cited note flags the saved answer, keeps its wording, and replaces it only on approval. Accept: K03 middle steps.
  Proof: an edited or deleted note is flagged, the saved words stay, and a rewrite uses the new note and never the old answer as a source.
- [X] **CB-11 · Preferences and purchase.** Pick the engine, see hosted credit left and the model's state, buy through RevenueCat; no price in code. Accept: screen shows real values from CB-04 and CB-08.
  Proof: written in `src/chat/ui/AssistantSettings.tsx`; reads credit and purchase from the service. Needs the app to see.
- [X] **CB-12 · Edition switch.** `APP_EDITION` builds either edition from one tree; ids `mba.robin.enzimepreppers` and `mba.robin.enzimeprepperslite`. Accept: both web builds pass; the lite bundle holds no chatbot screen, engine or model code.
  Proof: `scripts/app_env.py` gives each edition its own id and switches, and stops on an unknown edition. Observed 2026-12-24 on bbb4cf1 in a clean checkout: `npx tsc --noEmit` exit 0, `npx vite build` and `APP_EDITION=chatbot npx vite build` both exit 0. The lite bundle was built with source maps and its module list read: of `src/chat/` it holds only `screens.tsx`, the 24-line switch that renders nothing when the edition has no assistant; no `src/chat/ui/` screen, no engine (`hosted.ts`, `onDevice.ts`, `conversation.ts`), no model code and no wllama module.
- [X] **CB-13 · Configuration and documents.** New keys are generic, bare when missing, listed in `DOCS/CONFIGURATION.md` and the Admin-Manual. Rubric rows for CB-01 to CB-12.
  Proof: `DOCS/CONFIGURATION.md`, `ENTITLEMENTS.md`, `FRONTEND_CONNECTIONS.md`, `TEST_RUBRIC.md` rows CHAT-01 to CHAT-10, README, `revenuecat-blueprint.json`, and the Admin-Manual build instructions.
- [/] **CB-15 · Quiz on the open article.** "Quiz me on this article" in the Reader's assistant: questions written from the article's passages alone, marked on the device, each with the passage it came from; choices survive a restart. Accept: with a hosted key and with the on-device model, a quiz appears, a wrong choice shows the right one, and "Open the passage" lands on it.
  Written 2026-12-22, not yet observed with a model: `src/chat/quiz.ts`, `src/chat/ui/Quiz.tsx`, `quiz()` in `src/chat/conversation.ts`. Observed: `tests/assistantPage.test.ts` (unmarkable questions are dropped); both editions build and the lite bundle holds none of it.
- [/] **CB-16 · Page access by configuration.** `VITE_ASSISTANT_PAGE_ACCESS` = `off`, `read`, `limited` or `full`; `VITE_ASSISTANT_PAGE_WRITE_SET` names where `limited` may write. The model asks with a last `PAGE:` line; each action and each refusal is listed under the answer. Accept: at each level, a model's read, a write inside the slot and a write outside it behave as the level says.
  Observed 2026-12-22 in a browser with hand-written actions (no model): off refuses all; read reads and refuses writes; limited writes only inside `[data-assistant-slot]` and drops images, scripts and `javascript:` links; full writes anywhere and still runs no script. Not yet observed: a model producing the `PAGE:` line.
- [ ] **CB-14 · Four-platform build,** after every line above.

## Bundled prepper content

- [X] **PC-01 · Household survival manual ZIM** ✅ observed 2026-12-22 in the web build at 390 px: a first launch lists it beside the starter and its first article opens with six passages. Fifteen original articles (nuclear first minutes, fallout, potassium iodide, short-warning threats, winter, generators, small solar, quick buys, water and food, epidemics, hate crime, cyberattack outages, account safety), each naming its sources as read 2026-12-22. Accept: `pnpm test` passes `tests/fieldManual.test.ts`; a fresh install shows two ZIMs in the Library.
  Proof: `src/data/fieldManualZim.ts`, installed on first run in `src/context/EnzimeContext.tsx`. Not observed in a native build. Not reviewed by a medical or radiation professional; the first article says so.
- [ ] **PC-02 · Give the manual to installs that already have a workspace.** Only a first launch installs it today.
- [X] **PC-03 · Pictorials in ZIM articles, animation first** ✅ observed 2026-12-22 in the web build at 390 and 1280 px: three pictorials in the manual (take cover and get inside, where to shelter in a building, generator placement) play, step forward and back, and lay out as four numbered stills, with no sideways scroll and no page errors. A pictorial is stored in the article as its keyframes, each a complete drawing, so another ZIM reader shows the steps in order. Paper and devices set to reduce motion get the stills. Accept: `pnpm test` passes the pictorial case in `tests/fieldManual.test.ts`; the three articles show a player in the Reader.
  Proof: `src/lib/pictorial.ts`, `src/components/Pictorial.tsx`, `src/data/fieldManualPictorials.ts`, parsed in `src/lib/storageDb.ts`. Not observed in a native build. Printing was not observed: the app has no print command.
- [ ] **PC-04 · Keep pictorials when an article is edited.** The ZIM editor leaves diagram blocks out, so a saved edited copy of an article loses its pictorial.
- [ ] **PC-05 · Remaining pictorials:** removing contaminated clothing, stranded-car steps, bleach drops per gallon, warming a person with hypothermia.
- [X] **PC-07 · Solar article deepened and a small-wind article added.** Written 2026-12-22; the manual now has sixteen articles and its tests pass. Solar gains a worked example, apartment use, panel angle and shade, battery types, controllers and wiring. Wind covers power against wind speed, siting, what a system must have, a car alternator in a pinch and scavenged permanent-magnet motors. Not observed in the Reader or in any build. The Department of Energy wind figures come from a search excerpt of its Small Wind Guidebook; the alternator and scavenged-motor part has no official source and says so.
- [ ] **PC-06 · Interactive-first content and assistant presentation formats.** After launch; the items are in `ROADMAP.md` Phase 1b.

---

## ROUTE-20261224 · Route to release

Owner: release thread | master | Architecture: `DOCS/ARCHITECTURE.md` ROUTE-20261224 | Map: https://claude.ai/artifact/NRDnAR6fkAvLm3ZJ72LRuu

The order of the remaining work, one line per step. Each step names the checklist item that holds its acceptance test;
this section adds no new acceptance tests. The map shows the same steps with every part of the app they touch, and
takes ticks and notes from the owner. A step is ticked here only when it has been observed.

**A · Map and plan.** Agree the route before more code moves.

- [x] **A1 · Publish this map with the route and checklist** (Claude) Observed 2026-12-24: the page draws 40 parts and 40 steps in a headless browser.
- [ ] **A2 · Look over the route and tick or comment** (Robin)

**B · Lite release candidate, web first.** Get what is on master into a build you can open in a browser, so bugs surface before the long native builds.

- [x] **B1 · Type check and tests pass on master in a clean checkout** (Claude) Observed 2026-12-24 on bbb4cf1 in a clean checkout: `npx tsc --noEmit` exit 0; `pnpm test` 21 of 21.
- [x] **B5 · Both editions build for the web, and lite holds no assistant code** (Claude; CB-12) Observed 2026-12-24 on bbb4cf1: `npx vite build` and `APP_EDITION=chatbot npx vite build` both exit 0; lite module list read from source maps (CB-12).
- [x] **B2 · Four-platform build from current master** (Claude; RA-B2) Observed 2026-12-24: run 51619689935 succeeded on every platform; pre-release v1.39.68797, 15 files, each opened and checked by the publish job.
- [ ] **B3 · Publish the web build to enzime-test.robin.mba** (Claude, on your workstation)
- [ ] **B4 · Try the web build in a browser** (Robin; REL-LITE)
- [ ] **B6 · Check the three old draft pull requests and close what master covers** (Claude)

**C · Seen working on real devices.** The one open line of the lite release checklist. Nothing native has been run on a device yet.

- [ ] **C1 · Linux: install, open a ZIM, read, attach a note, close, reopen, tap the note** (Robin; A1-09)
- [ ] **C2 · Windows: the same round trip** (Robin; A1-09)
- [ ] **C3 · Android phone in airplane mode from first launch** (Robin; REL-LITE, A1-05)
- [ ] **C4 · Fix what the device runs find, then rebuild** (Claude; A1-07) The two commands once listed as missing are superseded, see A1-07; what stays open is running the commands from an installed app.
- [x] **C5 · Bring the connection documents into line with the built app** (Claude; A1-10) Observed 2026-12-24: every command the documents name is registered; see A1-10.

**D · Store and site inputs.** Values and accounts only you can supply. Everything in E and F waits on these, so they are worth starting now.

- [ ] **D1 · Privacy policy and terms addresses** (Robin; VITE_APP_PRIVACY_URL)
- [ ] **D2 · Support address and mailbox** (Robin; VITE_APP_SUPPORT_URL)
- [ ] **D3 · Choose the public domain** (Robin; VITE_APP_URL)
- [ ] **D4 · Create the Play Console app** (Robin)
- [ ] **D5 · RevenueCat project, Play app and web app** (Robin, then Claude; LP1, LP4)
- [ ] **D6 · Set the three Pro Lite prices** (Robin; LP4a)
- [ ] **D7 · Put the marketing site's source in a repository** (Claude; Rule 17)
- [ ] **D8 · Record every new value in the Admin-Manual and point .env at it** (Claude; Rule 0ab)

**E · Purchases and the Play test.** Real purchase, restore and the closed test that starts Google's 14-day clock.

- [ ] **E1 · A real purchase and restore on Android** (Robin with Claude; LP1, LP3, A1-08)
- [ ] **E2 · Signed APK checkpoint verified** (Claude; LP2, LP2a)
- [ ] **E3 · Upload the AAB and symbols to a Play closed test** (Robin; LP3)
- [ ] **E4 · A real order through web billing, restored on a second device** (Robin with Claude; LP4)
- [ ] **E5 · Store listing** (Claude drafts, Robin submits; CHK-12)

**F · Launch lite.** Public release on every platform.

- [ ] **F1 · Promote the pre-release to a release** (Claude)
- [ ] **F2 · Site and web app live on the chosen domain** (Claude, on your workstation)
- [ ] **F3 · Play production once the closed test has run** (Robin)
- [ ] **F4 · Admin-Manual journal and app inventory updated** (Claude)

**G · Chatbot edition.** Builds from the same tree. Starts once lite is out.

- [ ] **G1 · Chatbot edition seen answering in a browser** (Claude; CB-01 to CB-03)
- [ ] **G2 · On-device engine runs with a model from shared storage** (Claude; CB-07)
- [ ] **G3 · Quiz and page access seen with a real model** (Claude; CB-15, CB-16)
- [ ] **G4 · Choose the provider, deploy the service, supply its keys** (Robin, then Claude; CB-04, CB-05)
- [ ] **G5 · Four-platform chatbot build** (Claude; CB-14)
- [ ] **G6 · Flagship test: adapt a field guide offline** (Robin; K01 to K04)

**H · After launch.** Already recorded in ROADMAP.md. Listed so nothing is lost.

- [ ] **H1 · Survival manual follow-ups** (Claude; PC-02, PC-04, PC-05)
- [ ] **H2 · What's New publisher and measurement** (Claude; HOME-02, HOME-04)
- [ ] **H3 · Screen redesign with an approved baseline** (Claude; UI-01 to UI-03)
- [ ] **H4 · Knowledge layer and the pysanky navigator** (Claude; ROADMAP.md)

## OPEN-20261226 · What a reader sees when a ZIM opens

Owner: release thread | Architecture: `DOCS/ARCHITECTURE.md` OPEN-20261226 | Decided by Robin 2026-12-26

Observed means seen in Chromium on the web build served by `server.ts`, 2026-12-26. Nothing here has been seen in a native window yet.

- [x] **OPEN-01 · A ZIM opens on its own main page.** Observed: the field starter and the survival manual each open on "Where do I begin?".
- [x] **OPEN-02 · The main page lists where to go.** Observed: subjects in urgency order, each article a button that opens it.
- [x] **OPEN-03 · Search bar with expandable advanced search on the main page.** Observed: "this ZIM only" does not find a term that lives in the other ZIM; "all my ZIMs" does.
- [x] **OPEN-04 · One way back from any article.** Observed: "Start page" returns to the main page.
- [x] **OPEN-05 · The drop-down lists this ZIM only.** Observed: 7 entries for the starter. Above 150 articles it becomes "Find an article" (written, not observed: no large ZIM could be fetched here).
- [ ] **OPEN-06 · A ZIM with no main page shows the start page.** Written, not observed.
- [ ] **OPEN-07 · A Kiwix ZIM (Wikipedia) opens on its main page with working links, desktop and Android.** Written, not observed: needs a device and a download.
- [x] **OPEN-08 · Notes survive the change.** Observed: a note written in the v1.39.68797 web build is still listed and still opens beside its passage after loading this build; the starter then opens on its main page.
- [x] **OPEN-09 · Drop-downs readable in dark themes.** Observed in Night Vision Red: dark background, light text, app-drawn. Not yet seen in WebKitGTK, where the defect was reported.
- [x] **OPEN-10 · New typed note starts empty.** Observed.
- [x] **OPEN-11 · Catalogue failure is reported.** Observed: "The ZIM catalogue could not be reached".
- [x] **OPEN-12 · Works offline after first load.** Observed: reload with the network off shows the app and the saved note.
- [x] **OPEN-13 · `npm start` runs.** Observed: `node server.ts` listens.

Route step B4 (web build tried against the rubric), browser part, 2026-12-26: reader, highlight, bookmark, note, Notes screen, search, Library, Fit to storage, Offline check and Themes render and work; no purchase or assistant prompts on any screen. Not checkable in this environment: a Kiwix download and the read-aloud voice (both hosts blocked here).

Review findings on the pull request, 2026-12-26, all four read against the code and fixed. None is observed on a device yet.

- [ ] **OPEN-14 · A downloaded ZIM's article with links opens in the native apps.** The shell sends one record per link (`InternalLinkDto`); the adapter read them as plain keys, on master as well. The wire type now matches and only links that lead to an article are kept.
- [ ] **OPEN-15 · Upgrading keeps the workspace when the shared folder refuses the new bundled ZIM.** The shared folder never replaces a ZIM under the same name; the refusal is now caught, the stored file is left as it was, and the contents page comes from the copy built into the app.
- [ ] **OPEN-16 · The start page of a ZIM with no main page shows on every open, not only the first.**
- [x] **OPEN-17 · A large ZIM read by sampling keeps its main page.** Observed with a sample limit of 3: the main page is the first article read. Redirects from the header's main page or `W/mainPage` are followed (written, not observed: no such file here).
- [ ] **OPEN-18 · A main page whose heading is itself a link keeps the heading and its links.** Written, not observed.
- [ ] **OPEN-19 · Links on a main page inside a folder (`docs/index.html`) resolve from that folder.** Written, not observed.
- [x] **OPEN-20 · A ZIM written by EnZIME shows its articles in libzim, which Kiwix is built on.** Before: libzim 9.8.2 reported 0 articles and a failed checksum for the survival manual. Observed 2026-12-26 after the change: 21 articles, main page `start` ("Where do I begin?"), lookup by path, random pick, checksum valid. The Kiwix apps themselves were not run. EnZIME's own reader opens both the old and the new layout (observed, 21 articles each).
- [x] **OPEN-21 · A main page past the first 2,000 entries of a ZIM kept whole is still found.** Observed 2026-12-26: a 2,501-article ZIM whose main page sorts last opens with that page among the 250 read.
- [x] **OPEN-22 · An article chosen from the drop-down, or reached by Previous, Next or reading on aloud, becomes the one to carry on reading.** Drop-down observed in Chromium 2026-12-26; the other three written, not observed.
- [ ] **OPEN-23 · Going back to the Reader with nothing named keeps a ZIM's listed start page.** Written, not observed.
- [ ] **OPEN-24 · A ZIM opened from a file, from Get ZIMs or after DynDon starts on its main page.** Written, not observed.
- [ ] **OPEN-25 · The drop-down is offered by the ZIM's own size, not by the part of it held in memory.** Written, not observed with a large ZIM.
- [ ] **OPEN-26 · After an upgrade that leaves the older bundled ZIM in the shared folder, "Check the file is whole" still passes.** Written, not observed (needs a native build).
- [ ] **OPEN-27 · Natively, a main-page link with `#part` or `?query` opens the page it names, and a link named like `__proto__` does not stop the main page loading.** Written, not observed (needs a native build).
- [x] **OPEN-28 · A plain "Search your ZIMs" after a search inside one ZIM searches everything again.** Observed in Chromium 2026-12-26: the query and the ZIM scope are cleared.
- [ ] **OPEN-29 · A main-page link that names a redirect opens the article the redirect ends at.** Written, not observed (EnZIME's own writer makes no redirects; needs a Kiwix ZIM).
- [ ] **OPEN-30 · Natively, main-page links are checked against the ZIM's own index.** Not done. The shell guesses a key from the link's text and does not say whether the entry exists or is an article, so the app works the key out from the link (`src/platform/tauri/index.ts`). Known gap until the shell checks the index: a top-level folder with a one-letter capital name (`/Q/Guide`) is read as a namespace. Since OPEN-31 every main-page link gets its button again, whatever its name ends in (`C/Node.js`, `manual.pdf`); a link that is not an article lands on search. Names that end like a file are still left out of the lists of articles on offer (`src/lib/zimResourceName.ts`). Needs a Rust change that is compiled and run natively.
- [ ] **OPEN-31 · A page that cannot open lands somewhere useful, never on an error (Robin, 2026-12-27: "it has to default instead of error").** Written, not observed (native only). In the shell page loader of `src/context/EnzimeContext.tsx`: if the ZIM's first page fails, the start page with search is shown; if a named page fails, the one article with exactly that title is opened when there is exactly one, otherwise search opens on that title inside that ZIM with a plain note, and the Reader goes back to the ZIM's first page. The order of these defaults is Claude's choice; Robin named none. The page that would not open is taken off the article lists so search does not offer it back; its main-page button stays and lands on search again. An entry the shell hands over that is not text (a PDF stored as an article) is refused in the adapter and takes the same route. Known and left: links to downloads count toward the 400-button limit of a main page. Added in the review rounds that followed, all written and none observed natively:
  - Pages that would not open are remembered for the session (`unopenableArticleIds`), so native title search does not offer them back; the list is cleared when the ZIM list is refreshed, so a newly downloaded edition starts clean.
  - "Check the file is whole" reports a ZIM whose first page is not text as sound and says it starts on its search page (`NotAPageError` in `src/platform/ports.ts`).
  - Read-aloud gets no article while the generated start page is showing (`src/views/ReaderView.tsx`).
  - The topic drop-down is offered only when the list of articles held is the whole ZIM and no longer than 150 (`listsWhole` in `src/views/ReaderView.tsx`). Not changed: a complete older local ZIM with 120 to 150 articles and no recorded count shows no drop-down, since it cannot be told from a sampled import.
  - Native link keys are worked out as a browser would: from the folder of the page, from the key the shell actually read after a redirect, with `.` and `..`, a closing slash for a folder, and a namespace named again after climbing out of one (`../A/Guide` on `A/Home` is `A/Guide`). The main-page resolver prefers that key and keeps its own reading as a fallback. Tried on sample links with a copy of the logic, not in a native window.
