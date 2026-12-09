# UI to backend seams

Every place the EnZIME interface reaches outside itself, and the one standard connector each shell (Android, desktop, web, installed PWA) has to supply for it.

Checked against the code on `master`, 2026-12-09. The connector contract in TypeScript is `src/platform/ports.ts`.

## The shape

```
┌──────────────────────────────────────────────────────────────────┐
│  Screens: Home · Library · Reader · Notes · DynDon · Themes · Me │
└──────────────────────────────┬───────────────────────────────────┘
                               │ useEnzime()   (the only thing screens call)
┌──────────────────────────────▼───────────────────────────────────┐
│  EnzimeContext  (src/context/EnzimeContext.tsx)                  │
│  state, navigation, notes, DynDon solver, entitlement rules      │
└──────────────────────────────┬───────────────────────────────────┘
                               │ EnzimePlatform   (src/platform/ports.ts)
        ┌──────────────────────┼──────────────────────┐
        ▼                      ▼                      ▼
   Web / PWA             Tauri Android          Tauri desktop
   browser APIs +        Kotlin + Rust          Rust commands
   Express /api/*        commands
```

1. Screens talk only to `useEnzime()`. That part holds today.
2. Below `useEnzime()` there are twelve seams, S1 to S12.
3. Today the web implementation of each seam is written inline (a `fetch('/api/...')` here, a `navigator.storage` there). The port file names the contract those inline calls already follow, so a native shell can supply the same thing.
4. **Four screens also reach past the context** and call browser APIs directly. They are listed under each seam as "direct call". A native shell must cover those too until they are moved behind the port.

## The one fact that decides everything

On the web, eight of the twelve seams lean on the Express server in `server.ts` through relative `/api/*` addresses. Inside a Tauri shell there is no Express server at that address. Each `/api/*` call therefore needs one of two things on Android and desktop:

- a native command that does the same job on the device (right for anything that must work with no signal), or
- an absolute address of a hosted copy of the server (acceptable only for things that need a connection anyway: catalogues, billing sync).

The table says which.

## Seam summary

| # | Seam | What the UI needs | Web / PWA today | Android / desktop must supply | Works with no signal |
| --- | --- | --- | --- | --- | --- |
| S1 | Key-value state | Load and save the workspace | IndexedDB | SQLite or file store | Required |
| S2 | Book store | Save, read, delete, hash `.zim` files | IndexedDB blobs, whole file in memory | Files on disk with range reads | Required |
| S3 | Storage space | Free bytes, list of places to keep books | `navigator.storage.estimate()` | Real volume stats incl. SD card | Required |
| S4 | Catalogue | List, search, plan and download books | Express proxy to Kiwix | Hosted server or native HTTP client | Needs signal |
| S5 | File import | Pick a book, image or theme file | `<input type="file">` | System picker (Storage Access Framework) | Required |
| S6 | File export | Save a backup, share, copy | Blob download, Web Share, clipboard | Native save and share sheet | Required |
| S7 | Billing | Offerings, purchase, restore, offline lease | RevenueCat web SDK + `/api/billing/*` | RevenueCat Android SDK (Play Billing) | Lease check required; purchase needs signal |
| S8 | Speech | Read an article aloud, word by word | Kokoro in a Web Worker | Same worker, or native TTS | Required |
| S9 | Capture | Record a voice memo, take a photo | `getUserMedia` + `MediaRecorder` | Microphone and camera permissions | Required |
| S10 | Connectivity | Online or not, offline-ready, install | `navigator.onLine`, service worker | Native network state | Required |
| S11 | Synthesis | Ask a question across books | `POST /api/synthesis` (switched off) | Hosted, or on-device model later | Later phase |
| S12 | Shell | Platform kind, back button, safe areas | none | Back handling, insets, native paywall | Required |

## Each seam

### S1. Key-value state

- **Contract:** `KeyValuePort.get(key)`, `set(key, value)`.
- **Used for:** the whole workspace under one key, `workspace_meta_v5`. It holds books' metadata, articles, notes, bookmarks, history, active book and article, DynDon selection, storage locations, preferences (including theme and light/dark), entitlement, last DynDon report.
- **Web today:** `src/lib/storageDb.ts` `idbGet` / `idbSet`, database `enzime_v5_offline_db`, store for key-values. Called from `EnzimeContext.tsx` on load and on every change.
- **Direct call:** `AppShell.tsx` keeps the folded-sidebar flag in `localStorage`.
- **Native:** any durable store. Values are plain JSON. One writer at a time; last write wins.
- **Watch for:** the workspace is saved as a single value, so it grows with the number of articles. A native store should accept values of several megabytes.

### S2. Book store

- **Contract:** `BookStorePort.save`, `read`, `readRange`, `remove`, `sha256`.
- **Web today:** `idbSaveZimBlob`, `idbGetZimBlob`, `idbDeleteZimBlob`, `computeSha256Hex` in `src/lib/storageDb.ts`. A book is one `Uint8Array` held whole in memory. Parsing is `src/lib/zimBinary.ts` (`parseZimBlob`); writing a shrunken book is `repackZimBySelection` and `buildZimBinary`.
- **Limit that matters:** the web path cannot open a book larger than memory. `downloadCatalogZim` sends anything over 256 MiB to the browser's download folder instead of the library, and the person re-opens it by hand.
- **Native:** files on disk, addressed by `zimId`, with `readRange(offset, length)` so the Reader pulls one article at a time. This is the seam that makes full Wikipedia usable on a phone. The parser needs a range-reading entry point to match; it does not have one yet.

### S3. Storage space

- **Contract:** `StorageSpacePort.freeBytes`, `listLocations`, `setActiveLocation`.
- **Web today:** `navigator.storage.estimate()`, which reports the browser's quota, not the device's free space.
- **Direct calls:** `hooks/useDeviceFreeBytes.ts` (Home), `DynDonView.tsx` line 83, `WorkspaceViews.tsx` lines 1016 and 1889.
- **Native:** real free and total bytes per volume, and the list of volumes (internal, SD card, USB). `StorageLocation` in `src/types/enzime.ts` already has the kinds.
- **Watch for:** DynDon keys its whole plan to this number. A wrong number produces a book that does not fit.

### S4. Catalogue

- **Contract:** `CatalogPort.listEnzime`, `searchKiwix`, `planDynDon`, `download`.
- **Web today, all through Express in `server.ts`:**

| Address | Query | Returns |
| --- | --- | --- |
| `GET /api/catalog/enzime` | none | `{ source, items }` |
| `GET /api/catalog/kiwix` | `q`, `lang`, `media`, `category`, `start`, `count` | catalogue page |
| `GET /api/catalog/kiwix/resolve` | `url` | resolved download address |
| `GET /api/catalog/kiwix/dyndon-plan` | `filename`, `title`, `lang`, `budgetBytes`, `media`, `mode` | shrink plan |
| `GET /api/catalog/kiwix/dyndon-stream` | `url`, `targetBytes`, `mode`, `preview=1` | shrunken book stream |
| `GET /api/catalog/download` | `source`, `id` or `url`, `depthPct`, `priorityDomains` | book bytes |

- **Callers:** `EnzimeContext.downloadCatalogZim`; **direct calls** in `WorkspaceViews.tsx` (lines 1040, 1088, 1145) and `PreDownloadDynDonModal.tsx` (lines 171, 214).
- **Native:** these need a connection by nature, so a hosted server at an absolute address is acceptable. The download itself should be a native streamed write into S2 with progress events, so it survives the screen turning off.
- **Watch for:** the server exists partly to get around browser cross-origin limits. A native HTTP client has no such limit and can talk to Kiwix directly.

### S5. File import

- **Contract:** `FileImportPort.pickBookFile`, `pickImage`, `pickThemeFile`.
- **Web today:** `<input type="file">`. **Direct calls:** `WorkspaceViews.tsx` line 712 (open a book), `ReaderView.tsx` line 1837 (photo for a note), `ThemeStudioView.tsx` line 1071 (theme file). Books go on to `importLocalZimFile(file)` in the context.
- **Native:** the system picker. On Android return a handle that can be read in ranges (S2), not a copy in memory.

### S6. File export

- **Contract:** `FileExportPort.saveText`, `share`, `copyText`.
- **Web today:** a temporary link with `URL.createObjectURL` for the notes backup (`exportWorkspaceNotesJson`, file name `mba-robin-annotations-<date>.annotations.json`) and theme export (`themes.ts` line 1529); `navigator.share` in Theme Studio; `navigator.clipboard` in Reader, Theme Studio and Preferences.
- **Native:** save dialog and share sheet. A link-click download does nothing inside an Android WebView, so this seam is not optional.

### S7. Billing

- **Contract:** `BillingPort.config`, `offerings`, `purchase`, `restore`, `syncEntitlement`, `identify`.
- **Web today:** `src/lib/revenuecat.ts` with `@revenuecat/purchases-js`, plus the server router in `src/server/revenuecat.ts`:

| Address | Purpose |
| --- | --- |
| `GET /api/billing/config` | public key, entitlement and offering ids, lease public key |
| `POST /api/billing/sync` | check the subscriber and mint a signed 30-day offline lease |
| `POST /api/billing/webhook` | RevenueCat events, server to server |
| `POST /api/billing/verify-lease` | check a lease signature |

- **Context surface the screens use:** `entitlement`, `isProActive`, `canUseCapability`, `billingPackages`, `purchaseBillingPackage`, `restorePurchases`, `openUpgradeModal`, `launchNativePaywall`, `linkBillingAccountId`.
- **Native (Android is the one that must work):** the RevenueCat Android SDK over Google Play Billing, using the same `appUserId` the workspace stores. Entitlement ids are `pro_lite` and `pro_plus_local_ai`; offering `default`; packages `$rc_annual`, `$rc_monthly`, `$rc_lifetime`. The paywall the person sees stays the app's own themed `UpgradeModal`; only `purchase` and `restore` cross the seam. `ShellPort.presentNativePaywall` exists for a store-hosted paywall if one is ever wanted.
- **Works with no signal:** a held lease must keep Pro features open offline. The lease is verified on the device against `leasePublicKeySpkiB64`.
- **Remove before a real sale:** `activateProLiteSandbox`, `topUpHostedAiCreditsSandbox`, `toggleSimulateDay31Expired` and `PREVIEW_FALLBACK_PACKAGES` are stand-ins that grant access without payment.

### S8. Speech

- **Contract:** `SpeechPort.voices`, `speak` (with a per-word callback), `pause`, `resume`, `stop`.
- **Web today:** `src/lib/kokoroClient.ts` runs the Kokoro voice model in `src/workers/kokoroTts.worker.ts`; `hooks/useReadAloudKaraoke.ts` drives the moving word highlight in the Reader.
- **Native:** the same worker runs in a WebView if the model files ship with the app. Android's own text-to-speech is the lighter choice; it must report word boundaries or the highlight cannot follow.

### S9. Capture

- **Contract:** `CapturePort.startVoiceRecording`, `takePhoto`.
- **Web today, direct call:** `ReaderView.tsx` lines 127 to 144, `getUserMedia({ audio: true })` and `MediaRecorder`. Photos come through S5.
- **Native:** microphone and camera permissions declared in the manifest and requested at the moment of use.

### S10. Connectivity

- **Contract:** `ConnectivityPort.isOnline`, `onChange`, `offlineReady`, `promptInstall`.
- **Web today:** `hooks/usePWAInstall.ts` (`navigator.onLine`, `beforeinstallprompt`, standalone display mode); service worker checks in `AppShell.tsx` and `WorkspaceViews.tsx` line 2367 (which also reads the `caches` API to show what is stored).
- **Native:** network state from the system. `offlineReady` is simply true: the app's files are in the package. `promptInstall` is null.
- **Drives:** the offline line under the top bar and the "Ready offline" mark on Home.

### S11. Synthesis (later phase)

- **Contract:** `SynthesisPort.available`, `ask`.
- **Web today:** `POST /api/synthesis` from `EnzimeContext.runSynthesis`. Switched off unless `ENZIME_ENABLE_HOSTED_SYNTHESIS=true` on the server and `VITE_ENABLE_SYNTHESIS_CHATBOT=true` in the build. `GET /api/health` reports whether it is configured.
- **Native:** hosted address when connected; an on-device model is the intended offline path and is not built.

### S12. Shell

- **Contract:** `ShellPort.kind`, `onBack`, `presentNativePaywall`.
- **Web today:** nothing. The app has no router; `navigate(route)` changes state in the context and is now mirrored into browser history, so the system back button steps back through screens.
- **Native must supply:**
  - **Back button.** Android's back gesture arrives as a history step in the WebView, which the app now handles. A shell that intercepts back itself should call the handler registered with `onBack` and exit only when it returns false.
  - **Safe areas.** The page declares `viewport-fit=cover` and pads the top bar and the bottom tab bar with `env(safe-area-inset-*)`. The shell must draw edge to edge for those to be non-zero.
  - **Status bar colour.** Follow the theme: the page background token is `--color-background`; `data-polarity` on `<html>` says light or dark.

## Build-time switches the UI reads

| Variable | Effect |
| --- | --- |
| `VITE_ENABLE_SYNTHESIS_CHATBOT` | shows the question-asking panel (S11) |
| `VITE_ENABLE_COMMUNITY_PORTAL`, `VITE_COMMUNITY_PORTAL_URL` | shows the community link |

Server-side variables are listed in `.env.example`.

## State of play

| Seam | Contract written | Web behind the port | Android |
| --- | --- | --- | --- |
| S1 to S12 | Yes, `src/platform/ports.ts` | No: web code is still inline at the places listed | Not in this repository |

The order that unblocks a phone release soonest: S12 (back, insets), S2 with range reads, S3, S5, S6, S7. The rest already work inside a WebView as they are.
