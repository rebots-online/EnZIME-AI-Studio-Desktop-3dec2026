# EnZIME v5 — System Architecture (`DOCS/ARCHITECTURE.md`)

```yaml
Project:          EnZIME v5 (Pro-Prepper Pro Lite)
Document:         DOCS/ARCHITECTURE.md
Version:          5.0.0-rc1
Date:             2026-12-08
Status:           Approved Baseline (Phase 0 Published)
Priority update:  2026-12-13 · S11 · first engineering priority immediately after Lite beta upload
Product decision: 2026-12-17 · K01–K04 · full EnZIME and appliance · target design
Source Revisions:
  - EnZIME v5 UI Repo (AI Studio):  branch `main` (working tree synced to `origin/master`)
  - EnZIME v4 Engine Repo:          https://github.com/rebots-online/EnZIME-v4
                                    branch `master` @ 25764bae0a9d52d53dd94c9681bdc4ea9e7291bf (v1.29.08988)
  - Vendored AnZimmermanLib:        vendor.anzimmerman.c73245e (source commit b1d44d4, key fix c73245e)
  - Vendored Tauri 2:               vendor.tauri.v2.11.1 (tag tauri-v2.11.1, commit e5ae5b93cdd310045191cc0526f253140ad64b87)
  - Vendored wllama3:               vendor.wllama.3.5.1 (tag 3.5.1, commit 766d28e03eeac044fe055327d06b83d3f9b84544)
Target Org Branch: origin/master (explicitly normalized from AI Studio `main`)
Dependencies:
  - Rust workspace & SQLite schema `enzime.sqlite.v1` + DynDon migration (from EnZIME-v4)
  - Sidecar schema `enzime.sidecar.cbor.v1` & Entitlement schema `enzime.entitlement.cbor.v1`
  - React 19 + Vite 8 + Tailwind CSS v4 + vite-plugin-pwa + DOMPurify (from EnZIME v5 UI)
  - @google/genai (server-side hosted synthesis proxy) + RevenueCat (Play Billing + Web Billing)
```

---

## Primary product requirement — personal knowledge that evolves offline

**EnZIME’s #1 differentiator is the ability to annotate, synthesize and adapt knowledge locally, then deliberately let selected detail atrophy.** The local LLM enables this workflow in full EnZIME and on the appliance. The reader decides which conclusions to adopt and how much source detail to carry. This section defines the intended behavior. K01–K04 in CHECKLIST.md track implementation and proof.

1. **Annotate.** Keep the personal observation, attachments, source edition, passage address, quoted text and surrounding context together. A later edit creates a new revision. Preserve the original source separately.
2. **Synthesize locally.** Retrieve relevant passages and annotations from the selected collection. Generate an editable draft entirely on the device or designated offline appliance. Identify the source of each claim, flag disagreement, and let the reader correct or reject the draft. Save accepted revisions explicitly with their evidence links.
3. **Adapt.** A saved synthesis can become a field note or checklist for a particular situation. Track the inputs used. A revised observation marks dependent conclusions for review and preserves the previously accepted wording until the reader approves a revision.
4. **Allow deliberate atrophy.** DynDon previews the effect of reducing global, domain or topic depth. Distinguish retained evidence, omitted detail, preserved personal work, recoverable bytes and the source required to restore depth. Keep accepted work and its provenance independently of the source archive. Mark omitted evidence unavailable and preserve the identifying reference. Never present a generated summary as the original passage.
5. **Verify before reclaiming space.** Stage the derived edition, reopen it offline, verify retained material and personal work, then commit the replacement with rollback on failure. Report actual space reclaimed separately from the size difference. Restore omitted detail only from an available matching source. Resolve ambiguous matches with the reader.

**Edition boundary.** Lite shares the Reader, annotation and DynDon foundations. Hosted inference is its first development priority after the beta upload. Only Lite permanently excludes local LLM inference. The flagship offline workflow must work without cloud access, including after a cold restart.

## 1. Branch & Repository Normalization Rule (`main` vs. `master`)

- The AI Studio repo defaults to **`main`**; **`EnZIME-v4`** and organizational release pipelines use **`master`**.
- **Integration Policy**:
  1. Pin upstream `EnZIME-v4` read-only at `origin/master` commit `25764bae0a9d52d53dd94c9681bdc4ea9e7291bf` (`v1.29.08988`, package `mba.robin.enzime`).
  2. All release and integration work in EnZIME v5 targets **`origin/master`** (fast-forwarded from the pinned AI Studio `main` snapshot). Never target `main` for release artifacts or CI lanes.
  3. Every coder task in `CHECKLIST.md` references both the v5 UI surface and the exact pinned v4 crate/module it reuses.

---

## 2. System Architecture & Runtime Topology

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│                     EnZIME v5 Frontend (React 19 · Vite · Tailwind)               │
│  ┌─────────────┐ ┌──────────────┐ ┌───────────────┐ ┌────────────┐ ┌───────────┐  │
│  │ Home &      │ │ Library &    │ │ Reader &      │ │ DynDon     │ │ Research  │  │
│  │ Readiness   │ │ Browse (K+E) │ │ Anchored Notes│ │ Depth UI   │ │ & Billing │  │
│  └──────┬──────┘ └──────┬───────┘ └───────┬───────┘ └─────┬──────┘ └─────┬─────┘  │
│         └───────────────┴────────┬────────┴───────────────┴──────────────┘        │
│                                  ▼                                                │
│  ┌─────────────────────────────────────────────────────────────────────────────┐  │
│  │         Typed Service Facade (Tauri IPC Bridge / PWA IndexedDB Adapter)     │  │
│  │  zimService · catalogService · annotationService · dyndonService ·          │  │
│  │  synthesisService (Hosted -> Offline Extractive -> wllama3) · billingService│  │
│  └──────────────────┬─────────────────────────────────────────┬────────────────┘  │
└─────────────────────┼─────────────────────────────────────────┼───────────────────┘
                      │                                         │
      ┌───────────────▼───────────────────────┐   ┌─────────────▼──────────────────┐
      │   Tauri v2 Native Shell (v4 Reuse)    │   │   Hosted Companion (Online)    │
      │   Android · Windows · Linux           │   │                                │
      │ ┌───────────────────────────────────┐ │   │ ┌────────────────────────────┐ │
      │ │ Reuse from EnZIME-v4@25764ba:     │ │   │ │ Express Proxy (/api/*)     │ │
      │ │ • crates/zim-anzimmerman          │ │   │ │ • POST /api/synthesis      │ │
      │ │   + VENDOR/AnZIMmermanLib-src     │ │   │ │   (@google/genai, model    │ │
      │ │ • crates/zim-cluster-cache        │ │   │ │   verified in response)    │ │
      │ │ • crates/catalog-openzim          │ │   │ │ • GET /api/catalog/kiwix   │ │
      │ │   (kiwix.rs + enzime_json.rs)     │ │   │ │ • GET /api/catalog/enzime  │ │
      │ │ • crates/storage-sqlite +         │ │   │ │ • RevenueCat -> Ed25519    │ │
      │ │   crates/annotations + sidecar    │ │   │ │   entitlement issuer       │ │
      │ │ • crates/dyndon (extended for     │ │   │ └─────────────┬──────────────┘ │
      │ │   global/domain/topic depth)      │ │   │               ▼                │
      │ │ • crates/entitlement (Ed25519)    │ │   │ ┌────────────────────────────┐ │
      │ │ • crates/retrieval +              │ │   │ │ RevenueCat (Play + Web)    │ │
      │ │   crates/inference-wllama (72h)   │ │   │ │ + Kiwix OPDS / EnZIME CDN  │ │
      │ │ • Android SharedStoragePlugin     │ │   │ └────────────────────────────┘ │
      │ │ • Android RevenueCat Plugin       │ │   └────────────────────────────────┘
      │ └───────────────────────────────────┘ │
      └───────────────────────────────────────┘   ┌────────────────────────────────┐
                                                  │   PWA / Webapp Runtime         │
                                                  │ • vite-plugin-pwa + Workbox SW │
                                                  │ • Offline UI + Font Cache      │
                                                  │ • IndexedDB + Clean-Room ZIM   │
                                                  │ • RevenueCat Web Billing SDK   │
                                                  └────────────────────────────────┘
```

---

## 3. Complete v4 Reuse Inventory — Every v5 Control Mapped

Audited against `rebots-online/EnZIME-v4` `master@25764bae0a9d52d53dd94c9681bdc4ea9e7291bf`.

| v5 View & Controls | Data Source | Existing v4 Component Reused (`EnZIME-v4@25764ba`) | Integration Work Needed | Built-App UI Verification |
| --- | --- | --- | --- | --- |
| **X01 Home**: Reading desk, storage card, workspace links | SQLite / IndexedDB + disk roots | `ipc::home_snapshot`, `ipc::storage_roots_list`, `crates/application::home` | Replace mock counts with persisted store; omit unwired v4 `memory_inbox` actions (hazard B-5). | Launch offline -> verify last-opened ZIM, real archive size, and live note count. |
| **R01 Library**: Installed ZIM cards, search/lang/sort, multi-select stitch, manage/delete | SQLite packs / IndexedDB + `DiskPackStore` | `ipc::pack_list`, `ipc::reader_open`, `crates/zim-cluster-cache` | Wire `Open in Reader` to real ZIM reader; wire `Delete ZIM` to actual storage reclamation while retaining notes; pass multi-select IDs to DynDon. | Open real `.zim` from Library -> article renders; delete test archive -> storage drops while notes remain. |
| **R02 Browse Library**: **Kiwix Library** & **EnZIME Library** tabs, search, download, verify | Live Kiwix OPDS/Metalink + EnZIME JSON catalog | `crates/catalog-openzim` (`kiwix.rs`, `enzime_json.rs`), `crates/transfer-http`, `ipc::catalog_search`, `ipc::install_*`, `ipc::job_list` | Expose both **Kiwix Library** and **EnZIME Library** tabs; resolve Metalink exact size/mirrors/digests; wire real download progress, SHA-256 verification, and offline mount. | Download 1 item from Kiwix Library and 1 from EnZIME Library -> verify digest -> open both offline. |
| **R03 Import & Check**: Local `.zim` picker & SHA-256 integrity verification | Native FS / Android SAF / Browser File Picker | `shared_storage.rs`, `crates/zim-anzimmerman`, `crates/transfer-file`, `ipc::shared_storage_request_access` | Replace text filename form with real binary `.zim` file picker + clean-room header/directory parser (`c73245e`) + real SHA-256 digest computation. | Select real `.zim` -> exact byte size, entry count, and SHA-256 populate; verify checksum passes. |
| **R05 Reader**: Article rendering, prev/next, font size, diagram zoom, bookmarks | `AnZimmermanLib` + `reader_resources` / clean-room ZIM parser | `crates/zim-anzimmerman` (`sanitize.rs`, `archive.rs`), `reader_resources.rs`, `ipc::reader_article`, `ipc::reader_search_titles` | Sanitize ZIM HTML with DOMPurify/v4 sanitizer; attach deterministic semantic passage anchors (`heading_slug + text_fingerprint`); fix `bio-2` -> `cite-2` citation bug. | Open real `.zim` article -> follow internal links -> adjust typography -> reload offline cleanly. |
| **R05/R06 Annotations**: Click-passage note, rich formatting, sketch, voice, photo, video, sidecar | SQLite `enzime.sqlite.v1` / IndexedDB + object blobs | `crates/storage-sqlite::annotations`, `crates/annotations`, `crates/object-store`, `crates/sidecar`, `ipc/annotations.rs`, v4 capture widgets | Replace `document.execCommand` with modern range formatting; persist real sketch PNGs, MediaRecorder audio clips, and photo uploads; implement 5-note Free taste-test + passage jump-back. | Attach note to specific passage -> close app -> reopen in airplane mode -> click note -> Reader scrolls and focuses that exact passage. |
| **R04 Search & R08 Bookmarks**: Cross-ZIM search, bookmarks & history | `DiskEntryCatalog` / IndexedDB + SQLite | `ipc::reader_search_titles`, `crates/retrieval`, `crates/storage-sqlite::query` | Search across retained entries of all mounted ZIMs (never returning excluded topics after DynDon); persist bookmarks & history across cold restarts. | Search term across 2 mounted ZIMs offline -> open hit; bookmark -> cold restart offline -> persists. |
| **D01/D08 DynDon**: Global budget, **per-domain**, **per-topic** depth, excerpt & stitch | `DiskPackStore` + `crates/dyndon` | `crates/dyndon` (`cluster_fit.rs`, `manifest.rs`), `crates/zim-cluster-cache` (`disk/plan.rs`, `disk/selection.rs`), `ipc/dyndon/*` | Add hierarchical **global**, **per-domain**, and **per-topic** depth controls (keep 1 domain or topic subset); build real repacked `.zim`; report exact before/after bytes recovered; test anchor survival separately. | Keep 1 domain + subset of topics -> apply -> check real bytes recovered -> reopen archive -> verify retained vs. excluded topics and check saved note anchor. |
| **D07 Storage Locations**: Internal / SD / USB volumes | OS disk telemetry / Android SAF / Browser Storage API | `ipc::storage_roots_list`, `ipc::shared_storage_request_access`, `shared_storage.rs` | Display real storage quota/usage (`navigator.storage.estimate` on PWA; `storage_roots_list` on Tauri); persist active volume selection. | Inspect Storage Locations -> numbers reflect actual local usage & quota. |
| **R05 Sidebar & O01 Research**: Cited AI synthesis over ZIM + personal notes | `crates/retrieval` + Hosted Gemini proxy (48h) + `wllama3` (72h) | `crates/retrieval`, `crates/application::ask`, `VENDOR/wllama3`, `crates/inference-wllama` | **48h**: Express `POST /api/synthesis` via `@google/genai` (configurable model defaulting to `gemini-4-hydrogen`), enforcing prepaid **full cost-plus** metering (1.35× upstream token cost, HTTP 402 if balance is $0) and returning verified `modelId`, token/cost receipt, and clickable citations to both ZIM passages AND personal notes. **72h**: Wire `crates/inference-wllama` behind same `SynthesisProvider` interface. | Top up prepaid credits -> ask 1 question spanning a real ZIM passage + personal note -> citations reopen both sources, display verified model ID, and deduct cost-plus charge. |
| **X02 Readiness & S01 Billing/Settings**: Offline checks, RevenueCat entitlement, Cost-Plus AI Credits, Day-31 grace, PWA install | `crates/entitlement` + RevenueCat Play/Web | `ipc::readiness_get`, `crates/entitlement` (`policy.rs`, `artifact.rs`), `billing.rs`, `stores/entitlementStore.ts` | Enforce `useCapability` across Rust IPC + UI (fixes v4 blocker B-3); integrate RevenueCat Play Billing + Web Billing for Pro Lite subscription (`enzime.entitlement.cbor.v1`) AND consumable prepaid Hosted AI Credit packs (zero subsidy); enforce Day-31 grace rules; add `PWAInstallButton` + `OfflineIndicator`. | Free user hits 6th rich note or DynDon -> Upgrade Sheet opens; hosted synthesis with $0 credits prompts prepaid top-up even on Pro Lite; verify Day-31 offline grace preserves Read/Edit/Basic-Note/Export. |

---

## 4. Engineering Milestones & Store-Launch Schedule

**S11 sequencing decision · 2026-12-13.** **Lite includes hosted inference after beta. Local LLM inference is permanently excluded from Lite**, including model downloads, local provider selection and local generation. Offline search and Reader read-aloud are independent. Preserve the hosted inference scaffolding. Keep it disconnected and invisible in the Lite beta, including chat controls and AI credit offers. As soon as the beta upload succeeds, hosted inference becomes the first engineering priority. Start integration in the next Lite development build while beta review proceeds. Store approval, public release and on-device inference are independent of this trigger. The upload itself does not switch on any service for beta users. This decision supersedes the earlier timing and UI instructions for S11.

| Track | Target | Milestone | Acceptance Gate |
| --- | --- | --- | --- |
| **Engineering** | **T+36h** | **Pro-Prepper Lite Core** (Reader + Dual Browse Library + DynDon + Annotations) | Real `.zim` via `AnZimmermanLib` -> passage note saved -> close & reopen in airplane mode -> click note returns to passage. Separate step verifies anchor survival (or honest excluded-passage fallback) after DynDon resize. Dual Browse Library downloads, verifies, and opens offline from both Kiwix and EnZIME. DynDon global/domain/topic prune recovers measurable disk bytes. |
| **Engineering** | **Immediately after Lite beta upload** | **Hosted inference in Lite** | Connect the hosted provider in the next Lite build. Verify answers citing both a ZIM passage and a personal note, navigation to each source, cost-plus accounting and offline search fallback. |
| **Engineering** | **T+72h** | **On-device inference proof (higher edition only, permanently outside Lite)** | `VENDOR/wllama3` (`3.5.1`) + `crates/inference-wllama` + `crates/retrieval` execute the same dual-source (ZIM passage + personal note) cited question air-gapped. Commercial release date for On-Device AI Add-On decided independently. |
| **Store-Launch / GTM** | **Days 4–7** | **RevenueCat Enforcement & Multi-Platform Builds** | RevenueCat Play Billing (Android Kotlin plugin) + Web Billing (Desktop/PWA) issuing signed `enzime.entitlement.cbor.v1`; chatbot disconnected in the initial Lite beta; Day-31 grace enforced; signed CI lanes from `origin/master` (Android AAB/APK, Linux cross-compiled Windows EXE+NSIS, Windows native MSI/MSIX for MS Store, Linux AppImage/deb/rpm, PWA Lighthouse pass). |
| **Store-Launch / GTM** | **Week 2–3** | **Compliance, Closed Beta & v1.0 GA** | Content attributions (Wikipedia CC BY-SA, FAA, iFixit, Appropedia), medical/aviation disclaimers, offline-first privacy policy, closed beta track, public launch. |

---

## 5. Entitlement Matrix, Day-31 Grace Policy & Offline Acceptance Criteria

### 5.1 Entitlement Matrix (Lite beta and subsequent hosted Lite releases)

- **Free (v1.0 GA)**: Full offline ZIM Reader (`AnZimmermanLib` clean-room engine — zero upstream `libzim`), local `.zim` import & SHA-256 verify, title search, bookmarks, Kiwix & EnZIME public catalog downloads, unlimited plain-text notes, JSON backup export, and **Rich Annotation Taste-Test** (unlimited on bundled starter `.zim` + up to **5 rich multimedia annotations** across user `.zim` files).
- **Pro-Prepper Pro Lite (v1.0 GA · RevenueCat Subscription)**: Unlimited rich annotations (sketch, voice, photo, video), Sidecar `.cbor` export/import, DynDon global/per-domain/per-topic resizing, excerpting & stitching, and curated Pro-Prepper packs. **Includes zero subsidized hosted LLM tokens.**
- **Lite hosted inference — full cost-plus prepaid credits**: Start integration immediately after the initial beta upload. The production provider must be **OpenRouter** or **Venice.ai** using server-side admin-key provisioning so each user's app receives a short-TTL scoped user API key whose hard spend limit is set at **40% off their prepaid amount** (60% provider spend cap, 40% covering store fees, payment processing, and margin — zero subsidy risk).
- **On-Device AI Add-On (higher edition only, never Lite)**: Air-gapped local LLM synthesis via `VENDOR/wllama3` (`crates/inference-wllama`), targeted for the CHK-09 proof and released on a separate commercial schedule (zero marginal server inference cost).

### 5.2 Day-31 Offline Grace Policy (After 30-Day Offline Lease Expires)

- **Always Allowed on Day 31 Offline**: **Read** all installed/resized/stitched ZIMs and all existing annotations/media; **Edit** any existing note; **Create** new bookmarks and new plain-text passage notes; **Export** all notes, attachments, backups, and sidecars.
- **Paused Until Online Refresh**: Creating new rich multimedia attachments beyond Free limit, running new DynDon resize/stitch jobs, and downloading Pro curated packs. Controls remain visible with an honest *"Offline grace expired (Day 31) — connect once to refresh subscription"* notice. (Hosted synthesis already requires connectivity + prepaid cost-plus credits.)

### 5.3 Separate Native vs. PWA Offline Acceptance Criteria

- **Native (Tauri v2 Android / Windows / Linux)**: First launch directly in **airplane mode** with zero prior network session, using bundled starter `.zim` -> navigate article -> attach passage note -> force-close -> reopen in airplane mode -> click saved note -> returns to exact passage.
- **PWA / Webapp**: Initial online load & Service Worker precache install -> enable airplane mode -> **cold restart** standalone PWA -> open a **real local `.zim` file** -> navigate article -> attach passage note -> cold restart offline -> click saved note -> returns to exact passage.

---

## 6. Security & Reliability Invariants

- **Server-Only Secrets**: `GEMINI_API_KEY` and RevenueCat server keys remain strictly in server `process.env` (never exposed to browser/Tauri frontend).
- **SSRF & Content Sanitization**: Catalog proxy routes restrict outbound fetches to allowlisted HTTPS hosts (`library.kiwix.org`, `download.kiwix.org`, `mirrors.dotsrc.org`, and configured EnZIME catalog origin) and block private/loopback IP ranges; ZIM HTML is sanitized via DOMPurify / `crates/zim-anzimmerman::sanitize` before rendering.
- **Honest Failure Handling**: Missing API keys, upstream errors, or invalid checksums surface explicit user-facing errors and never fall back silently to fabricated AI outputs or fake verification passes.

---

## 7. Amendment AMD-1 (2026-12-10) — Assimilate the Tauri 2 shell and bind the interface to it

Status: **SIGNED OFF by the operator, 2026-12-10 04:45 to 04:47 UTC** ("rules are to serve"; "my only concern right now is to complete so if it means go with your flow then amen"). Proposed 2026-12-10 04:42 UTC. Work proceeds row by row from `CHECKLIST.md` phase AMD-1.

### 7.1 Observed state (map)

CodeGraph is not installed in the cloud session that wrote this; the map below comes from reading the named files in full.

- This repository at `master` contains no Tauri 2 code: no `src-tauri/`, no `@tauri-apps/*` dependency, no Rust. Sections 2 and 3 above specify a "Typed Service Facade (Tauri IPC Bridge / PWA IndexedDB Adapter)" and a v4 shell; neither was built here.
- Every screen reaches data through `src/context/EnzimeContext.tsx`, which calls IndexedDB (`src/lib/storageDb.ts`), browser APIs, and 13 addresses on the Express server in `server.ts`. `src/platform/ports.ts` declares the 12 connections as types; nothing imports it.
- The working Tauri 2 application is `rebots-online/EnZIME-v4` (`apps/reader/src-tauri`, identifier `mba.robin.enzime`, 20 crates, 4 vendored trees, Android `SharedStoragePlugin.kt`). `lib.rs` registers 41 commands. Its front end calls them through six service files (`apps/reader/src/services/*.ts`) with `invoke` from `@tauri-apps/api/core`.
- Section 1 above pins v4 by commit reference. That contradicts the vendoring rule (real files in this tree, never a pointer) and is superseded by 7.2.

### 7.2 Vendoring (INC-15: clone once, at home, lock, assimilate)

| Path in this repository | Holds | Source |
| --- | --- | --- |
| `VENDORED/rebots-online/EnZIME-v4/` | The whole v4 tree as plain files: `apps/`, `crates/`, `VENDOR/` (tauri 2.11.1, wllama3, AnZIMmermanLib-src, knowledge-pysanky), `schemas/`, `scripts/`, `services/`, `signing/`, `tools/`, `DOCS/`, `LIBS/`, `LOGS/`, `dist/`, manifests and lock files. Untouched after the clone. | `https://github.com/rebots-online/EnZIME-v4` `master` |
| `VENDORED/rebots-online/EnZIME-v4.UPSTREAM-VENDOR.lock` | Remote URL, branch, commit hash, commit date, vendor date, method, verification recipe. Written before the embedded `.git` is removed. | this repository |

Git LFS is not used (operator, 2026-12-10: no budget for it); every vendored file is an ordinary git blob, exactly as in v4, which has no LFS either. The whole v4 tree is carried, `dist/` included (operator, 2026-12-10: "if it's in dist/ then just copy them in"). The lock file records the count and the largest file's checksum.

### 7.3 End-state layout

```text
repo root
├── src/                      interface (React 19, the redesigned screens)
│   └── platform/
│       ├── ports.ts          the 12 connections (exists; the contract)
│       ├── index.ts          picks the adapter once at start: Tauri when
│       │                     window.__TAURI_INTERNALS__ exists, else browser
│       ├── tauri/            adapter 1: invoke() to the commands in 7.4
│       └── browser/          adapter 2: today's IndexedDB and browser code,
│                             moved here unchanged in behaviour
├── src-tauri/                the shell that is built: starts as a copy of
│                             VENDORED/.../apps/reader/src-tauri, then gains
│                             the commands in 7.5; frontendDist = ../dist
├── Cargo.toml                workspace: src-tauri + the crates, by path into
│                             VENDORED/rebots-online/EnZIME-v4/
├── build_all.sh              the only place a version is set
└── VENDORED/                 7.2
```

Screens and `EnzimeContext.tsx` call `platform.<connection>.<operation>()` only. No screen calls `fetch('/api/…')`, `invoke`, IndexedDB or a browser storage API directly. Tauri 2 targets Android, Windows and Linux; the browser adapter is the Web target of the organizational default and needs no server to open and read a book. `server.ts` stays in the tree and is no longer something the app requires.

### 7.4 Entity table — connections bound to commands that exist in v4

Command names and argument names are the ones registered in v4 `lib.rs` and used by its services. Arguments are camelCase on the wire.

| Connection (`ports.ts`) | Operation | Tauri command | Arguments | Returns |
| --- | --- | --- | --- | --- |
| S2 books | open a book | `reader_open` | `packId` | `OpenPackResponse { packId, title, mainPageKey }` |
| S2 books | read an article | `reader_article` | `packId, articleKey` | `ArticleResponse { title, rawHtml, mimeType, internalLinks }` |
| S2 books | search titles | `reader_search_titles` | `packId, query, offset?, limit?` | `ReaderTitleSearchPage` |
| S2 books | list installed | `pack_list` | `offset?, limit?` | `PageResult<PackManifest>` |
| S3 space | list places | `storage_roots_list` | none | `StorageDestination[]` |
| S3 space | ask for access | `shared_storage_request_access` | none | nothing |
| S4 catalog | search | `catalog_search` | `query, languageBcp47?, category?, offset?, limit?` | `CatalogPage` |
| S4 catalog | plan / cut to size | `install_plan` | `catalogEntryId, destinationStorageRootId, budgetBytes?, cutStrategy?, preferredDomain?, selectionProfileId?` | `InstallPlan` |
| S4 catalog | download | `install_start`, `install_cancel`, `job_list` | `installPlanId`; page | `DownloadJob`; `PageResult<DownloadJob>` |
| S1 home | resume and readiness | `home_snapshot`, `readiness_get`, `app_bootstrap` | none | `HomeSnapshot`, `ReadinessReport` |
| notes | list, create, change, remove, restore | `annotation_list`, `annotation_create`, `annotation_update`, `annotation_delete`, `annotation_restore` | as in v4 `annotationService.ts` | `AnnotationRecord` |
| S9 capture | store a sketch, voice clip, photo | `annotation_asset_begin`, `annotation_asset_chunk`, `annotation_asset_commit`, `annotation_assets_list` | as in v4 | `AnnotationRecord` |
| notes | notebooks and tags | `notebook_tree`, `notebook_create`, `notebook_update`, `tag_list`, `tag_create` | as in v4 | `NotebookNode`, `TagSummary` |
| S5 import | bring in a notes layer | `sidecar_layers`, `sidecar_import_plan`, `sidecar_import_commit` | `bytesBase64`; plan id | `SidecarImportPlan`, `SidecarLayer` |
| S7 billing | plan state | `billing_status`, `billing_plans`, `entitlement_decisions`, `entitlement_refresh`, `entitlement_restore` | `licenseId` for restore | `BillingStatus`, `Plan[]` |
| S12 shell | open a link outside | `tauri-plugin-opener` | url | nothing |

### 7.5 Entity table — operations the interface has and v4 has no command for

These are added to `src-tauri/src/ipc/` in this repository (never by editing `VENDORED/`). Names are fixed here so the adapter and the Rust side are written to the same words.

| Connection | Operation | Command to add | Arguments | Returns | Built on |
| --- | --- | --- | --- | --- | --- |
| S1 kv | read / write the workspace and preferences | `settings_get`, `settings_set` | `key`; `key, valueJson` | `string or null`; nothing | v4 `settings.rs` (`settings` table) |
| S2 books | remove a book, keep its notes | `pack_remove` | `packId` | freed bytes | `zim-cluster-cache`, `storage-sqlite` |
| S5 import | add a `.zim` already on the device | `pack_import_local` | `sourcePath, destinationStorageRootId` | `DownloadJob` | `transfer-file`, `install_start` path with `local_copy` |
| S2 books | bookmarks and history | `bookmark_list`, `bookmark_set`, `history_list` | `packId?, articleKey, on` | rows | `storage-sqlite` |
| S6 export | write notes out | `sidecar_export` | `layerId, destinationPath` | bytes written | `sidecar` crate |
| S7 billing | buy through Google Play | `billing_purchase`, `billing_offerings` | `packageIdentifier` | `PurchaseOutcome`, `BillingPackage[]` | RevenueCat Android SDK in a Kotlin plugin beside `SharedStoragePlugin.kt` |
| S8 speech | read aloud | none: WebView speech in both adapters | | | `kokoroClient.ts` as today |
| S10 connectivity | signal state | none: WebView `navigator.onLine` | | | |
| S11 synthesis | cited answers | Lite beta disconnected. Hosted Lite integration first after upload (§4, CHK-08H) | | | |

Themes, layout, navigation and every screen are interface-only and do not change.

### 7.6 How the result is verified

By running it, not by unit tests: `build_all.sh` produces the Linux build and the Android APK; on each, start in airplane mode, open a book, read an article, attach a note, close, reopen, return to the passage (section 5.3). Committed, built, installed and observed-working are reported as four separate states.

### 7.7 Decisions this amendment asks the operator to confirm

1. `VENDORED/rebots-online/EnZIME-v4/` as the vendored home, whole, as ordinary blobs with no LFS.
2. The shell that gets built lives at repo-root `src-tauri/`, and new commands are added there.
3. The command names in 7.5.
4. Billing on Android goes through RevenueCat (section 3) in place of v4's checkout and portal commands, which stay for desktop.

### 7.8 Entity table — all 41 commands the shell registers, one row each

Read from `src-tauri/src/lib.rs` (`generate_handler!`, in registration order) and each command's signature in the module named. Argument names are as the front end sends them (Tauri converts Rust `snake_case` to `camelCase`); `?` marks an optional argument. Every command also returns `Err(string)` on failure. `CommandResult<T>` and `BillingResult<T>` are envelopes `{ ok, value, error { code, message } }`. Paths are under `src-tauri/src/`. The "Used by" column is the screen in this interface that calls it through `src/platform/tauri/`; `CHECKLIST.md` rows A1-05 to A1-07 say which calls are wired and which remain.

| # | Command | Module | Arguments | Returns | Used by |
|---|---|---|---|---|---|
| 1 | `app_bootstrap` | `ipc/home.rs` | none | `AppBootstrap` | App start (every screen) |
| 2 | `home_snapshot` | `ipc/home.rs` | none | `HomeSnapshot` | Home |
| 3 | `readiness_get` | `ipc/home.rs` | none | `SystemReadiness` | Home |
| 4 | `reader_open` | `ipc/reader.rs` | packId: string; path?: string | `ReaderOpenResponse` | Reader |
| 5 | `reader_article` | `ipc/reader.rs` | packId: string; articleKey: string | `ArticleResponse` | Reader |
| 6 | `reader_search_titles` | `ipc/reader.rs` | packId: string; query: string; offset?: u32; limit?: u32 | `ReaderTitleSearchPage` | Reader, Search |
| 7 | `storage_roots_list` | `ipc/library.rs` | none | `StorageDestinationDto[]` | DynDon, Preferences (Space for books) |
| 8 | `shared_storage_request_access` | `ipc/library.rs` | none | `nothing` | DynDon (Android shared storage) |
| 9 | `pack_list` | `ipc/library.rs` | offset?: u32; limit?: u32 | `PageResultDto<LibraryPackManifest>` | Library, Home |
| 10 | `catalog_search` | `ipc/library.rs` | query: string; languageBcp47?: string; category?: string; offset?: u32; limit?: u32 | `CatalogPage` | Library (Get offline books) |
| 11 | `install_plan` | `ipc/library.rs` | catalogEntryId: string; destinationStorageRootId: string; selectionProfileId?: string; budgetBytes?: u64; cutStrategy?: CutStrategy; preferredDomain?: string | `InstallPlanDto` | DynDon |
| 12 | `install_start` | `ipc/library.rs` | installPlanId: string | `DownloadJobDto` | DynDon, Library |
| 13 | `install_cancel` | `ipc/library.rs` | installPlanId: string | `nothing` | DynDon, Library |
| 14 | `job_list` | `ipc/library.rs` | offset?: u32; limit?: u32 | `PageResultDto<DownloadJobDto>` | Library, DynDon (progress) |
| 15 | `annotation_list` | `ipc/annotations.rs` | packIds?: string[]; notebookIds?: string[]; tagIds?: string[]; sidecarLayerIds?: string[]; resolutionStates?: string[]; text?: string; offset: i64; limit: i64 | `CommandResult<AnnotationPage>` | Notes, Reader |
| 16 | `annotation_assets_list` | `reader_resources.rs` | annotationId: string | `ReaderAnnotationAsset[]` | Notes, Reader |
| 17 | `annotation_create` | `ipc/annotations.rs` | draft: AnnotationDraft | `CommandResult<AnnotationRecord>` | Reader, Notes |
| 18 | `annotation_update` | `ipc/annotations.rs` | annotationId: string; expectedRevision: u32; draft: AnnotationDraft | `CommandResult<AnnotationRecord>` | Notes |
| 19 | `annotation_delete` | `ipc/annotations.rs` | annotationId: string; expectedRevision: u32 | `CommandResult<nothing>` | Notes |
| 20 | `annotation_restore` | `ipc/annotations.rs` | annotationId: string | `CommandResult<AnnotationRecord>` | Notes |
| 21 | `annotation_asset_begin` | `ipc/annotations.rs` | annotationId: string; assetKind: string; mimeType: string; expectedBytes: u64; durationMs?: u64 | `CommandResult<UploadBegin>` | Notes (photo, voice) |
| 22 | `annotation_asset_chunk` | `ipc/annotations.rs` | uploadToken: string; sequenceNo: u64; bytesBase64: string | `CommandResult<nothing>` | Notes (photo, voice) |
| 23 | `annotation_asset_commit` | `ipc/annotations.rs` | uploadToken: string; expectedSha256: string | `CommandResult<AnnotationRecord>` | Notes (photo, voice) |
| 24 | `notebook_tree` | `ipc/annotations.rs` | none | `CommandResult<NotebookNode[]>` | Notes |
| 25 | `notebook_create` | `ipc/annotations.rs` | parentNotebookId?: string; name: string; description: string | `CommandResult<NotebookNode>` | Notes |
| 26 | `notebook_update` | `ipc/annotations.rs` | notebookId: string; name: string; description: string; parentNotebookId?: string | `CommandResult<NotebookNode>` | Notes |
| 27 | `tag_list` | `ipc/annotations.rs` | none | `CommandResult<TagSummary[]>` | Notes |
| 28 | `tag_create` | `ipc/annotations.rs` | name: string; colorToken: string | `CommandResult<TagSummary>` | Notes |
| 29 | `sidecar_layers` | `ipc/annotations.rs` | none | `CommandResult<SidecarLayerView[]>` | Notes (shared layers) |
| 30 | `sidecar_import_plan` | `ipc/annotations.rs` | bytesBase64: string | `CommandResult<ImportPlan>` | Notes (bring notes in) |
| 31 | `sidecar_import_commit` | `ipc/annotations.rs` | bytesBase64: string; acceptUnsigned: bool; layerName: string | `CommandResult<ImportCommitReport>` | Notes (bring notes in) |
| 32 | `billing_status` | `billing.rs` | none | `BillingResult<BillingStatusDto>` | Pro Lite dialog, Preferences |
| 33 | `billing_plans` | `billing.rs` | none | `BillingResult<PublicPlanDto[]>` | Pro Lite dialog (desktop) |
| 34 | `billing_checkout` | `billing.rs` | planId: string | `BillingResult<CheckoutDto>` | Pro Lite dialog (desktop) |
| 35 | `billing_portal` | `billing.rs` | none | `BillingResult<string>` | Preferences (desktop) |
| 36 | `entitlement_decisions` | `billing.rs` | none | `BillingResult<CapabilityDecisionDto[]>` | Every gated control |
| 37 | `entitlement_refresh` | `billing.rs` | none | `BillingResult<BillingStatusDto>` | Pro Lite dialog, App start |
| 38 | `entitlement_restore` | `billing.rs` | licenseId: string | `BillingResult<BillingStatusDto>` | Pro Lite dialog (restore) |
| 39 | `analytics_state` | `analytics.rs` | none | `AnalyticsStateDto` | Preferences |
| 40 | `analytics_set_consent` | `analytics.rs` | granted: bool | `AnalyticsStateDto` | Preferences |
| 41 | `analytics_track` | `analytics.rs` | event: TrackRequest | `nothing` | App-wide, only after consent |

### 7.9 Entity table — commands added in this repository (registered after the 41)

Added under `src-tauri/src/ipc/` (never in `VENDORED/`) and registered at the end of `generate_handler!` in `src-tauri/src/lib.rs`. With these the shell registers 47 commands (55 with §7.10). State on 2026-12-10: all six compile (`cargo check --locked -p reader`, exit 0); none has been invoked from a built app yet.

| # | Command | Module | Arguments | Returns | Used by |
|---|---|---|---|---|---|
| 42 | `settings_get` | `ipc/workspace.rs` | key: string (1 to 96 of `A-Z a-z 0-9 . _ -`) | JSON text, or `null` when never written | App start (the whole workspace under `workspace_meta_v5`), storage place choice |
| 43 | `settings_set` | `ipc/workspace.rs` | key: string, valueJson: string (valid JSON) | nothing | Every change, at most once per 120 ms |
| 44 | `shell_open_external` | `ipc/workspace.rs` | url: string (`https` only, at most 2048 characters) | nothing | Pro Lite dialog (checkout, manage plan), licence links |
| 45 | `shell_free_bytes` | `ipc/workspace.rs` | none | bytes free on the app-data volume, or `null` | Home, DynDon, catalogue (when no shared storage root is readable yet) |
| 46 | `pack_remove` | `ipc/workspace.rs`, `ipc/dyndon/remove.rs` | packId: string | bytes freed | Library (remove a book) |
| 47 | `export_save_text` | `ipc/workspace.rs` | filename: string (1 to 120 of `A-Z a-z 0-9 . _ -`, not starting with `.`), content: string | full path written | Notes (back up), Themes (save theme file) |

Behaviour fixed here:

- **`settings_*`** store under the key prefix `ui.` in the §6.2 `settings` table, so the interface cannot read or overwrite shell-owned settings. A stored `null` is kept as `{}` (the table has no null type).
- **`pack_remove`** deletes the book's stored files and its `pack_locations` rows and clears `packs.active_pack_version_id`. The `packs` row stays, because bookmarks, reading positions and annotations reference it with `ON DELETE CASCADE` and must outlive the file. `pack_list` skips a pack with no active version. Installing the same book again reactivates the row.
- **`export_save_text`** writes to the device's Downloads folder, then Documents, then `<app data>/exports`, taking the first that accepts the file, and returns where it went so the screen can say so.
- **New connection S13 `library`** (`src/platform/ports.ts`, `LibraryPort`): books the shell keeps and reads natively. `list` → `pack_list`, `open` → `reader_open`, `article` → `reader_article`, `searchTitles` → `reader_search_titles`, `remove` → `pack_remove`. In the browser adapter `keepsBooks` is false and nothing is called. A shell-kept book is listed in the Library with `keptBy: 'shell'`; its articles are fetched one at a time as they are opened, and the links of an opened article are listed as not-yet-opened entries.
- **Storage access is asked for only on an action**: opening the storage screen or starting a download may open Android's file-access screen; reading free space for Home or DynDon never does.

**Superseded 2026-12-22, recorded 2026-12-24:** the two remaining §7.5 rows, `pack_import_local` and `sidecar_export`, are not written and are no longer needed. A picked ZIM of any size is streamed by the interface to the shell in 8 MiB pieces (`zim_stream_begin`, `zim_stream_chunk`, `zim_stream_commit` in `src-tauri/src/shared_files.rs`, called from `saveFile` in `src/platform/tauri/index.ts`) and kept in the shared `mba.robin` folder, so the 128 MiB limit of the web view's own storage no longer applies. Notes are written out through `export_save_text` (connection S6).

**Decided 2026-12-10, replaces the `bookmark_*` and `history_list` rows of §7.5:** bookmarks and reading history stay in the interface's workspace record, which the shell stores whole through `settings_set`. They survive restarts without three more commands, and the shell still writes its own `reader_history` row on every `reader_article`.

### 7.10 Entity table — Google Play purchases through RevenueCat (Android)

`src-tauri/src/store.rs` (Rust, plugin name `store`) passes each command to the Kotlin class `mba.robin.enzime.RevenueCatPlugin` in `src-tauri/gen/android/app/src/main/java/mba/robin/enzime/RevenueCatPlugin.kt`, which holds the RevenueCat SDK (`com.revenuecat.purchases:purchases` and `purchases-ui`, both 10.30.7, declared in `src-tauri/gen/android/app/build.gradle.kts`). 10.30.7 is the newest release built with Kotlin 2.0, which this project's Kotlin 1.9.25 compiler reads; 11.x is built with Kotlin 2.2. It carries Play Billing 8.3.0. `MainActivity.onCreate` calls `RevenueCatPlugin.attach(this)` because the paywall launcher must be registered before the activity starts. With these the shell registers 55 commands.

The public Play key is build configuration: `VITE_REVENUECAT_ANDROID_PUBLIC_KEY`, read from the process environment at run time, else the value present when the shell was compiled (`build_all.sh` reports it set or unset). No key, or not Android: `store_status` answers `available: false`, every other command answers `store_unavailable` or `store_not_configured`, and the interface shows no prices.

| # | Command | Arguments | Returns | Used by |
|---|---|---|---|---|
| 48 | `store_status` | none | `{ available: boolean, liveKey?: boolean }` (`liveKey` true for a `goog_` key) | App start (is buying on) |
| 49 | `store_configure` | appUserId?: string | `{ appUserId }` as the store knows the person | Before offerings and before the paywall |
| 50 | `store_customer` | none | `{ appUserId, entitlements: [{ identifier, productIdentifier, willRenew, isSandbox, store, expiresAtMs? }], managementUrl? }`, active entitlements only | Refresh access |
| 51 | `store_offerings` | offeringId?: string (`default`) | `{ offeringId, packages: [{ identifier, productId, title, description, formattedPrice, priceMicros, currencyCode, periodIso? }] }` | Pro Lite dialog (plan list, prices exactly as Play formats them) |
| 52 | `store_purchase` | offeringId?: string, packageId: string (`$rc_annual`, `$rc_monthly`, `$rc_lifetime`) | same shape as `store_customer` | Pro Lite dialog (buy) |
| 53 | `store_restore` | none | same shape as `store_customer` | Restore purchases |
| 54 | `store_identify` | appUserId: string | same shape as `store_customer` | Sign-in with an existing id |
| 55 | `store_present_paywall` | offeringId?: string (`default`) | `{ result: "purchased" \| "restored" \| "cancelled", customer? }` when the paywall closes | The paywall designed in the RevenueCat dashboard, full screen |

Every failure is one line that starts with a code: `store_not_configured`, `store_busy`, `store_cancelled`, `store_offline`, `store_unavailable`, `store_failed`. The interface (`src/platform/tauri/index.ts`) turns each into a sentence and reads access by entitlement id (`pro_lite`, `pro_plus_local_ai`), never by product id. When `store_status.available` is true the Tauri adapter uses these commands; otherwise it uses v4's licence-server commands (`billing_status`, `billing_plans`, `billing_checkout`, `entitlement_*`) as before.

State on 2026-12-10: the Rust side compiles (`cargo check --locked -p reader`, exit 0), the interface type-checks, and `scripts/check-ipc-commands.py` finds every command the interface calls among the 55 registered. The Kotlin file has not been compiled: this session has no Android SDK. Each SDK class, method and field it uses was read in the SDK's source at tag 10.30.7. Nothing has run on a phone.

### 7.11 The build (`build_all.sh`)

`build_all.sh`, `build_all_windows.ps1` and `scripts/{build_set.py, build-lane.sh, update-version.sh, verify-build-set.py, collect-android-symbols.py, check-ipc-commands.py}` are copies of the vendored v4 build set with `apps/reader` paths changed to the repo root; `version.txt` and `version.json` continue v4's line (1.29.x) so the Play version code keeps rising for the same application id. Differences from v4, each for a stated reason:

- The web build goes to `dist-web/` (was `apps/reader/dist`), because `dist/` at the root holds release artifacts and is tracked, as in v4.
- The published source archive leaves out `VENDORED/rebots-online/EnZIME-v4/dist/` (910 MB of v4's own outputs; not a build input). With it the archive was 803 MB.
- `scripts/check-ipc-commands.py` reads this code's call style (single quotes, `billingCall`, `storeCustomer`).
- Packages install with `pnpm` from `pnpm-lock.yaml`, as on the v4 build host; `bun.lock` stays.
- Build logs go to `~/Admin-Manual/LOGS/EnZIME-v5/build-sets/`.

Observed 2026-12-10 in the cloud session (`python3 scripts/build_set.py`): the preparation phase completes (source snapshot of the commit, version stamp, frozen install, command-name check, type check, web build, `cargo fetch`) and the source and web archives are produced. The Linux, Windows and SBOM lanes stop at `cargo tauri` and `cargo cyclonedx`, which this session does not have, and the Android lane stops at the signing keystore. The stamp and the partial artifact set from that run were not kept.

### 7.12 Lite production bootstrap — 2026-12-20

Owner: release engineering | KStore: ENZIME-LITE-PLAY | baseline: 39ed2c9f | status: implementation authorized | supersedes §7.10 missing-key fallback on Android

Ship the existing Lite reader, annotations and DynDon. Keep inference, synthesis, atrophy and PAL outside this release. Android uses Google Play via RevenueCat EnZIME (proj4170079b / app31c8ead410), default offering, pro_lite. Use its production public SDK key by default. Private Play service credentials stay in RevenueCat. Store setup and store availability errors belong in the running purchase/restore flow. Never grant on failure or claim an uncertain payment failed. Desktop and web retain their existing billing paths.

A self-hosted Linux runner on trusted master pushes or manual dispatch prepares the root web frontend and signs a universal release APK using the existing production identity. Publish the verified APK directly for device and credential setup before the AAB. This checkpoint does not certify a Play sale, increment the full-build counter or replace §7.11. Record version, revision, checksum and verification. No debug fallback.

#### 7.12.1 Direct execution · 2026-12-20 · ENZIME-LITE-PLAY / LP2

The same APK checkpoint runs directly on the release host when a repository runner is absent. The script reads HEAD into a new root-local build directory, leaves the checkout unchanged, stamps the snapshot once and writes verified outputs under dist/<version>/. The signer stays on the host. An existing output is never overwritten. No remote runner registration is required. Standard CI and the direct host both use scripts/build-lane.sh for signing.

#### 7.12.2 Price configuration · 2026-12-20 · ENZIME-LITE-PLAY / LP4

Private deployment .env sets Canadian target amounts in decimal CAD for monthly, annual and lifetime. Empty fields in .env.example document the interface. Do not request pricing in conversation or include amounts in source, client bundles or build logs. A local operator can export the configured target prices by store identifier for provisioning. Omitted values make no change. This is independent of APK compilation. Actual checkout and UI always use localized store offers. Never charge an amount based on client configuration.


## GH-NATIVE-20261220 · EnZIME Lite hosted builds

Owner: release engineering | Date: 2026-12-20 Toronto | Branch: master | Status: authorized build attempt | Scope: CI only

Use a dedicated, manually dispatchable GitHub-hosted workflow to build release-mode candidates on Windows, Linux and macOS, with Android on Linux. A narrow workflow-file push trigger starts the initial attempt. Run each target independently and retain downloadable artifacts briefly. No deployment, production promotion, billing changes or debug signing. The existing self-hosted workflow remains available. Unsigned output is for verification only. Use the repository version manifest and locked dependencies. Keep private prices and credentials outside artifacts.


## Release automation · RA-20261220 · EnZIME Lite

Owner: release engineering | Toronto 2026-12-20 | master | Source: Admin-Manual CC2, CC4, CC11, CC12, CC14, TC10 | Execution: sequential, scoped pushes | KStore key: enzime/release/20261220

The public entry is `bash build_all.sh`. The same release controller drives local builds and manual hosted jobs. Allocate one fresh minor and Play code through the product stamper before building. Push the scoped metadata first. Each independent platform consumes that exact revision. A fresh dispatch, including a retry, allocates another stamp. A failed push cannot authorize builds. No automatic push-triggered releases. Preserve previous artifacts.

Android uses the shared Admin-Manual PlayStore key locally, or the same key supplied by protected runner configuration. Require release mode and signed APK/AAB, include native symbols and never hand back unsigned intermediates. Keep credentials outside source, manifests, and artifacts. Use the EnZIME storage namespace and billing environment. Never supply prices or secrets in workflow text.

Use root dist/v<display-version>/ and per-file links, plus immutable per-platform hash inventories. Native packaging tools may require their internal output paths. Document those limitations. Continue independent work on failures, bound transient retries, and preserve failure evidence. Separate build status from acceptance. Require evidence of installation, functionality, purchase and deployment before completion. Do not auto-publish.


## RA-20261220B · Authorized EnZIME Lite release matrix

Owner: release engineering | Date: 2026-12-20 Toronto | Branch: master | Baseline: 7f671acc | KStore: enzime/release/20261220B | Status: operator authorized | Supersedes platform inventory in RA-20261220 and GH-NATIVE-20261220

The release matrix is exactly web, Linux x64, Windows x64, and Android ARM64. All four jobs share the version and revision reserved by the existing manual hosted-controller job. Deliver web as a ZIP of the production frontend (including generated PWA resources when enabled), Linux as AppImage, DEB and RPM, Windows as standalone EXE and NSIS setup EXE only, Android as production-signed APK, AAB and native debug symbols ZIP. Windows standalone and NSIS packages are not Store-signed; MSI is an explicitly opt-in future native-Windows lane (GitHub Windows runner is acceptable) only when the operator has supplied the required certificate and developer-account configuration, with signing and manifest verification. Do not produce MSI in today's run; preserve the previous MSI capability as a separate conditional branch, off by default. No MSIX or macOS job is part of this release matrix. Preserve historical artifacts and prior build records. Acceptance checks require exactly these four platform inventories (1/3/2/3 artifacts respectively). No publication or deployment is implied by a successful build.

Android's only production signing identity is the central Admin-Manual CREDENTIALS/PlayStore/production.keystore and associated signing.env. For this explicitly authorized hosted release, provision the existing keystore as an encrypted repository Actions secret and its associated passwords and alias as separate encrypted secrets using the authenticated GitHub API/CLI directly from Admin-Manual. Pass them only to the existing Android signing step on the trusted master workflow; never print, commit, attach, or include them in outputs. The existing signing controller must verify the production signatures, application identity, 16 KiB alignment, symbols, and per-artifact hashes before handing back APK/AAB. No unsigned or debug output may be handed back as a production APK. DynDon budget-constrained dynamic acquisition remains P0 functional acceptance, independent of successful compilation.

---

## CHATBOT-20261222 · Chatbot edition (default edition)

Date 2026-12-22 | Branch master | Checklist rows CB-01 to CB-14 | Lite keeps building without any of it.

**Supersedes** the hosted Gemini proxy of §4 and CHK-08, its cost-plus metering, and the provider cap in §5.1.
Owner's decision, 2026-12-15: hosted AI has no trial; each customer gets their own Venice or OpenRouter key, issued
straight to the app with a spend limit of 40% of what they paid (set in `.env`); keys expire often and are reissued with
the remaining credit as the limit; RevenueCat manages customers; requests are never proxied. On-device AI is a one-time
purchase of the version current at purchase; newer versions come with a separate updates subscription.

### What existed (map)

| Part | Web | Android, Windows, Linux |
| :--- | :--- | :--- |
| Hosted answer | `server.ts` `POST /api/synthesis`: Gemini proxy, credit claimed by the client | none: `src/platform/tauri/index.ts` had no `synthesis` |
| On-device answer | preference only, no engine | `crates/inference-wllama` linked, never called |
| Retrieval | keyword score over articles already loaded in memory | the same, so an installed ZIM was mostly unseen |
| Conversation, editable draft, saving with evidence | none | none |

### End state

```text
 Reader panel, Research screen
        |  useChat()
        v
 src/chat/engine.ts ---- retrieval.ts: platform.library.searchText/searchTitles/article, loaded articles, notes
        |
        +-- hosted.ts ---- POST {VITE_APP_API_URL}/api/ai/key ---- src/server/aiKeys.ts
        |      |                                                    |-- RevenueCat API v2: what this customer paid
        |      |                                                    |-- SQLite ledger: credit, spend, live key id
        |      |                                                    '-- OpenRouter or Venice key API: limit, expiry
        |      '---- streams from the provider directly with the customer's own key
        +-- onDevice.ts -- wllama3 (llama.cpp) reading a GGUF from shared mba.robin storage
        '-- passages ----- the best matching passages themselves; needs no purchase, model or signal
        v
 editable draft --accept--> AnchoredNote.synthesis (question, accepted wording, evidence snapshot)
```

| Entity | Contract |
| :--- | :--- |
| `src/chat/types.ts` | `ChatSource`, `ChatMessage`, `SavedSynthesis`, `EngineId` |
| `src/chat/retrieval.ts` | `gatherSources(question, scope, library, articles, notes)` returns numbered sources from whole installed ZIMs and notes |
| `src/chat/prompt.ts` | `buildMessages`, `checkAnswer`: drops citation numbers that point at nothing, marks disagreement, and turns "not in the sources" into a plain abstention |
| `src/chat/hosted.ts` | `streamHosted`: one key held in the app's settings; on 401 or 402 asks once for a fresh key |
| `src/chat/onDevice.ts` | `ensureModel`, `streamOnDevice`; loaded only when used, so lite carries none of it |
| `src/chat/access.ts` | what the customer owns: hosted credit left, on-device purchase date, updates subscription |
| `src/chat/evidence.ts` | `changedEvidence(saved, notes)`: which premises differ from what the person accepted |
| `src/chat/store.ts` | the conversation, kept across screens and restarts |
| `src/server/aiKeys.ts` | `POST /api/ai/access`, `POST /api/ai/key` |
| `src/server/aiLedger.ts` | `node:sqlite` file in `APP_SERVER_DATA_DIR`; purchases by RevenueCat purchase id, spend by key |
| `src/server/aiProviders.ts` | create, read and delete a customer key at OpenRouter or Venice |
| `src/server/env.ts` | process environment, `.env`, edition file, `.env.example`, then the Admin-Manual pointer |

**Issuing a key.** Read the customer's purchases of the credits offering from RevenueCat. Credit is gross USD paid times
`APP_HOSTED_AI_SPEND_SHARE`, for owned purchases only. Settle the previous key: read its usage, add it to spend, delete
it. Remaining credit is credit less spend. Above zero, create a key with that limit and an expiry of
`APP_HOSTED_AI_KEY_TTL_HOURS`. The server keeps the key's id, never the key. If the previous key cannot be read or
deleted, no new key is issued, so two keys can never spend the same credit. Requests for one customer run one at a time.

**On-device version.** `VITE_LOCAL_AI_MODELS` lists `release date|name|repository|file`, newest first. A purchase uses the
newest version released on or before the purchase date; with the updates entitlement, the newest of all. The purchase is
kept on the device and is never re-checked to keep working offline.

**Where a question goes.** The person picks the engine. A question set to on-device is never sent out. When the picked
engine cannot run, the matching passages are shown with one line saying why.

**Editions.** `APP_EDITION` picks a tracked file `.env.<edition>` layered between `.env` and `.env.example`; every
configuration reader applies the same order. `.env.example` alone is lite, unchanged.

---

## ROUTE-20261224 · Architecture map and route to release

Date 2026-12-24 | Branch master | Checklist section ROUTE-20261224 | No change to the app's design.

The whole app is drawn as one map, kept beside this document: https://claude.ai/artifact/NRDnAR6fkAvLm3ZJ72LRuu.
It shows 40 parts in 8 areas (screens, app core, browser and PWA, native shell, assistant, services, release, distribution),
the connections between them from §2 and CHATBOT-20261222, and for each part whether it was seen working, is written but
not yet seen on a device, has open work, or waits until after launch. A part is marked seen working only where
`CHECKLIST.md` records the observation.

The same page holds the route to release as a checklist, phases A to H: map and plan; lite release candidate, web
first; seen working on real devices; store and site inputs; purchases and the Play test; launch lite; chatbot edition;
after launch. Each step points at the checklist item that holds its acceptance test. The owner ticks steps and leaves
notes on the page; those are read back before each working session and the outcome is recorded in `CHECKLIST.md`,
which stays the record. The map is redrawn when a part or a connection in this document changes.

## OPEN-20261226 · What a reader sees when a ZIM opens

Date 2026-12-26 | Checklist section OPEN-20261226 | Decided by the owner: "do like wikipedia: show any index.html or
newer option, and a search bar/advanced search expandable box."

### What existed (map)

- A ZIM opened on whichever article was first in memory. The two bundled prepper ZIMs named no main page of their own
  (the writer `buildZimBinary` pointed the header at the first entry alphabetically), so a reader landed mid-book with
  no contents page.
- `ZimArticle` held text blocks only. Links inside a page were dropped on import, so a main page could not lead anywhere.
- The Reader's article drop-down listed every article in memory, across all ZIMs.
- Native `<select>` controls took the system's light widget in WebKitGTK, unreadable in the dark themes.

### End state

```
open a ZIM ──► header.mainPage, else W/mainPage (one redirect followed)
                 ├─ found ─► that page, with ZimSearchBar above its title and its links as buttons
                 └─ none  ─► start page drawn by the Reader: title, search, "Carry on reading",
                             article list by subject when the ZIM holds 150 articles or fewer
any article ──► "Start page" button ─► back to the above
```

| Part | File | Change |
| --- | --- | --- |
| Types | `src/types/enzime.ts` | `ArticleLink`, `ZimArticle.links?`, `ZimArchive.mainArticleId?` |
| ZIM writer | `src/lib/zimBinary.ts` | `ZimBuildSpec.mainPageSlug`; no main page is written as `0xffffffff`; `buildStartPageArticle`, `START_PAGE_SLUG` |
| ZIM import | `src/lib/storageDb.ts` | `extractArticleLinks` (headings group the links, 400 at most); main page resolved and recorded on the archive |
| Bundled ZIMs | `src/lib/storageDb.ts`, `src/data/fieldManualZim.ts` | each carries a "Where do I begin?" main page built from its own articles, subjects ordered by urgency |
| Core | `src/context/EnzimeContext.tsx` | `navigate(…, { start, search })`, `readerStartZimId`, `searchPreset`; bundled ZIMs saved before this change are rebuilt in place on load, keeping notes and reading progress; shell-kept books record their main page and its links |
| Search bar | `src/components/ZimSearchBar.tsx` | one input plus an "Advanced search" disclosure: where to search, titles only, include notes |
| Reader | `src/views/ReaderView.tsx` | start page, "Start page" button, link buttons under their headings, drop-down limited to this ZIM and replaced by "Find an article" above 150, note tools hidden on a main page |
| Search | `src/views/WorkspaceViews.tsx` | takes the preset; the same three options |
| Library | `src/views/LibraryView.tsx` | "Open in Reader" opens the start of the ZIM |
| Styling | `src/index.css` | `color-scheme` follows the theme; `select` is drawn by the app from theme colours with its own chevron |

Only filters the existing search already supports are offered. There is no screen special to the prepper edition: its
contents page lives inside the ZIM as the ZIM's main page, so any other reader shows it too.

### Found while running the web build in a browser (same change set)

- A new typed note was saved with filler text as its content. It now starts empty with a prompt.
- `GET /api/catalog/*` returned an empty list when the Kiwix catalogue could not be reached. It now answers 502 with the
  reason, and the browser port reports a non-JSON answer in plain words.
- `npm start` (`node server.ts`) failed on type names imported as values. They are now `import type`.
- The web build needs `server.ts`; a static file host alone cannot serve Get ZIMs.

### ZIMs written by EnZIME, as other readers see them (same change set)

`buildZimBinary` declared minor version 0, under which libzim looks for articles in namespace `A`; ours are in `C`, so
Kiwix-family readers showed none. It now writes minor version 1, entries ordered byte by byte, a `M/Counter` entry, the
article list `X/listing/titleOrdered/v1` (4-byte entry numbers ordered by title), and a real MD5 in the trailing
checksum. ZIMs written before this still open in EnZIME: its reader does not depend on the minor version.

### Amendment 2026-12-27 · A page that cannot open

Decided by the owner: "it has to default instead of error." For a ZIM the shell keeps, the page loader in
`src/context/EnzimeContext.tsx` no longer reports a failed open. First page fails: the start page with search.
Named page fails: the single article of exactly that title if there is one, otherwise search on that title
inside that ZIM, with the Reader set back to the ZIM's first page. Because of this, the Tauri adapter gives
every main-page link its key again; only its list of articles on offer leaves out names that end like a file.
Checklist items OPEN-30 and OPEN-31. Native only, not yet observed.
