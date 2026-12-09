# EnZIME — Offline-First ZIM Knowledge Workspace & DynDon Engine

> **Read, annotate, and tailor multi-gigabyte offline encyclopedias and field manuals to the exact storage you have—before downloading a single unneeded cluster.**

[![License: Proprietary](https://img.shields.io/badge/License-Proprietary%20(All%20Rights%20Reserved)-8b2635.svg)](./LICENSE)
[![Runtime: React 19 + Express](https://img.shields.io/badge/Stack-React%2019%20%7C%20TypeScript%20%7C%20Express%20%7C%20Vite-2d6a4f.svg)](#tech-stack)
[![Offline: PWA + IndexedDB](https://img.shields.io/badge/Offline-PWA%20%7C%20IndexedDB%20%7C%20Zero--Copy%20ZIM%20v6-1d3557.svg)](#core-capabilities)

---

## Overview

**EnZIME** is an offline-first ZIM v6 knowledge workspace engineered for field reference, preparedness, travel, research, and low-connectivity environments. Standard offline archive tools force you to download a full 49–118 GiB Wikipedia archive before you can do anything with it. EnZIME solves this directly with **Pre-Download DynDon**, a live HTTP `Range` cluster-remapping engine that probes remote ZIM v6 archives, admits only the clusters that fit your chosen space budget, rewrites cluster pointers on the fly, and streams a valid, compact ZIM v6 book straight into your offline library.

---

## Core Capabilities

### 1. Pre-Download DynDon & On-the-Fly HTTP Range Cluster Remapping
- **Stream Only What Fits**: Probes live Kiwix HTTPS mirrors using HTTP `206 Partial Content` range requests (`GET /api/catalog/kiwix/dyndon-stream`), reads the 80-byte ZIM v6 header, MIME table, batched directory windows, and cluster pointer table, and streams **only admitted clusters** with rewritten `clusterNumber` indices and a freshly computed trailing MD5 checksum.
- **No Full-File Download Required**: Fit a 49 GiB English Wikipedia archive down to `10 MiB`, `25 MiB`, `64 MiB`, `120 MiB`, `500 MiB`, or `2 GiB` on the fly.
- **Uniform & Weighted Allocation**: Choose even A–Z coverage (`uniform`) or front-loaded core coverage (`weighted`), plus automatic mirror failover on HTTP 429/5xx responses.
- **Pre-Built Depth Editions**: Compare official Kiwix OPDS depth tiers (`all_maxi`, `all_nopic`, `all_mini`, `top_maxi`, `top_nopic`, `top_mini`, `simple_all`, and weighted priority companions such as WikiMed) via `GET /api/catalog/kiwix/dyndon-plan`.
- **Direct In-App Mounting**: Remapped books up to `256 MiB` stream with live byte progress and mount directly into the IndexedDB offline vault; larger outputs stream cleanly to disk for zero-copy opening.

### 2. Post-Download DynDon Storage Planner & ZIM v6 Repacker
- **Clean-Room ZIM v6 Binary Builder & Parser** (`src/lib/zimBinary.ts`): Pure TypeScript implementation modeled on in-house AnZimmermanLib layouts—zero third-party `libzim` binary dependencies.
- **Interactive Depth Solver** (`src/lib/dyndonSolver.ts`): Allocate storage uniformly or with per-domain priority weights (e.g., keeping Medical & Water Treatment at 100% while scaling general reference), stitch multiple archives into one book, or export custom excerpts.

### 3. Zero-Copy Multi-GB Local Archive Import
- **Bypass Browser RAM Ceilings**: Uses random-access `Blob.slice()` reads (`parseZimBlob` / `importZimBlob`) for large local `.zim` files (`> 128 MiB`), eliminating Chromium's ~2 GiB `ArrayBuffer` `NotReadableError` when opening multi-gigabyte Wikipedia files already saved on disk.
- **Integrity Verification**: Verifies ZIM v6 magic headers (`0x044d495a`), SHA-256 checksums, and trailing digests.

### 4. Dual Offline Book Catalogs
- **Kiwix Library (Live OPDS)**: Search and browse English Wikipedia, medical references, survival & prepper guides, family/kids packs, and homesteading libraries with strict language filtering, media filters, and exact size/checksum inspection.
- **EnZIME Library**: Curated, server-side DynDon-trimmable offline field manuals with SHA-256 verification.

### 5. Field Reader, Passage-Anchored Notes & Offline Neural Voice
- **Passage-Anchored Annotations**: Highlight text, attach structured field notes, record sketches/memos, and manage bookmarks that jump directly back to their exact source anchor.
- **Offline Neural Read-Aloud**: Powered by **Kokoro-82M** (`kokoro-js`) running locally in a dedicated Web Worker (`src/workers/`) over WebGPU/WASM—no cloud TTS API and no robotic OS `speechSynthesis` fallback.
- **Offline Full-Text Search**: Search across all mounted offline archives and personal notes simultaneously.

### 6. Offline-First PWA & Theme Studio
- **100% Self-Hosted Assets**: Typography (`@fontsource/*`) and Material Symbols (`material-symbols`) are bundled directly into the app—zero remote font CDN dependencies.
- **Theme Studio**: Built-in archival, dark, high-contrast, and field-ready themes with live customization and portable JSON/share-code import & export (`src/lib/themes.ts`).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS v4, Vite 8, `vite-plugin-pwa`, Motion, Lucide, Material Symbols |
| Backend | Node.js, Express 4, `tsx` (dev runtime), clean-room ZIM v6 streaming & HTTP Range remapper |
| Offline Storage | IndexedDB binary vault + `localStorage` state + Zero-Copy `Blob.slice()` reader |
| Offline Neural TTS | `kokoro-js` (Kokoro-82M ONNX/WebGPU/WASM Web Worker) |
| Billing (Optional) | RevenueCat Web Billing SDK (`@revenuecat/purchases-js`) + HMAC-signed offline entitlement leases |
| Hosted Synthesis (Optional) | `@google/genai` server-side proxy (feature-flagged off by default for v1.0 GA) |

---

## Manual build

On Linux, run `./build-all.sh` from the checkout. It needs Bash, Git, Bun, a Node.js version supported by the pinned Vite release, Python 3, tar, flock and standard Linux utilities. Bun needs its dependency cache or network access on the first build.

The script builds the committed HEAD using the frozen Bun lock and checks the version stamp against `version.json`. It writes the PWA ZIP and SHA-256 manifest under `dist/<version>/`. Existing version directories are immutable. The ZIP contains the frontend assets. Online API features still require the Express service.

Exit code **3** means the PWA was staged and Android, Linux and Windows native packaging are pending. Exit code **1** indicates a build or staging failure, including an existing destination. Ordinary Vite builds use `build/web/`.

## Project Structure

```text
.
├── server.ts                         # Express API server, Vite middleware, Kiwix OPDS & DynDon HTTP Range remapper
├── index.html                        # PWA HTML entry point
├── vite.config.ts                    # Vite + Tailwind v4 + vite-plugin-pwa configuration
├── revenuecat-blueprint.json         # RevenueCat entitlement & offering blueprint
├── DOCS/
│   └── ARCHITECTURE.md               # Detailed system architecture documentation
├── scripts/
│   └── provision-revenuecat.mjs      # Optional RevenueCat API v2 provisioning helper
└── src/
    ├── App.tsx                       # Root application shell & route controller
    ├── components/
    │   ├── AppShell.tsx              # Responsive desktop/mobile navigation & status shell
    │   ├── PreDownloadDynDonModal.tsx# Live cluster-remapping & pre-built edition modal
    │   ├── ThemeQuickPicker.tsx      # Portal-anchored quick theme switcher
    │   └── ...                       # Upgrade/paywall, modals, and shared UI primitives
    ├── context/
    │   └── EnzimeContext.tsx         # Central offline state, IndexedDB vault, import & download orchestration
    ├── lib/
    │   ├── zimBinary.ts              # Clean-room ZIM v6 binary builder, parser & zero-copy Blob.slice reader
    │   ├── dyndonSolver.ts           # Uniform & domain-weighted depth allocation solver
    │   ├── storageDb.ts              # IndexedDB blob persistence & workspace model builders
    │   ├── kokoroClient.ts           # Offline Kokoro-82M neural TTS client
    │   ├── revenuecat.ts             # RevenueCat client & offline lease handling
    │   └── themes.ts                 # Built-in themes & share-code serialization
    ├── server/
    │   └── revenuecat.ts             # Server-side RevenueCat config, sync, webhook & lease verification routes
    ├── views/
    │   ├── HomeView.tsx              # Workspace overview & quick resume
    │   ├── LibraryView.tsx           # Mounted offline books, integrity checks & storage breakdown
    │   ├── ReaderView.tsx            # Distraction-free reader, highlights, notes & Kokoro TTS
    │   ├── DynDonView.tsx            # Post-download DynDon planner, stitcher & excerpt studio
    │   ├── ThemeStudioView.tsx       # Custom theme editor & import/export
    │   └── WorkspaceViews.tsx        # CatalogsView, ArchiveImportView, Search, Notes, Settings
    └── workers/                      # Dedicated Web Worker for Kokoro neural audio synthesis
```

---

## API Reference

### Core & Catalog Endpoints (`server.ts`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server health & capability check |
| `GET` | `/api/catalog/enzime` | List curated EnZIME Library offline books with SHA-256 digests |
| `GET` | `/api/catalog/kiwix` | Query Kiwix Library OPDS catalog (`q`, `lang`, `media`, `category`, `count`) |
| `GET` | `/api/catalog/kiwix/resolve` | Resolve `.meta4` metalink into verified `.zim` HTTPS mirrors, exact byte size & checksums |
| `GET` | `/api/catalog/kiwix/dyndon-plan` | Match official Kiwix depth tiers & weighted companions against a storage budget |
| `GET` | `/api/catalog/kiwix/dyndon-stream` | Live HTTP `206 Range` ZIM v6 cluster-remapping stream (`url`, `targetBytes`, `mode`, `preview=1`) |
| `GET` | `/api/catalog/download` | Streaming download proxy for EnZIME packs (with `depthPct`/`priorityDomains`) and Kiwix mirrors |
| `POST` | `/api/synthesis` | Optional server-side cited synthesis endpoint (disabled by default via `ENZIME_ENABLE_HOSTED_SYNTHESIS=false`) |

### Billing & Entitlement Endpoints (`src/server/revenuecat.ts`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/billing/config` | Public Web Billing configuration & entitlement IDs |
| `POST` | `/api/billing/sync` | Server-verified RevenueCat subscriber entitlement sync & signed offline lease issuance |
| `POST` | `/api/billing/webhook` | RevenueCat webhook receiver with auth & optional HMAC-SHA256 verification |
| `POST` | `/api/billing/verify-lease` | Verify signed offline entitlement leases |

---

## Getting Started

### Prerequisites

- **Node.js** `20.x` or later
- **npm** (or **bun**)

### 1. Clone the Repository

> Note: This repository uses **`master`** as its default branch (`origin/master`).

```bash
git clone -b master <your-repository-url>
cd enzime
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and populate only the optional integrations you plan to use (core offline reading, local `.zim` import, Kiwix OPDS browsing, and Pre-Download DynDon cluster remapping require **no** API keys):

```bash
cp .env.example .env
```

Key variables in `.env.example`:
- `ENZIME_ENABLE_HOSTED_SYNTHESIS` / `VITE_ENABLE_SYNTHESIS_CHATBOT` — Defaults to `"false"` (keeps v1.0 strictly offline-first).
- `GEMINI_API_KEY` — Only required if you explicitly enable hosted synthesis.
- `REVENUECAT_*` — Optional RevenueCat Web Billing & server verification keys (see `.env.example`).

### 4. Run in Development

Starts the Express API server with Vite middleware on **port `3000`**:

```bash
npm run dev
```

Open `http://localhost:3000`.

### 5. Type-Check & Production Build

```bash
npm run lint
npm run build
npm start
```

---

## Third-Party Data & Attribution

- **Wikipedia & Kiwix Archives**: Downloaded directly by the user from public Kiwix / Wikimedia mirrors and governed by their own licenses (e.g., CC BY-SA 4.0). EnZIME does not claim ownership over third-party archives.
- **Open-Source Packages**: Runtime dependencies listed in `package.json` remain governed by their respective open-source licenses.

---

## License

**Proprietary — All Rights Reserved.**

Copyright © 2026 **Robin L. M. Cheung, MBA**. All Rights Reserved.

See the [`LICENSE`](./LICENSE) file for full legal terms. Unauthorized copying, modification, redistribution, hosting, or commercial use of this software is strictly prohibited without prior written permission from the Copyright Holder.
