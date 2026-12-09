# EnZIME — RevenueCat Paywall Map, ZIM WYSIWYG Authoring, Universal Ingestion, Licensing, Creator Library & Off-Grid Mesh Specification

> **Copyright © 2026 Robin L. M. Cheung, MBA. All Rights Reserved.**  
> **Status:** Production Architecture & Fast-Track Release Specification (v1.0 → v1.2)  
> **Design Mandate:** 100% Offline-First, Zero Mandatory Login, Day-31 Offline Guarantee, Rapid-Response Readiness (including regional seismic/earthquake emergency deployment)

---

## 1. Offline-First Identity & RevenueCat Paywall Architecture

### 1.1 Why EnZIME Does NOT Require Firebase Login
EnZIME is designed for grid-down emergencies (earthquakes, cellular outages, wildfire evacuations, off-grid deployments). Requiring Firebase Auth or an online account wall to launch, read, take notes, or restore purchased archives breaks core mission reliability.

Instead, EnZIME uses an **Offline-First Anonymous-by-Default Identity + Optional Account Linking** model:

1. **Zero-Friction Launch:** On first boot, EnZIME generates a local anonymous `appUserId` (`enzime_local_<uuid>`) stored in IndexedDB. Free offline reading, local ZIM mounting, plain-text passage notes, bookmarks, search, Kokoro-82M neural TTS, and JSON backup exports work with zero network access and zero login.
2. **Optional Inline Account / Email Linking inside the Paywall & Settings:** Inside `UpgradeModal.tsx` and `SettingsView`, users can optionally enter an email address or cross-device EnZIME Account ID before or after checkout. This calls `identifyRevenueCatUser()` (`Purchases.changeUser`) and persists the linked ID locally so Web PWA and Android Google Play purchases share one entitlement without an authentication gate.
3. **30-Day Cryptographic Offline Grace Lease:** Every online entitlement check issues an **Ed25519-signed offline lease** (`OfflineEntitlementLease`) stored in IndexedDB. Devices remain Pro-authorized for 30 days completely air-gapped.
4. **Day-31 Offline Guarantee:** Even if an entitlement expires on Day 31 offline, previously downloaded books, DynDon-resized ZIMs, plain-text notes, and JSON exports **never lock out**. Only new Pro writes (new DynDon repacks, new rich media notes beyond free taste-test limits, new Pro catalog downloads, and ZIM authoring/ingestion exports) pause until reconnect.

### 1.2 RevenueCat Offerings & Entitlements Matrix

| RevenueCat Offering ID | Entitlement ID | Packages / Products | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `default` | `pro_lite` | `$rc_annual` ($39.99/yr), `$rc_monthly` ($4.99/mo), `$rc_lifetime` ($149.99 Lifetime Field Pass) | Core Pro-Prepper Pro Lite subscription & one-time bunker pass |
| `ai_credits` | *(consumable)* | `enzime_ai_credits_5` ($5.00), `enzime_ai_credits_20` ($20.00) | Cost-plus prepaid hosted AI synthesis packs (1.35x pass-through) |
| `pro_author` *(Phase 2)* | `pro_author` | `$rc_annual` ($79.99/yr), `$rc_monthly` ($9.99/mo), Lifetime Studio Add-On ($199.99) | ZIM WYSIWYG Rich Content Editor + Universal Web/PDF/Doc-to-ZIM Ingestion Studio |
| `creator_packs` *(Phase 2)* | `creator_pack_<slug>` | One-time non-consumable packs ($2.99–$29.99) | User-generated de novo ZIM field guides distributed directly inside EnZIME Library |

---

## 2. Complete In-App Upsell & Cross-Sell Placement Map

Every paywall trigger passes a typed `PaywallPlacement` identifier (`src/lib/revenuecat.ts`) to `openUpgradeModal(reason, { placement, focusTab, preferredPackageId })` and reports `enzime_<placement>` to RevenueCat custom paywall telemetry (`trackCustomPaywallShown`).

| Placement ID (`PaywallPlacement`) | Surface / View | Trigger Moment | Target Tab / Offering | Upsell vs Cross-Sell |
| :--- | :--- | :--- | :--- | :--- |
| `topbar_upgrade` | `AppShell.tsx` Topbar | Clicking `Upgrade` (Free) or `Pro Lite` (Active) | `pro` / `cross_sell` | Upsell (Free) / Lifetime Cross-Sell (Pro) |
| `home_vault_upsell` | `HomeView.tsx` | Calm single-elevation vault bar under 4-tile grid | `pro` (`default`) | Free → Pro Lite Annual ($39.99/yr) |
| `catalog_pre_dyndon` | `PreDownloadDynDonModal.tsx` | Beneath Live HTTP Range Cluster Remap preview | `pro` (`default`) | Free → On-device DynDon topic sliders |
| `catalog_pro_pack` | `WorkspaceViews.tsx` (`CatalogsView`) | Prepper category banner or clicking a `pro_lite` EnZIME pack | `pro` (`default`) | Free → Curated Prepper/Seismic packs |
| `dyndon_planner` | `DynDonView.tsx` | Free banner or clicking `Build & save resized book` | `pro` (`default`) | Free → On-device DynDon binary repacking |
| `reader_rich_notes` | `ReaderView.tsx` | Clicking `X/3 rich notes · Upgrade` or exceeding free taste-test | `pro` (`default`) | Free → Unlimited voice, sketch, photo, video notes |
| `notes_backup_cross_sell` | `WorkspaceViews.tsx` (`NotesView`) | Top strip inside Notes & Highlights workspace | `pro` (`default`) | Free → Unlimited multimedia field notes |
| `excerpt_studio_upsell` | `WorkspaceViews.tsx` (`ExcerptBuilderView`) | Top banner or saving custom excerpt / stitched ZIM | `pro` (`default`) | Free → Standalone Excerpt & Stitch export |
| `library_stitch_upsell` | `LibraryView.tsx` | Secondary column card for multi-book stitching | `pro` (`default`) | Free → Multi-book vault stitching |
| `storage_sd_cross_sell` | `WorkspaceViews.tsx` (`StorageLocationsView`) | Tight phone / microSD storage DynDon prompt | `pro` (`default`) | Free → Storage-keyed DynDon shrinking |
| `zim_author_studio` | `HomeView`, `LibraryView`, `ReaderView`, `CatalogsView` | `Edit ZIM`, `Edit or Ingest Web/PDF to ZIM · Pro`, `Author & Publish · Pro` | `pro` (`default` → `pro_author`) | Paywall for WYSIWYG Editor + Web/PDF Ingestion + Creator Publishing |
| `lifetime_cross_sell` | `HomeView`, `LibraryView`, `DynDonView`, `PreDownloadDynDonModal` | Shown ONLY to monthly/annual Pro subscribers (hidden from Lifetime owners) | `cross_sell` (`$rc_lifetime`) | Monthly/Annual Pro → $149.99 One-Time Lifetime Field Pass |
| `ai_credits_cross_sell` | `UpgradeModal.tsx` Cross-Sell Tab | Switching to `Lifetime & Add-Ons` tab | `cross_sell` (`ai_credits`) | Prepaid hosted synthesis credits ($5 / $20) |
| `settings_account` | `WorkspaceViews.tsx` (`SettingsView`) | Plan management & RevenueCat account linking | `pro` (`default`) | Upgrade / Restore / Link cross-device Account ID |

---

## 3. Plan & Engineering Spec: ZIM Rich Content Editor (WYSIWYG)

**Paywall Gate:** `pro_author` entitlement (bundled teaser under `zim_author_studio` placement).

### 3.1 Functional Goals
- Visually edit existing articles inside any mounted ZIM archive OR create de novo offline manuals (e.g., neighborhood earthquake response plans, medical dosages, local water shutoff maps, ham radio repeater tables) with zero HTML knowledge.
- Preserve **semantic block anchors** (`data-semantic-anchor` + `anchorFingerprint`) across edits so existing user highlights, voice memos, and sketches never detach.
- Enforce **automatic ZIM license provenance remarking** on every save/export (see Section 5).

### 3.2 Editor Engine & Document Schema
- **Core Editor:** TipTap v2 / ProseMirror running 100% client-side offline.
- **Custom Semantic Nodes:**
  - `enzimeParagraph` (`attrs: { semanticAnchor, anchorFingerprint }`)
  - `enzimeHeading` (`level: 2 | 3`, stable slug anchor)
  - `enzimeCautionCallout` (`data-block-type="caution"`, `data-label` — preserved at 100% retention by DynDon even at 20% depth!)
  - `enzimeChecklist` (interactive offline field checklists: shutoff valves, go-bag inventory, triage steps)
  - `enzimeOfflineMedia` (inline WebP/AVIF diagram or SVG stored in ZIM `I/` or `C/` namespace with auto-downscaling budget slider)
  - `enzimeTable` (dosage charts, frequency plans, conversion tables)
- **Non-Destructive Working Draft Layer (IndexedDB `zim_edit_drafts`):**
  - Edits to multi-GB ZIMs (e.g. Wikipedia) NEVER rewrite 50 GiB on every keystroke.
  - Changes save instantaneously to a local delta overlay (`{ zimId, articleSlug, editedHtml, mediaBlobs[], updatedAt, authorNote }`).
  - Users can preview immediately in the Reader, undo/diff revisions, and click **Commit & Export ZIM Binary** when ready:
    - For archives `<= 256 MiB`: full on-device ZIM v6 binary rebuild via Web Worker (`buildZimBinary` in `src/lib/zimBinary.ts`).
    - For archives `> 256 MiB`: either export a **Companion Patch/Excerpt ZIM** containing modified/inserted articles + attribution chain, OR run a native `AnZimmermanLib` streaming cluster-append rebuild on Android/Desktop.

### 3.3 Implementation Phases
1. **Phase 1 (Fast-Track MVP — 1 week):** TipTap editor modal launched from Reader (`Edit ZIM`) + New De Novo Article composer; writes clean ZIM v6 HTML + embedded base64-to-`C/` WebP images + `M/License` / `M/Attribution` / `M/DerivedFrom`.
2. **Phase 2 (Delta Overlay + Diff Viewer — 1 week):** Side-by-side diff against original ZIM article, semantic anchor preservation verification, local revision history.
3. **Phase 3 (Native `AnZimmermanLib` Streaming Cluster Append):** Zero-RAM-spike binary patching for multi-GB ZIM archives on Android/Desktop.

---

## 4. Plan & Engineering Spec: Universal Content-to-ZIM Ingestion & Insertion

**Paywall Gate:** `pro_author` entitlement (`zim_author_studio` placement).

### 4.1 Supported Input Sources & Extraction Pipelines

| Source Type | Extraction & Normalization Pipeline | Offline Media & Asset Handling |
| :--- | :--- | :--- |
| **Websites / URLs** (e.g., Ready.gov, USGS ShakeAlert guides, county CERT pages) | Server-assisted or local fetch → `@mozilla/readability` + DOMPurify sanitization; optional bounded-depth crawler (`depth: 0..2`, `maxPages: 1..150`, same-origin lock, `robots.txt` respected) | Fetches `<img>` / SVG diagrams, rewrites to local ZIM relative paths (`../I/<hash>.webp`), strips trackers/scripts, rewrites internal links to ZIM article slugs |
| **PDF Documents** (manuals, FEMA guides, FAA handbooks, datasheets) | `pdfjs-dist` Web Worker extracts structured text runs, heading hierarchy (by font-size clustering), page tables, and embedded raster figures/diagrams | Renders diagram regions or extracts embedded images into `I/` namespace; preserves source page numbers as semantic anchors (`page-12`) |
| **DOCX / ODT / RTF** | `mammoth.js` client-side semantic HTML conversion preserving headings, lists, tables, and embedded images | Converts embedded images to compressed WebP inside `I/` namespace |
| **Markdown / HTML Folders / EPUB** | `marked` / JSZip EPUB spine parser → maps chapters directly to ZIM articles + `domain` / `topic` taxonomy | Rewrites relative asset links and preserves chapter TOC order |

### 4.2 Two Output Modes: Create New ZIM vs Insert/Merge into Existing ZIM

1. **Mode A — Transform to New Standalone ZIM (`Create New ZIM`):**
   - Prompts user for Title, Domain/Topic tags, Media compression policy (`Text-Only`, `Diagrams + Compressed Photos`, `Full`), and **Source License / De Novo License Declaration** (mandatory before write).
   - Emits a verified ZIM v6 binary directly into IndexedDB Offline Library + computes SHA-256 checksum.
2. **Mode B — Insert / Merge into an Existing ZIM (`Insert into ZIM`):**
   - Lets the user pick an installed target ZIM (e.g., adding Los Angeles County Emergency PDFs and USGS fault maps directly into `enzime_field_starter_2026.zim`).
   - **Namespace Collision Resolution:** Prefixes inserted slugs (`inserted/<source_slug>/<article_slug>`) so existing articles and user note anchors are never clobbered.
   - **License Compatibility Gate:** Runs `resolveDerivativeLicense([targetArchive, ingestedSource])` BEFORE writing. If combining a `CC-BY-SA-4.0` archive with a `PROPRIETARY` or `CC-BY-NC-SA-4.0` PDF, displays a clear compatibility warning and recommends creating a separate standalone ZIM instead of merging.
   - **Binary Rebuild:** Rebuilds ZIM v6 directory pointer lists (`urlPtrPos`, `titlePtrPos`), MIME table, and Zstd/uncompressed clusters with updated `M/DerivedFrom` and `M/Attribution` entries.

### 4.3 Security & Operational Guardrails
- **SSRF Protection (Website Crawler):** Server-side URL ingestion blocks private IP ranges (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, `172.16.0.0/12`, `192.168.0.0/16`, IPv6 link-local/ULA), enforces HTTPS/HTTP only, caps per-job transfer size (default 50 MiB), and enforces per-request timeouts.
- **Zero Script Execution:** All ingested HTML runs through strict allowlist sanitization (no `<script>`, `<iframe>`, `on*` handlers, external tracking pixels).

---

## 5. ZIM License Provenance, Compatibility & De Novo Redistribution Spec

Implemented in live code via `src/lib/zimLicense.ts`, `src/lib/zimBinary.ts`, `src/lib/storageDb.ts`, `src/views/DynDonView.tsx`, and `src/views/WorkspaceViews.tsx` (`ExcerptBuilderView`).

### 5.1 Metadata Written into Every ZIM v6 Binary (`M/` Namespace)
- `M/License` — Canonical SPDX / standard identifier (e.g., `CC-BY-SA-4.0`, `CC-BY-4.0`, `CC0-1.0`, `CC-BY-NC-SA-4.0`, `PROPRIETARY`)
- `M/Attribution` — Complete attribution chain preserving all upstream creators and publishers
- `M/DerivedFrom` — Semicolon-delimited list of source ZIM filenames and detected upstream licenses (`filename [LICENSE]`)

### 5.2 Derivative Compatibility Matrix

| Source A | Source B | Resulting `M/License` | Status / Action |
| :--- | :--- | :--- | :--- |
| `CC0-1.0` / Public Domain | `CC-BY-4.0` | `CC-BY-4.0` | Compatible — preserves attribution |
| `CC-BY-4.0` | `CC-BY-SA-4.0` | `CC-BY-SA-4.0` | Compatible — upgrades cleanly to Share-Alike |
| `CC-BY-SA-4.0` | `CC-BY-SA-4.0` | `CC-BY-SA-4.0` | Compatible — Share-Alike preserved |
| `CC-BY-4.0` | `CC-BY-NC-SA-4.0` | `CC-BY-NC-SA-4.0` | Compatible (Non-Commercial) — blocks paid resale |
| `CC-BY-SA-4.0` | `CC-BY-NC-SA-4.0` | **Conflict Flagged** (`CC-BY-NC-SA-4.0` warning) | Incompatible Share-Alike clauses — warns user to keep separate for redistribution |
| `CC-BY-SA-4.0` | `PROPRIETARY` | **Conflict Flagged** (`PROPRIETARY` warning) | Cannot merge Copyleft Share-Alike with All-Rights-Reserved for redistribution |
| Unspecified / Missing `M/License` | Any | Preserves `UNSPECIFIED (Verify Source Rights)` | Remarks missing upstream license and blocks paid catalog publishing until clarified |

### 5.3 De Novo ZIM Redistribution Prompt
Whenever an author creates a **de novo** ZIM (in `ExcerptBuilderView` or the upcoming WYSIWYG/Ingestion Studio), EnZIME explicitly anticipates future redistribution and asks the author to clarify:
1. **Desired License:** `CC-BY-SA-4.0`, `CC-BY-4.0`, `CC0-1.0`, `CC-BY-NC-SA-4.0`, or `PROPRIETARY` (All Rights Reserved — Commercial Distribution).
2. **Author / Publisher Attribution:** Written directly to `M/Attribution`.
3. **Commercial Monetization Eligibility Indicator:** Immediately indicates whether the selected license is eligible for paid creator monetization inside EnZIME Library (`PROPRIETARY`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `CC0-1.0`) vs free/non-commercial sharing only (`CC-BY-NC-SA-4.0`).

---

## 6. User-Generated ZIMs Integrated Directly into EnZIME Library & Creator Monetization

Per product direction, **user-generated ZIMs are NOT isolated in a separate third-party silo** — vetted creator-authored ZIM packs integrate **directly into the existing EnZIME Library catalog** (`/api/catalog/enzime` & `CatalogsView` → **EnZIME Library** tab) alongside EnZIME's first-party curated packs.

### 6.1 Rapid-Response Publishing Pipeline (e.g., California / LA Earthquake Packs)
1. **Authoring & Packaging:** Subject-matter experts (CERT teams, paramedics, structural engineers, ham radio operators, preparedness authors) create a de novo ZIM with explicit `M/License`, `M/Attribution`, and semantic caution blocks (`data-block-type="caution"`).
2. **Automated Preflight Validator:**
   - Verifies ZIM v6 binary header, cluster integrity, SHA-256 digest, and DynDon topic/domain tags (`domain`, `topic`).
   - Verifies license cleanliness (rejects unlicensed scrapes or `CC-BY-NC-*` works submitted as paid packs).
   - Runs HTML sanitization check (zero scripts, zero external beacons, 100% air-gap verification).
3. **Unified EnZIME Library Integration:**
   - Approved packs appear natively in **EnZIME Library** with publisher badge (`EnZIME Curated` or `Verified Creator · <Author>`), license label, SHA-256 digest, and full **Pre-Download DynDon** support.
4. **Monetization & Creator Payouts:**
   - **Free / Community Packs:** Zero platform fee; optional creator tip jar.
   - **Paid Packs ($2.99–$29.99) or Pro-Lite Pool Royalties:**
     - Processed via **RevenueCat Web Billing (Stripe)** and **Google Play Billing** using `creator_pack_<slug>` non-consumable products (or monthly Pro Lite download-share pool).
     - Automated creator revenue split (target **75% Creator / 25% EnZIME** net of app-store/payment fees) via **Stripe Connect Express** monthly payouts.

---

## 7. Hidden Self-Hosted User / Prepper Community Portal

Roughed in and strictly hidden until launch via `.env` feature flags:
- `VITE_ENABLE_COMMUNITY_PORTAL="false"` (default hidden — renders zero UI elements in sidebar, mobile drawer, or Home tools while `false`)
- `VITE_COMMUNITY_PORTAL_URL="https://community.enzime.app"` (configurable to self-hosted Discourse, Flarum, Lemmy, or Matrix/Element community instance)

When flipped to `"true"`, EnZIME reveals clean, single-click external links in `AppShell.tsx` (desktop sidebar + mobile drawer) and `HomeView.tsx` (`More Tools & Customization`), ready for community pack peer review, regional preparedness threads (e.g., Southern California seismic check-ins), and theme sharing.

---

## 8. Roughed-In Architecture: Off-Grid LoRa Mesh & Helium Relay Support

Feature flags reserved in `.env.example` (disabled for v1.0 rapid release so core emergency offline library ships immediately):
- `VITE_ENABLE_LORA_MESH="false"`
- `VITE_ENABLE_HELIUM_RELAY="false"`

### 8.1 Off-Grid LoRa Mesh Transport (Meshtastic / MeshCore)
- **Physical Link (Zero Cellular / Zero Internet):**
  - **Web / Desktop:** Web Bluetooth (`navigator.bluetooth` GATT service for Meshtastic/MeshCore radios like Heltec V3, RAK WisBlock, LilyGO T-Beam/T-Deck) and Web Serial (`navigator.serial` USB-C bridge).
  - **Android Native:** Android BLE + USB OTG Serial via `AnZimmermanLib` / companion radio service.
- **Two Core Emergency Workflows:**
  1. **Emergency Messenger & SMS Gateway Routing:** Short tactical text messages, GPS/grid-square check-ins ("I'm safe — Pasadena"), and store-and-forward routing to any mesh node with cellular/Starlink uplink acting as an **SMS/Gateway Relay**.
  2. **Micro-ZIM Excerpt & Alert Chunking:** Compresses critical short protocols (e.g., a 4 KB earthquake triage card, local water-boil notice, or shelter directory) with Zstd + Reed-Solomon / CRC-16 framed packets (~200 bytes/packet over LongFast/MediumFast LoRa channels) and reassembles them directly into a verified local ZIM article inside EnZIME.

### 8.2 Helium Network Integration (Helium IoT LoRaWAN + Helium Mobile)
- **Helium IoT (LoRaWAN) Emergency Uplink / Beacon Relay:**
  - When local cellular towers fail after a major earthquake but battery-backed or solar Helium IoT hotspots remain reachable within 5–15 km, EnZIME-paired LoRa devices transmit compact encrypted **Check-In / SOS / SMS-Relay uplinks** over the Helium LoRaWAN network.
  - A lightweight EnZIME Webhook / Console Bridge receives the LoRaWAN uplink payload, decodes the authenticated Ed25519-signed message, and forwards an outbound SMS / family email alert or queues a compact downlink reply (e.g., shelter coordinates / ShakeAlert status).
- **Helium Mobile / CBRS Fallback Awareness:**
  - Native Android / PWA connectivity monitor prioritizes low-bandwidth Pre-Download DynDon micro-streams (`10 MiB` cluster remaps) when operating over congested disaster roaming or decentralized Helium Mobile / community Wi-Fi hotspots.

### 8.3 Expedited Rollout Order
1. **Now (Ship Immediately):** Offline-first EnZIME + Pre-Download DynDon + RevenueCat Paywall & 14 Placements + ZIM License Remarking & De Novo Licensing + Hidden Community Link + Rapid-Response Preparedness Catalog.
2. **Sprint +1:** ZIM WYSIWYG Editor + Web/PDF-to-ZIM Ingestion Studio (`pro_author` paywall) + Creator Publishing into EnZIME Library.
3. **Sprint +2:** Enable `VITE_ENABLE_COMMUNITY_PORTAL="true"` on self-hosted community server + LoRa Mesh BLE/USB Messenger & Micro-ZIM Chunking + Helium IoT Uplink SMS Bridge.
