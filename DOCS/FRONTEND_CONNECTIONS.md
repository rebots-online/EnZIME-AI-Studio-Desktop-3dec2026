# Front-end connection specification

Everything the EnZIME interface needs from whatever sits underneath it: every connection, every parameter, its type, what it means and what values it accepts.

Written from the code on `master`, 2026-12-10. The same contract as TypeScript types is `src/platform/ports.ts`; the two are kept in step.

## Overview

1. The interface has **12 connections** (S1 to S12). Each is one port in `src/platform/ports.ts`.
2. A shell (Android, desktop, web, installed PWA) supplies one object, `EnzimePlatform`, holding those 12 ports. That object is the whole surface.
3. For each connection this document gives: the calls, a table per call (parameter, type, required, meaning, valid values), what comes back, how a failure is reported, what happens with no signal, and which screens use it.
4. Where the web build reaches a connection through an HTTP address on its own server, that address is specified here too (section 15), parameter by parameter, because it is the working reference for the same job.
5. Sections 2 and 16 to 19 cover what crosses the line that is not a call: shared records, files in and out, link parameters, build switches, and the stored workspace.

```
 Screens ──► useEnzime() ──► EnzimePlatform ──────────────────────────────┐
                                                                          │
  S1 kv ........... workspace state            S7 billing ..... offerings, purchase, access
  S2 books ........ .zim bytes                 S8 speech ...... read aloud
  S3 space ........ free room, places          S9 capture ..... microphone, camera
  S4 catalog ...... list, plan, download       S10 connectivity online, offline-ready
  S5 importFile ... pick a file                S11 synthesis .. ask across books (later)
  S6 exportFile ... save, share, copy          S12 shell ...... back, paywall, open link
```

```mermaid
flowchart LR
  UI[Screens] --> CTX[useEnzime]
  CTX --> P{EnzimePlatform}
  P --> S1[S1 kv] & S2[S2 books] & S3[S3 space] & S4[S4 catalog]
  P --> S5[S5 importFile] & S6[S6 exportFile] & S7[S7 billing] & S8[S8 speech]
  P --> S9[S9 capture] & S10[S10 connectivity] & S11[S11 synthesis] & S12[S12 shell]
```

## 1. Conventions

| Thing | How it is written everywhere in this contract |
| --- | --- |
| Sizes | Whole bytes, as a JavaScript `number`. Binary multiples: 1 MiB = 1,048,576 bytes, 1 GiB = 1,073,741,824 bytes. |
| Times | ISO 8601 string in UTC with milliseconds, for example `2026-12-10T04:09:00.000Z`. |
| Text | UTF-8. |
| Checksums | SHA-256 as 64 lowercase hexadecimal characters. |
| Required | "yes" means the call is wrong without it. "no" gives the value used when it is absent. |
| `PortResult<T>` | `{ ok: true, value: T }` or `{ ok: false, error: string }`. `error` is one plain sentence; the interface shows it as written, so it names what happened and holds no codes. |
| A call that rejects | Read as "this did not happen". The interface shows its own sentence and changes nothing. |
| No signal | Every call states what it does with no connection. A call marked "works with no signal" never waits on the network. |

## 2. Shared records

These records cross the line in more than one connection. Field tables give every field.

### 2.1 `CatalogCollection` (one book offered for download)

| Field | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `id` | string | yes | Catalogue's id for the book | Non-empty. EnZIME packs: `enzime-…`. Kiwix: the catalogue's UUID. |
| `source` | string | yes | Which catalogue | `enzime` or `kiwix` |
| `filename` | string | yes | File name the book is saved under | Ends `.zim` |
| `title` | string | yes | Shown as the book's name | Non-empty |
| `language` | string | yes | Language code | `en`, `es`, or the catalogue's own two or three letter code |
| `tier` | string | no | Who may fetch it | `free` or `pro_lite`. Absent reads as `free`. Every book is `free` today. |
| `publisher` | string | no | Shown under the title | Any text |
| `sizeBytes` | number | yes | Size of the file | Whole number, 0 or more. 0 means "not stated". |
| `sizeGib` | number | yes | Same size in GiB | `sizeBytes / 1073741824`, 4 decimal places |
| `articleCount` | number | yes | Number of articles | Whole number, 0 or more |
| `description` | string | yes | One or two sentences | Any text, may be empty |
| `domains` | string[] | no | Subject areas in the book | Any words |
| `sha256` | string | no | Published checksum | 64 hex characters |
| `downloadUrl` | string | no | Where the web build fetches it | A path starting `/api/catalog/` |
| `acquisitionUrl` | string | Kiwix: yes | Where the book lives | https, host `library.kiwix.org`, `download.kiwix.org`, `mirror.download.kiwix.org`, `mirrors.dotsrc.org` or any `*.kiwix.org`; no user name or password in it |
| `flavour` | string | no | Kiwix edition kind | `maxi` (pictures), `nopic` (no pictures), `mini` (summaries), or empty |
| `mediaBadge` | string | no | Edition kind in words | e.g. `Text-only · Full articles` |
| `featured` | boolean | no | Listed first | `true` or absent |

### 2.2 `EntitlementState` (what the person may use; kept in the workspace)

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `appUserId` | string | The id every billing call carries | 3 to 128 characters of `[a-zA-Z0-9._:@$-]`, never containing `..`. A fresh install makes `$RCAnonymousID:` plus 32 lowercase hex characters. |
| `tier` | string | Level of access | `free`, `pro_lite`, `pro_plus_local_ai` |
| `provider` | string | Which store confirmed it | `revenuecat_play`, `revenuecat_web`, `free` |
| `verifiedAtIso` | time | When access was last confirmed | |
| `graceExpiresAtIso` | time | Until when paid access holds with no connection | 30 days after `verifiedAtIso` |
| `richTasteTestLimit` | number | Free voice, sketch and photo notes outside the starter book | `5` |
| `productId` | string or null | Store product behind the access | e.g. `pro_lite:annual` |
| `entitlementId` | string or null | RevenueCat entitlement that is active | `pro_lite`, `pro_plus_local_ai` or null |
| `store` | string or null | Store name as RevenueCat reports it | e.g. `play_store`, `app_store`, `stripe`, `rc_billing` |
| `managementUrl` | string or null | Store's own "manage subscription" page | https only |
| `willRenew` | boolean | Subscription renews at the end of the period | |
| `isSandbox` | boolean | The purchase was a store test purchase | |
| `subscriptionExpiresAtIso` | time or null | End of the paid period | null for pay-once access |
| `offlineLease` | record or null | Signed copy of the access (2.3) | |
| `hostedAiCreditsCents` | number | Prepaid assistant credit | Whole cents, 0 or more |
| `hostedAiTotalSpentCents` | number | Credit used so far | 0 or more |
| `hostedAiRequestsCount` | number | Assistant questions asked | Whole number, 0 or more |
| `hostedAiCostPlusMultiplier` | number | Factor applied to the model's cost | `1.35` unless the server says otherwise; never below 1 |

How the interface reads it:

- `isGraceExpired` is true when `tier` is not `free` and the clock is past `graceExpiresAtIso`.
- `isProActive` is `tier !== 'free'` and not `isGraceExpired`.
- Reading, plain notes, editing notes and saving notes to a file are open at every tier and after grace ends.
- DynDon needs `isProActive`. Voice, sketch and photo notes need `isProActive`, or the starter book, or fewer than `richTasteTestLimit` such notes so far. The on-device assistant needs `pro_plus_local_ai`.
- Access is matched on `entitlementId`, never on `productId`.

### 2.3 `OfflineEntitlementLease`

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `payload` | string | JSON text of the lease body below, exactly as signed | Up to 4,096 characters |
| `signature` | string | Ed25519 signature over the UTF-8 bytes of `payload` | Base64, up to 512 characters |
| `algorithm` | string | | `Ed25519` |
| `verifiedByServer` | boolean | The signer checked the store before signing | |
| `issuedAtIso` | time | | Same as the body's `issuedAtIso` |

Lease body (inside `payload`):

| Field | Type | Valid values |
| --- | --- | --- |
| `schema` | string | `enzime.entitlement.v1` |
| `appUserId` | string | As 2.2 |
| `tier` | string | `free`, `pro_lite`, `pro_plus_local_ai` |
| `provider` | string | `revenuecat_play`, `revenuecat_web`, `free` |
| `productId`, `entitlementId`, `store` | string or null | As 2.2 |
| `isSandbox`, `willRenew` | boolean | |
| `issuedAtIso` | time | |
| `subscriptionExpiresAtIso` | time or null | |
| `graceExpiresAtIso` | time | `issuedAtIso` plus 30 days |
| `hostedAiCreditsCents` | number | Whole cents, 0 or more |

The interface stores the lease and reads `graceExpiresAtIso` from the entitlement record. It does not check the signature on the device itself.

### 2.4 `TransferProgress`

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `receivedBytes` | number | Bytes in so far | Whole number, 0 or more, never decreasing |
| `totalBytes` | number | Expected size | 0 when the source did not say |
| `pct` | number | Share done | Whole number 0 to 100. 99 or below until the last byte is in, then 100. 0 throughout when `totalBytes` is 0. |

### 2.5 `CitationStation` (one source an answer leaned on)

| Field | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `stepIndex` | number | yes | Position; `[1]` in the answer is `stepIndex` 0 | 0 to 5 |
| `citeId` | string | yes | The passage's `citeId`, or `note-` plus the note's id | |
| `sourceKind` | string | no | | `zim_passage` or `personal_note` |
| `sourceId` | string | no | Passage `citeId` or note id | |
| `articleId` | string | no | Article to open when tapped | `<zimId>::<article id>` |
| `semanticAnchor` | string | no | Block to scroll to | |
| `title` | string | yes | Short label, 4 to 8 words | |
| `sourceRef` | string | yes | One line naming the book and passage | |
| `colorToken` | string | yes | Which accent marks it | `primary`, `secondary`, `tertiary` |
| `aiNoteText` | string | yes | One sentence that can be kept as a note | |

## 3. S1 `kv`: workspace state

The whole workspace is one JSON value under one key.

### `kv.get<T>(key)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `key` | string | yes | Name of the value | The interface uses exactly one: `workspace_meta_v5` |

Returns `Promise<T | undefined>`: the stored value, or `undefined` when nothing was ever saved (first run).
Failure: rejects. The interface then starts as a first run.
No signal: works.

### `kv.set<T>(key, value)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `key` | string | yes | As above | `workspace_meta_v5` |
| `value` | JSON value | yes | The workspace record (section 19) | Any JSON-serialisable value. No size limit is applied by the interface; notes hold voice, sketch and photo data inline, so it grows with them. |

Returns `Promise<void>`. A write replaces the whole value. Called at most once every 120 ms, after any change.
Failure: rejects; the interface keeps running on what is in memory and tries again at the next change.
No signal: works.

Used by: every screen, through `useEnzime()`.
Web today: IndexedDB database `enzime_v5_offline_db` (version 1), object store `workspace_kv`. One more value lives outside it: `localStorage` key `enzime_sidebar_folded_v1` (`"true"` or `"false"`), desktop sidebar only.

## 4. S2 `books`: book files

| Call | Parameters | Returns |
| --- | --- | --- |
| `save(zimId, bytes)` | below | `Promise<void>` |
| `read(zimId)` | `zimId` | `Promise<Uint8Array \| undefined>`; `undefined` when the book is not stored |
| `readRange(zimId, offset, length)` | below | `Promise<Uint8Array>` |
| `remove(zimId)` | `zimId` | `Promise<void>`; removing a book that is not stored succeeds |
| `sha256(zimId)` | `zimId` | `Promise<string>`: 64 lowercase hex characters over the whole file |

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `zimId` | string | yes | The app's id for a book | The book's file name, always ending `.zim` |
| `bytes` | `Uint8Array` | yes | The complete file | A ZIM file: first four bytes `5A 49 4D 04`, at least 80 bytes |
| `offset` | number | yes | First byte to read | Whole number, 0 to file size minus 1 |
| `length` | number | yes | How many bytes | Whole number, 1 or more. A read past the end returns the bytes that exist. |

Failure: each call rejects. `save` rejecting for lack of room is shown as "there is not enough room for this book".
No signal: all work.

What the interface can read inside a book:

- A ZIM file: magic number `0x044D495A` (little-endian) in the first four bytes, then the standard 80-byte header. The version in the header is read and shown; it is not used to refuse a file.
- Clusters stored without compression (compression code 0 or 1) open as articles.
- Clusters compressed with Zstandard (code 5) or LZMA2 (code 4) are listed by title, with the codec named, and their text does not open in the web build. A shell that supplies `readRange` plus decompression lifts this.

Sizes the web build switches behaviour at:

| Size of book | Web build today |
| --- | --- |
| Up to 128 MiB, picked from a file | Whole file copied into the book store |
| Over 128 MiB, picked from a file | Read in slices from the picked file; not copied |
| Up to 256 MiB, downloaded | Held in memory, checked, saved to the book store |
| Over 256 MiB, downloaded | Handed to the browser's own download; the person opens it afterwards with "Open downloaded book" |

Used by: Library, Reader, Add a book, Offline check, DynDon, Build a book.
Web today: IndexedDB object store `zim_blobs`, key `zimId`, value the bytes.

## 5. S3 `space`: room for books

### `space.freeBytes()`

No parameters. Returns `Promise<number | null>`: bytes free where books are kept, or `null` when the shell cannot tell. The interface never invents a figure; with `null` it shows no free-space number.

### `space.listLocations()`

No parameters. Returns `Promise<StoragePlace[]>`, never empty.

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `id` | string | Stable while the volume is attached | Non-empty |
| `name` | string | Shown to the person | e.g. `Phone storage`, `SD card` |
| `freeBytes` | number or null | Free room now | Whole number, 0 or more; null when unknown |
| `totalBytes` | number or null | Size of the volume | Whole number above 0; null when unknown |
| `removable` | boolean | SD card or USB drive | |

### `space.setActiveLocation(id)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `id` | string | yes | Place new books go to | An `id` from the last `listLocations()` |

Returns `Promise<void>`. Rejects for an unknown `id` or a place that has been detached. Books already stored stay where they are.

No signal: all three work.
Used by: Home, Library, DynDon (Room step), Where books are kept, Preferences (Space for books).
Web today: `navigator.storage.estimate()`; free = `quota - usage`. One place only.

DynDon inputs that depend on this connection:

| Input | Type | Valid values | Default |
| --- | --- | --- | --- |
| Space for books (`deviceBudgetGib`) | number, GiB | Slider 16 to 2,048 in steps of 16; typed 16 to 16,384 in steps of 16 | 256, replaced by measured free space when the shell reports it |
| No limit (`budgetUnlimited`) | boolean | | `false` |
| Keep (share of the books to keep) | number, percent | 20 to 100 in steps of 5 | Worked out from room and book sizes |

## 6. S4 `catalog`: finding and fetching books

All six calls need a connection. With no signal each fails at once and the interface says the book list needs a connection; nothing already on the device is affected.

### `catalog.listEnzime()`

No parameters. Returns `Promise<CatalogCollection[]>` (record 2.1) with `source: 'enzime'`. Rejects when unreachable.

### `catalog.searchKiwix(query)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `query.q` | string | yes | Search words | 0 to 120 characters. Empty lists the shelf named by `category`. |
| `query.lang` | string | yes | Language | `en`, `es`, `all` |
| `query.media` | string | yes | Edition kind | `all`, `text` (no pictures), `images` (with pictures) |
| `query.category` | string | yes | Shelf, used when `q` is empty | `default`, `prepper`, `family`, `entertainment`, `homestead` |
| `query.start` | number | yes | First result | Whole number 0 to 1000 |
| `query.count` | number | yes | How many | Whole number 1 to 25. The interface sends 18. |

Returns `Promise<{ items: CatalogCollection[]; total: number }>`. `items` have `source: 'kiwix'`, `tier: 'free'` and an `acquisitionUrl`. `total` is the catalogue's own count and can be larger than `items.length`.
Failure: rejects with a sentence.

### `catalog.planDynDon(query)`

Lists the editions of one catalogue book and marks which fit a byte budget.

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `query.filename` | string | yes | The book's file name | e.g. `wikipedia_en_all_maxi_2026-01.zim` |
| `query.title` | string | yes | Its title | May be empty |
| `query.lang` | string | yes | Language | `en`, `es`, `all`, or the book's own code |
| `query.budgetBytes` | number | yes | Room to fit into | Whole number, 0 or more. 0 means no limit. The interface sends free room less the reserve the person chose (5, 10 or 20 percent). |
| `query.media` | string | yes | Preference | `auto`, `text`, `images` |
| `query.mode` | string | yes | | `uniform` (one edition) or `weighted` (also list small subject books that fit beside it) |

Returns `Promise<PortResult<DynDonPlan>>`:

| Field | Type | Meaning |
| --- | --- | --- |
| `family` | string | Name of the family of editions, e.g. `Wikipedia (English)` |
| `budgetBytes`, `mode`, `media` | as sent | Echo of the request |
| `tiers` | `DynDonEdition[]` | Most complete first. May be empty. |
| `recommendedFilename` | string or null | `filename` of the edition to preselect: the most complete one that fits and agrees with `media`; else the most complete that fits; else the smallest. null when `tiers` is empty. |
| `priorityCompanions` | `DynDonCompanion[]` | 0 to 4 entries; empty unless `mode` is `weighted` |

`DynDonEdition`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `id`, `title`, `filename`, `language`, `publisher`, `description` | string | As listed in the catalogue | |
| `acquisitionUrl` | string | Passed back unchanged to `download` | As 2.1 |
| `sizeBytes` | number | | Whole number, 0 or more |
| `articleCount` | number | | Whole number, 0 or more |
| `flavour` | string | | `maxi`, `nopic`, `mini`, or empty |
| `mediaBadge` | string | Edition kind in words | |
| `depthRank` | number | Ordering only; higher keeps more | 0 to 100 |
| `depthLabel` | string | One line naming the edition | |
| `coverageSummary` | string | One sentence on what is in it | |
| `fitsBudget` | boolean | `sizeBytes <= budgetBytes`, or `budgetBytes` was 0 | |
| `matchesMedia` | boolean | Agrees with `media` (`auto` always true; `text` is `nopic` or `mini`; `images` is `maxi`) | |

`DynDonCompanion` has `id`, `title`, `filename`, `language`, `publisher`, `description`, `acquisitionUrl`, `sizeBytes`, `articleCount`, `flavour`, `mediaBadge` as above, plus `priorityRole` (string, one line on why it is kept whole).

### `catalog.previewCutToSize(query)`

Says what a cut-down copy of a large Kiwix book would hold, without fetching the book.

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `query.url` | string | yes | The book's `acquisitionUrl` | As 2.1 |
| `query.targetBytes` | number | yes | Size to cut to | Whole number, 2 MiB (2,097,152) to 2 GiB (2,147,483,648). The interface offers 10, 25, 64, 120, 500 MiB and 2 GiB. First shown: the person's own budget less the reserve when that falls between 4 MiB and 2 GiB, otherwise 25 MiB. |
| `query.mode` | string | yes | | `uniform` or `weighted` |

Returns `Promise<PortResult<CutToSizePreview>>`:

| Field | Type | Meaning |
| --- | --- | --- |
| `mirror` | string | Address the bytes will come from |
| `sourceFilename` | string | The full book's file name |
| `outFilename` | string | Name the cut book will have: source name with `_dyndon_<N>mb` before `.zim` |
| `originalBytes`, `originalEntries`, `originalClusters` | number | The full book |
| `remappedBytes`, `remappedEntries`, `remappedClusters` | number | The cut book. `remappedBytes` is at most `targetBytes` plus about 1 MiB. |
| `mode`, `targetBytes` | as sent | Echo, after limits are applied |

Failure sentences name the cause: the address is not a Kiwix address; the mirror list could not be reached; no mirror allows partial reads.

### `catalog.resolveSource(url)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `url` | string | yes | The book's `acquisitionUrl` | As 2.1 |

Returns `Promise<PortResult<DownloadSource>>`:

| Field | Type | Meaning |
| --- | --- | --- |
| `fileName` | string | File name as the mirror list gives it |
| `sizeBytes` | number | 0 when not stated |
| `digests` | `{ algorithm: string; hex: string }[]` | Published checksums; `algorithm` is e.g. `sha-256`, `md5` |
| `mirrors` | string[] | https addresses, first is preferred |

### `catalog.download(item, options?)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `item` | `CatalogCollection` | yes | The book to fetch | Record 2.1, as returned by `listEnzime`, `searchKiwix`, or built from a `DynDonEdition` |
| `options.depthPct` | number | no (100) | EnZIME packs only: share of each article body to keep | Whole number 25 to 100. The interface slider offers 35 to 100 in steps of 5 and starts at 75. Paragraphs are kept from the top; headings are kept at 55 and above; caution blocks are always kept. |
| `options.priorityDomains` | string[] | no (none) | EnZIME packs only, with `depthPct` below 100: articles whose domain or topic contains one of these words are kept whole | Lowercase words. The interface sends `medicine`, `water`, `trauma` when the person chose "weighted", otherwise nothing. |
| `options.cutToSize` | `CutToSizeQuery` | no | Kiwix books only: fetch the cut book instead of the full one | Same three fields as `previewCutToSize` |
| `options.onProgress` | function | no | Called as bytes arrive | Receives `TransferProgress` (2.4) |

Returns `Promise<PortResult<{ zimId?: string; savedToDisk?: boolean; sha256?: string }>>`:

| Field | Type | Meaning |
| --- | --- | --- |
| `zimId` | string | Present when the book is in the book store and opens at once |
| `savedToDisk` | boolean | `true` when the shell wrote the file somewhere the person opens it from; `zimId` is then absent |
| `sha256` | string | Checksum of what was stored |

What the shell does inside this call: fetch, report progress, compare the checksum with the published one when there is one, store the bytes through S2. A mismatch is a failure with the sentence "The download arrived damaged. Download it again." and nothing is stored.

After success the interface parses the book and adds it to the Library, with `statusBadge` `DYNDON SCALED` for a cut book and `VERIFIED` otherwise, and `retentionPercent` = clusters kept ÷ clusters in the original (whole number, at least 1) for a cut book, else 100.

Used by: Get offline books (Browse), the "fit before download" dialog, DynDon.

## 7. S5 `importFile`: picking a file

All three calls work with no signal.

| Call | Opens | Resolves |
| --- | --- | --- |
| `pickBookFile()` | System picker for `.zim` (`application/octet-stream`) | `PickedBookFile`, or `null` when the person backs out |
| `pickImage()` | System picker for one image (`image/*`) | `Blob`, or `null` |
| `pickThemeFile()` | System picker for `.json` (`application/json`) | The file's text, or `null` |

`PickedBookFile`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `name` | string | File name with extension | The interface refuses names ending `.crdownload` or `.part` with "This file is still downloading." |
| `sizeBytes` | number | | Whole number above 0 |
| `bytes()` | `Promise<Uint8Array>` | Whole file | Called only at or below 128 MiB |
| `slice(offset, length)` | `Promise<Uint8Array>` | Part of the file | Same rules as `books.readRange`. Used above 128 MiB. |

A theme file's text is one of three forms (section 16.3). An image is stored inside the note as given, with no resizing.

Used by: Add a book, Reader (photo on a note), Themes (import).
Web today: `<input type="file">` with `accept=".zim,application/octet-stream"`, `accept="image/*"`, `accept=".json,application/json"`.

## 8. S6 `exportFile`: handing something back

All three calls work with no signal.

### `exportFile.saveText(filename, mimeType, content)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `filename` | string | yes | Suggested name | Two forms are sent: `mba-robin-annotations-YYYY-MM-DD.annotations.json` and `<slug>.enzime-theme.json`, where `<slug>` is the theme name in lowercase with runs of other characters turned into `-` (`custom-theme` when that leaves nothing) |
| `mimeType` | string | yes | | `application/json` |
| `content` | string | yes | The file's text | UTF-8 JSON (sections 16.2 and 16.3) |

Returns `Promise<PortResult>`. The person backing out of a save dialog is `{ ok: false, error }` with a sentence saying nothing was saved.

### `exportFile.share(payload)` (optional)

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `payload.title` | string | yes | `EnZIME Theme: <theme name>` |
| `payload.text` | string | yes | `Try the "<theme name>" theme in EnZIME` |
| `payload.url` | string | no | The theme share link (17.1) |

Returns `Promise<PortResult>`. When the port has no `share`, the interface offers copy.

### `exportFile.copyText(text)`

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `text` | string | yes | At least 1 character: a quoted passage, a theme's JSON, share code or share link, or the person's `appUserId` |

Returns `Promise<PortResult>`.

Used by: Notes (save to a file), Themes (save, share, copy), Reader (copy a passage), Preferences (copy the account id).
Web today: Blob download through a temporary link, `navigator.share`, `navigator.clipboard.writeText`.

## 9. S7 `billing`: purchases and access

`appUserId` in every call: string, required, 3 to 128 characters of `[a-zA-Z0-9._:@$-]`, never containing `..` (record 2.2).

### `billing.config()`

No parameters. Returns `Promise<BillingRuntime>`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `mode` | string | | `live`: purchases can happen. `preview`: buying is switched off; the interface lists no packages and no prices and grants nothing. |
| `entitlementIds.proLite` | string | Entitlement id that means Pro Lite | `pro_lite` |
| `entitlementIds.localAi` | string | Entitlement id for the on-device assistant | `pro_plus_local_ai` |
| `offeringId` | string | Offering to show | `default` |
| `hasHostedPaywall` | boolean | The shell can present a store-hosted paywall (S12) | |

Works with no signal (returns what the shell was built with).

### `billing.offerings(appUserId)`

Returns `Promise<{ packages: BillingPackage[]; creditPackages: BillingPackage[]; error?: string }>`.

- `packages`: from offering `offeringId`, ordered `$rc_annual`, `$rc_monthly`, `$rc_lifetime`, then anything else. Empty when buying is switched off or with no signal.
- `creditPackages`: from the offering with id `ai_credits`; empty when there is none.
- `error`: one sentence when the store answered but had nothing to list.

`BillingPackage`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `identifier` | string | RevenueCat package id; the interface matches on this | `$rc_annual`, `$rc_monthly`, `$rc_lifetime`, `$rc_six_month`, `$rc_three_month`, `$rc_weekly`, or a custom id |
| `productId` | string | Store product id | `pro_lite:annual`, `pro_lite:monthly`, `pro_lite_lifetime` |
| `title` | string | Product title from the store | Non-empty |
| `subtitle` | string | Product description from the store | May be empty |
| `formattedPrice` | string | Price exactly as the store formats it for this person | e.g. `CA$39.99`. The interface never builds, rounds or compares a price. |
| `periodLabel` | string | | `per year`, `per month`, `every 6 months`, `every 3 months`, `per week`, `once`, `one-time pack`, `subscription` |
| `isAnnual` | boolean | Yearly or pay-once | |

### `billing.purchase(appUserId, packageIdentifier, customerEmail?)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `packageIdentifier` | string | yes | Which package | A `BillingPackage.identifier` from the last `offerings` call |
| `customerEmail` | string | no | Prefills web checkout | An email address, trimmed. A store that already knows the person ignores it. |

Returns `Promise<PurchaseOutcome>`:

| Shape | When |
| --- | --- |
| `{ ok: true, result: EntitlementSync }` | The store completed the purchase. `result.verified` is `true` and carries the new access. |
| `{ ok: false, cancelled: true, error }` | The person closed the store sheet. The interface shows nothing. |
| `{ ok: false, error }` | Anything else. `error` is shown as written and says nothing was charged when that is so. |

Needs a connection.

### `billing.restore(appUserId)`, `billing.syncEntitlement(appUserId)`, `billing.identify(newAppUserId)`

Each returns `Promise<EntitlementSync>`. `restore` asks the store what the person already owns. `syncEntitlement` refreshes access and the lease; the interface calls it once at start, after a purchase, and when the person asks it to check their plan. `restore` is called from "Restore purchases". `identify` switches to a signed-in id (same character rule) and returns what that id owns.

`EntitlementSync`:

| Field | Type | Present | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `ok` | boolean | always | False when nothing could be learned | |
| `mode` | string | always | Where the answer came from | `live`, `webhook_cache`, `preview`, `offline` |
| `verified` | boolean | always | The store or server confirmed the fields below | The interface changes access only when `true` |
| `tier` | string | when verified | | `free`, `pro_lite`, `pro_plus_local_ai` |
| `provider` | string | when verified | | `revenuecat_play`, `revenuecat_web`, `free` |
| `productId`, `entitlementId`, `store`, `managementUrl` | string or null | when verified | As 2.2 | |
| `willRenew`, `isSandbox` | boolean | when verified | | |
| `verifiedAtIso` | time | when verified | | |
| `subscriptionExpiresAtIso` | time or null | when verified | | |
| `graceExpiresAtIso` | time | when verified | | `verifiedAtIso` plus 30 days |
| `hostedAiCreditsCents` | number | optional | The interface keeps the larger of this and what it holds | Whole cents |
| `offlineLease` | record or null | optional | 2.3 | |
| `message` | string | `ok` true, `verified` false | One sentence for the person | |
| `error` | string | `ok` false | One sentence for the person | |

With no signal: resolves `{ ok: false, mode: 'offline', verified: false, error }` at once. Stored access stays exactly as it is until `graceExpiresAtIso`.

### `billing.trackPaywallShown(appUserId, placement)` (optional)

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `placement` | string | yes | Where the Pro Lite screen was opened from | `topbar_upgrade`, `home_vault_upsell`, `catalog_pre_dyndon`, `catalog_pro_pack`, `dyndon_planner`, `reader_rich_notes`, `notes_backup_cross_sell`, `excerpt_studio_upsell`, `library_stitch_upsell`, `storage_sd_cross_sell`, `lifetime_cross_sell`, `ai_credits_cross_sell`, `settings_account` |

Returns nothing; never fails visibly.

Used by: the Pro Lite dialog, Preferences (account), and every gate that opens the dialog.
Catalogue ids, package ids and the full access flow: `DOCS/ENTITLEMENTS.md`.

## 10. S8 `speech`: reading aloud

### `speech.voices()`

No parameters. Returns `Promise<SpeechVoice[]>`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `id` | string | Passed back as `voiceId` | Below |
| `label` | string | Shown to the person | |
| `language` | string | BCP 47 tag | `en-US`, `en-GB` |
| `gender` | string | optional | `Female`, `Male` |
| `note` | string | optional, one short phrase | |

Voice ids the interface lists today: `af_heart` (first choice), `af_bella`, `af_nova`, `af_nicole`, `af_sky`, `af_sarah`, `am_adam`, `am_michael`, `am_fenrir`, `am_echo`, `bf_emma`, `bf_alice`, `bm_george`, `bm_daniel`. The prefix gives accent and gender: `a` US, `b` UK; `f` female, `m` male. A shell with other voices returns its own list and the interface shows that instead.

### `speech.onStatus(listener)`

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `listener` | function | yes | Called at once with the current status, then on every change |

Returns a function that stops the calls. `SpeechStatus`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `state` | string | | `idle`, `loading`, `ready`, `error` |
| `progress` | number | While `loading` | Whole number 0 to 100 |
| `detail` | string | One line for the person | |
| `error` | string | When `state` is `error` | One sentence |

### `speech.speak(text, opts)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `text` | string | yes | One block of an article as plain text | At least 1 character. No upper limit is applied by the interface; a block is a paragraph or a heading. |
| `opts.voiceId` | string | no (`af_heart`) | Which voice | An `id` from `voices()` |
| `opts.rate` | number | no (1.0) | Speed | 0.5 to 2.0. The interface offers 0.75, 1.0, 1.25, 1.5, 1.75, 2.0. |
| `opts.volume` | number | no (1.0) | Loudness | 0.0 to 1.0. The interface offers steps of 0.05. Can change while speaking. |
| `opts.onWord` | function | no | Word being spoken, for the moving highlight | Called with a 0-based index; words are `text` split on whitespace |
| `opts.onEnd` | function | no | The block finished or was stopped | Called exactly once |

Returns `Promise<void>` that settles when speaking has started. Rejects when the voice cannot be made ready; the interface shows the `error` from the status.

### `speech.pause()`, `speech.resume()`, `speech.stop()`

No parameters, no return. `stop()` ends the block and fires `onEnd`. Calling any of them when nothing is speaking does nothing.

No signal: required to work once the voice is on the device.
Used by: Reader (play, pause, speed, voice, volume, tap a word to start there), Preferences (Reading aloud: voice, speed, volume, "Hear a sample").

Web today: a Web Worker running `kokoro-js` with model `onnx-community/Kokoro-82M-v1.0-ONNX`, on WebGPU (`fp32`) when the device has it, otherwise WebAssembly (`q8`). It returns mono 32-bit float samples at 24,000 Hz, which the interface plays through the Web Audio API. Worker messages:

| Direction | Message | Fields |
| --- | --- | --- |
| to worker | `load` | none |
| to worker | `generate` | `id`: number, unique per request; `text`: string; `voice`: string, a voice id; `speed`: number, clamped to 0.5 to 2.0 |
| from worker | `status` | `state`, `progress`, `device` (`webgpu` or `wasm`), `detail`, `error` |
| from worker | `audio` | `id`; `pcm`: `Float32Array`, mono; `samplingRate`: number, 24000; `device` |
| from worker | `audio_error` | `id`; `error`: string |

The worker fetches the voice model over the network the first time it is used. A shell that carries the model inside the app, or uses the device's own voices, satisfies this port with no first-use fetch.

## 11. S9 `capture`: microphone and camera

### `capture.startVoiceRecording()`

No parameters. Asks for the microphone when the app does not yet have it, then starts recording.

Returns `Promise<PortResult<{ stop(): Promise<Blob> }>>`.

- `stop()` resolves the recording as a `Blob` whose `type` is the audio type the device records (`audio/webm` on the web).
- The interface applies no time limit, shows the length as `m:ss`, and stores the recording inside the note as a data URL (`voiceDataUrl`) with its length (`voiceDuration`).
- Failure sentences: "This device does not let the app record sound." and "The microphone is off for this app. Turn it on in your device settings to record."

### `capture.takePhoto()` (optional)

No parameters. Returns `Promise<Blob | null>`: one image (`image/*`), or `null` when the person backs out. Stored inside the note as a data URL (`photoDataUrl`) as given. When the port has no `takePhoto`, the interface offers `importFile.pickImage()` only.

No signal: both work.
Used by: Reader (voice note, photo on a note).
Web today: `navigator.mediaDevices.getUserMedia({ audio: true })` with `MediaRecorder`; photos through the file picker.

## 12. S10 `connectivity`: signal and install state

| Call | Parameters | Returns | Meaning |
| --- | --- | --- | --- |
| `isOnline()` | none | boolean | The device has a network connection right now |
| `onChange(listener)` | `listener(online: boolean)` | function that stops the calls | Fires on every change |
| `offlineReady()` | none | `Promise<boolean>` | Every screen can open with no connection. Always `true` in an installed shell. |
| `promptInstall()` (optional, may be `null`) | none | `Promise<boolean>` | Web only. Offers "add to home screen"; `true` when the person accepted. `null` when the app is installed or the browser does not offer it. |

What the interface does with them: shows the offline line when `isOnline()` is false; skips the S7 sync and the hosted S11 path and keeps what it has; reports `offlineReady()` on the Offline check screen.

Used by: App shell, Home, Offline check, Help.
Web today: `navigator.onLine` with the `online` and `offline` events; `navigator.serviceWorker.controller` for offline-ready; `beforeinstallprompt` and `appinstalled` for install; `(display-mode: standalone)` to tell an installed PWA.

## 13. S11 `synthesis`: asking across books (later phase)

The port may be absent. The interface then answers from the books on the device with its own passage search and shows no assistant controls. The assistant screens appear only when the build switch `VITE_ENABLE_SYNTHESIS_CHATBOT` is `true` (section 18).

### `synthesis.available()`

No parameters. Returns `Promise<{ hosted: boolean; onDevice: boolean }>`.

### `synthesis.ask(request)`

| Parameter | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `request.question` | string | yes | What the person asked | 1 to 800 characters after trimming |
| `request.passages` | `SynthesisPassage[]` | yes | Passages the interface found in the books | 0 to 12; the interface sends its best 6. With `personalNotes`, at least one source in total. |
| `request.personalNotes` | `SynthesisNote[]` | yes | The person's own notes that match | 0 to 12; the interface sends its best 6 |
| `request.requestedModel` | string | no | Model the person chose | `gemini-4-hydrogen`, `gemini-3.1-flash-lite`. Any other value uses the service's own choice. |
| `request.prepaidCreditsCents` | number | hosted: yes | Credit the person holds | Whole cents. The hosted path answers only above 0. |

`SynthesisPassage`: `citeId` (string, the interface's reference, returned unchanged), `zimId`, `articleId`, `articleTitle`, `semanticAnchor`, `semanticLabel` (strings), `text` (string, plain text; the first 700 characters are used).

`SynthesisNote`: `noteId`, `zimId`, `articleId`, `articleTitle`, `semanticAnchor`, `semanticLabel` (strings), `content` (string; the first 500 characters are used).

Returns `Promise<PortResult<SynthesisAnswer>>`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `modelId` | string | Model that answered | |
| `latencyMs` | number | Time taken | Whole milliseconds |
| `provider` | string | | `hosted_gemini`, `offline_extractive`, `on_device_wllama` |
| `answer` | string | Plain text with `[1]`, `[2]` markers that point at `stations` in order | |
| `stations` | `CitationStation[]` | Sources leaned on (2.5) | 0 to 6 |
| `billing` | record | Hosted path only | Below |

`billing` (`HostedAiBillingReceipt`): `inputTokens`, `outputTokens`, `totalTokens` (whole numbers); `upstreamCostUsd` (number, 6 decimal places); `costPlusMultiplier` (number, at least 1); `billedCostUsd` (number, at least 0.001); `billedCents` (number, 4 decimal places). The interface subtracts `billedCents` from `hostedAiCreditsCents` (never below 0), adds it to `hostedAiTotalSpentCents`, and adds 1 to `hostedAiRequestsCount`.

No signal: the hosted path is skipped and the interface answers from the device.

## 14. S12 `shell`: what the app is running in

| Member | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `kind` | string | For layout and safe areas only; never decides a feature | `web`, `pwa`, `android`, `desktop` |
| `onBack(handler)` | function | Registers the handler for the system back button or gesture. Returns a function that removes it. | `handler()` returns `true` when the interface used the press (closed a dialog, went to the previous screen) and `false` when it has nowhere to go back to, in which case the shell may leave the app |
| `presentNativePaywall(appUserId, offeringId?)` | optional function | Shows the store-hosted paywall | `appUserId` as 2.2. `offeringId` optional; absent uses `BillingRuntime.offeringId`. Returns `Promise<PurchaseOutcome>` (S7). |
| `openExternal(url)` | optional function | Opens an address outside the app | `url`: https only, no user name or password in it. Returns `Promise<PortResult>`. Used for the store's manage-subscription page and a book's licence page. |

Screens and the back press: the interface keeps its own screen history. Each `navigate()` adds one entry; a back press pops one. Screen codes are in section 17.

Layout facts the shell can rely on: the phone layout is used below 1,024 px wide, with a top bar and a four-tab bottom bar; the bottom bar and the top bar pad themselves by `env(safe-area-inset-*)`; every touch target is at least 44 px on a touch screen.

Web today: `history.pushState` and the `popstate` event stand in for `onBack`; there is no native paywall; outside links are `<a target="_blank" rel="noopener">`.

## 15. HTTP addresses the web build uses

In the web build, S4, S7 and S11 are reached through the app's own server at relative addresses. Every one is specified here. Answers are JSON unless stated. A failure is always `{ "error": "<one sentence>" }` with the status given.

### 15.1 `GET /api/catalog/enzime` (S4 `listEnzime`)

No parameters. `200`:

```json
{ "source": "enzime", "items": [ { "id": "…", "source": "enzime", "filename": "….zim", "title": "…", "shortLabel": "…", "language": "en", "tier": "free", "publisher": "…", "description": "…", "domains": ["…"], "sizeBytes": 0, "articleCount": 0, "sha256": "<64 hex>", "downloadUrl": "/api/catalog/download?source=enzime&id=<id>" } ] }
```

### 15.2 `GET /api/catalog/kiwix` (S4 `searchKiwix`)

| Query parameter | Type | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `q` | string | no | empty | Trimmed, cut to 120 characters |
| `lang` | string | no | `en` | `en`, `es`, `all`, or another code up to 8 characters |
| `media` | string | no | `all` | `all`, `text`, `images` (any other value reads as `all`) |
| `category` | string | no | `default` | `default`, `prepper`, `family`, `entertainment`, `homestead`; used only when `q` is empty |
| `start` | number | no | 0 | Limited to 0 to 1000 |
| `count` | number | no | 18 | Limited to 1 to 25 |

`200`: `{ "source": "kiwix", "category": "<as sent>", "total": <number>, "entries": [ … ] }`. Each entry: `id`, `title`, `filename`, `description`, `language`, `rawLanguage`, `bookName`, `flavour`, `mediaBadge`, `articleCount`, `updated`, `publisher`, `category`, `acquisitionUrl`, `advertisedSizeBytes`, and `featured` (boolean, optional). The interface maps `advertisedSizeBytes` to `sizeBytes`.
`502`: the Kiwix catalogue could not be reached.

### 15.3 `GET /api/catalog/kiwix/resolve` (S4 `resolveSource`)

| Query parameter | Type | Required | Valid values |
| --- | --- | --- | --- |
| `url` | string | yes | https Kiwix address as 2.1 |

`200`: `{ "fileName": "…", "sizeBytes": <number>, "digests": [ { "algorithm": "sha-256", "hex": "…" } ], "mirrors": ["https://…"] }`. For an address that does not end `.meta4` the answer is the address itself as the only mirror, `sizeBytes` 0 and no digests.
`400`: the address is not an allowed Kiwix address. `502`: the mirror list could not be fetched (8 second limit).

### 15.4 `GET /api/catalog/kiwix/dyndon-plan` (S4 `planDynDon`)

| Query parameter | Type | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `filename` | string | yes | empty | The book's file name; compared in lowercase |
| `title` | string | no | empty | |
| `lang` | string | no | `en` | As 15.2 |
| `budgetBytes` | number | no | 0 | 0 or more; negative or unreadable reads as 0 (no limit) |
| `media` | string | no | `auto` | `auto`, `text`, `images` |
| `mode` | string | no | `uniform` | `uniform`, `weighted` |

`200`: the `DynDonPlan` of section 6. `502`: the catalogue could not be reached.

### 15.5 `GET /api/catalog/kiwix/dyndon-stream` (S4 `previewCutToSize` and cut-to-size `download`)

| Query parameter | Type | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `url` | string | yes | | https Kiwix address as 2.1 |
| `targetBytes` | number | no | 26,214,400 (25 MiB) | Limited to 2,097,152 to 2,147,483,648 |
| `mode` | string | no | `uniform` | `uniform`, `weighted` |
| `preview` | string | no | absent | `1` returns the preview as JSON and sends no book |

With `preview=1`, `200`: `{ "ok": true, … }` with the `CutToSizePreview` fields of section 6.

Without `preview`, `200` is the cut book itself as `application/octet-stream`, with these headers:

| Header | Meaning |
| --- | --- |
| `Content-Length` | Size of the cut book in bytes |
| `Content-Disposition` | `attachment; filename="<outFilename>"` |
| `X-Enzime-Dyndon-Original-Bytes` | Size of the full book |
| `X-Enzime-Dyndon-Remapped-Bytes` | Size of the cut book |
| `X-Enzime-Dyndon-Clusters-Original` | Clusters in the full book |
| `X-Enzime-Dyndon-Clusters-Kept` | Clusters in the cut book |
| `X-Enzime-Dyndon-Entries-Kept` | Entries in the cut book |

`400`: not an allowed Kiwix address. `502`: mirror list unreachable, no https mirror, or no mirror that allows partial reads.

### 15.6 `GET /api/catalog/download` (S4 `download`)

| Query parameter | Type | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `source` | string | no | `enzime` | `enzime`, `kiwix` |
| `id` | string | `enzime`: yes | | An `id` from 15.1 |
| `depthPct` | number | no | 100 | `enzime` only. Rounded, then limited to 25 to 100. |
| `priorityDomains` | string | no | empty | `enzime` only. Comma-separated words, compared in lowercase. |
| `url` | string | `kiwix`: yes | | https Kiwix address as 2.1 |
| `redirect` | string | no | absent | `kiwix` only. `1` answers `302` to the mirror so the browser's own download takes over. |

`200` is the book as `application/octet-stream` with:

| Header | Sent for | Meaning |
| --- | --- | --- |
| `Content-Length` | both, when known | Size in bytes |
| `Content-Disposition` | both | `attachment; filename="…"`. A pack cut with `depthPct` is named `<pack>_dyndon_<depthPct>pct.zim`. |
| `X-Enzime-Sha256` | `enzime` | Checksum of exactly the bytes sent |
| `X-Enzime-Expected-Sha256` | `kiwix`, when the mirror list publishes one | Checksum the bytes should have |

The interface compares its own checksum of what arrived with `X-Enzime-Sha256`, else `X-Enzime-Expected-Sha256`, else the item's `sha256`.
`400`: unknown `source`, or not an allowed Kiwix address. `404`: unknown pack `id`. `502`: mirror unreachable or the stream broke.

### 15.7 `GET /api/billing/config` (S7 `config`)

No parameters. `200`:

| Field | Type | Meaning | Valid values |
| --- | --- | --- | --- |
| `ok` | boolean | | `true` |
| `mode` | string | | `live`, `preview` |
| `isLiveKey` | boolean | The web key is a live key, not a test key | |
| `webBillingEnabled` | boolean | A web key is present | |
| `webPublicApiKey` | string or null | RevenueCat public web key | Starts `rcb_`, `rcb_sb_`, `strp_`, `pddl_` or `test_`, then 8 to 128 of `[a-zA-Z0-9_-]`. Anything else is sent as null. |
| `serverVerificationEnabled` | boolean | The server can confirm access with the store | |
| `webhookConfigured` | boolean | | |
| `entitlementIds` | `{ proLite, localAi }` | | `pro_lite`, `pro_plus_local_ai` unless the server is told otherwise |
| `offeringId` | string | | `default` unless the server is told otherwise |
| `webhookEndpointPath` | string | | `/api/billing/webhook` |
| `leasePublicKeySpkiB64` | string | Public key that lease signatures check against | Ed25519, SPKI DER, base64 |

When this address cannot be reached the interface uses: `mode: preview`, no key, `proLite: pro_lite`, `localAi: pro_plus_local_ai`, `offeringId: default`.

### 15.8 `POST /api/billing/sync` (S7 `syncEntitlement`, and after `purchase`, `restore`, `identify`)

Body, `application/json`:

| Field | Type | Required | Valid values |
| --- | --- | --- | --- |
| `appUserId` | string | yes | As 2.2 |

`200`, confirmed: `{ "ok": true, "mode": "live" | "webhook_cache", "verified": true, "subscriber": { … }, "lease": { … } }`. `subscriber` holds `appUserId`, `originalAppUserId` (live only), `tier`, `provider`, `productId`, `entitlementId`, `store`, `isSandbox`, `willRenew`, `managementUrl`, `verifiedAtIso`, `subscriptionExpiresAtIso`, `graceExpiresAtIso`, `hostedAiCreditsCents`, each as in 2.2. `lease` is record 2.3.
`200`, not confirmed: `{ "ok": true, "mode": "preview", "verified": false, "message": "…" }`.
`400`: `appUserId` breaks the character rule. `502`: the store could not be reached within 9 seconds or refused the server's key. Other statuses pass through from the store. All as `{ "ok": false, "error": "…" }`.

### 15.9 `POST /api/billing/verify-lease`

Body: `payload` (string, required, up to 4,096 characters) and `signature` (string, required, up to 512 characters), both from record 2.3.
`200`: `{ "ok": true, "valid": true | false, "graceExpired": boolean, "lease": { lease body } }`, or `{ "ok": true, "valid": false, "reason": "Invalid Ed25519 signature." }`. `400`: missing, oversized or unreadable.
The interface does not call this today.

### 15.10 `POST /api/synthesis` (S11 `ask`, hosted path)

Body, `application/json`, up to 1 MiB:

| Field | Type | Required | Valid values |
| --- | --- | --- | --- |
| `question` | string | yes | 1 to 800 characters after trimming |
| `requestedModel` | string | no | `gemini-4-hydrogen`, `gemini-3.1-flash-lite`; anything else uses the server's choice |
| `entitlementTier` | string | no | `free`, `pro_lite`, `pro_plus_local_ai`. Sent for the record; not used to decide. |
| `prepaidCreditsCents` | number | yes | Above 0 |
| `passages` | array | yes | `SynthesisPassage` records; the first 12 are used |
| `personalNotes` | array | yes | `SynthesisNote` records; the first 12 are used |

`200`: the `SynthesisAnswer` of section 13 with `provider: "hosted_gemini"`.
`400`: question empty or over 800 characters, or no passages and no notes. `402`: `prepaidCreditsCents` is not above 0. `503`: the hosted assistant is switched off or has no key (the body also carries `modelId`, and `disabledForV1: true` when switched off). `502`: the model's answer could not be read. `500`: anything else.

### 15.11 Two addresses the interface does not call

`GET /api/health` reports which server switches are set. `POST /api/billing/webhook` receives events from RevenueCat. Neither is a front-end connection.

## 16. Files and codes that go in and out

### 16.1 Book file (`.zim`), in

The format the interface reads is in section 4. A book also arrives as bytes from `catalog.download`.

### 16.2 Notes backup (`.annotations.json`), out

Sent through `exportFile.saveText`. UTF-8 JSON, two-space indent:

| Field | Type | Valid values |
| --- | --- | --- |
| `format` | string | `mba.robin.annotations.v1` |
| `schema` | string | `enzime.notes.sidecar.v1` |
| `originApp` | string | `mba.robin.enzime` |
| `compatibleWith` | string[] | `["mba.robin.enzime", "mba.robin.sanctissimissa"]` |
| `exportedAt` | time | |
| `archiveCount` | number | Books on the device |
| `noteCount` | number | Length of `notes` |
| `notes` | `AnchoredNote[]` | Below |

`AnchoredNote`:

| Field | Type | Required | Meaning | Valid values |
| --- | --- | --- | --- | --- |
| `id` | string | yes | | Unique on the device |
| `zimId` | string | yes | Book the note belongs to | |
| `articleId` | string | yes | | `<zimId>::<article id>` |
| `articleTitle` | string | yes | | |
| `semanticAnchor` | string | yes | Block the note is pinned to | |
| `semanticLabel` | string | yes | That block in words | |
| `anchorFingerprint` | string | no | Short hash of the block's text, to find it again in another edition | |
| `quoteText` | string | no | The highlighted words | |
| `highlightColor` | string | no | | `yellow`, `teal`, `amber`, `rose` |
| `badges` | string[] | yes | Small labels | May be empty |
| `kind` | string | yes | How it was captured | `type`, `draw`, `voice`, `video`, `snap`, `image` |
| `isAiGenerated` | boolean | no | Kept from an assistant answer | |
| `htmlContent` | string | yes | The note's text | Simple HTML |
| `sketchDataUrl` | string | no | Drawing | `data:image/png;base64,…` |
| `voiceDataUrl` | string | no | Recording | `data:audio/…;base64,…` |
| `voiceDuration` | string | no | | `m:ss` |
| `photoDataUrl` | string | no | Photo | `data:image/…;base64,…` |
| `updatedAt` | string | yes | When last changed, as shown to the person | Local clock time, e.g. `14:05`. Not an ISO time. |

### 16.3 Theme, in and out

Three interchangeable forms; `importFile.pickThemeFile()` and the paste box accept all three.

| Form | Shape |
| --- | --- |
| File (`<slug>.enzime-theme.json`) | `{ "format": "enzime-theme", "version": 1, "theme": { … } }`, two-space indent |
| Share code | `ENZIME-THEME-V1:` followed by the same JSON in base64url with no padding |
| Share link | The app's own address with `?theme=<base64url of the same JSON>` |

`theme`:

| Field | Type | Valid values |
| --- | --- | --- |
| `id` | string | Unique among the person's themes |
| `name`, `author`, `description` | string | |
| `category` | string | `reading`, `design`, `seasonal`, `custom` |
| `polarity` | string | `dark`, `light` |
| `material` | string | `clean`, `parchment`, `skeuomorphic`, `neumorphic`, `brutalist`, `glassmorphic`, `acrylic`, `kinetic` |
| `motion` | string | `subtle`, `kinetic`, `reduced` |
| `createdAt` | time | optional |
| `colors` | record | 13 colours, each a CSS colour: `background`, `surfaceLowest`, `surfaceLow`, `surface`, `surfaceHigh`, `text`, `textMuted`, `primary`, `onPrimary`, `secondary`, `tertiary`, `outline`, `outlineVariant` |
| `typography` | record | 4 CSS font stacks: `displayFont`, `bodyFont`, `editorialFont`, `monoFont` |
| `geometry.radiusPx` | number | 0 to 22, step 1 |
| `geometry.borderWidthPx` | number | 0 to 3, step 1 |
| `geometry.blurPx` | number | 0 to 26, step 2 |
| `geometry.shadowStrength` | number | 0 to 100, step 5 |
| `geometry.textureOpacity` | number | 0 to 100 |

Whatever colours arrive, the interface moves them until body text reads at 7:1 and labels at 4.5:1 before showing them.

## 17. Addresses and screen codes

### 17.1 Link parameter

| Parameter | Where | Meaning | Valid values |
| --- | --- | --- | --- |
| `theme` | Query string of the app's address | A shared theme to put on | base64url of the JSON in 16.3. Read once at start, applied, then removed from the address. An unreadable value is ignored. |

A shell that opens the app from a link passes the query string through unchanged.

### 17.2 Screen codes

The interface names each screen by a code. A shell can open the app at a screen by setting the history state to `{ enzimeRoute: "<code>" }` and firing `popstate`.

| Code | Screen |
| --- | --- |
| `X01` | Home |
| `R01` | Library |
| `R02` | Get offline books |
| `R03` | Add a book from this device |
| `R04` | Search every book |
| `R05` | Reader |
| `R06` | Notes |
| `R08` | Bookmarks and history |
| `D01` | DynDon |
| `D07` | Where books are kept |
| `D08` | Build a book |
| `O01` | Ask across books |
| `T01` | Themes |
| `S01` | Preferences |
| `S03` | Help |
| `X02` | Offline check |

## 18. Build switches the interface reads

Read once when the interface is built. Each is the text `true` to switch on; anything else, or absent, is off.

| Name | Type | Off by default | What it shows |
| --- | --- | --- | --- |
| `VITE_ENABLE_SYNTHESIS_CHATBOT` | `true` or absent | yes | The assistant controls on "Ask across books" and in the Reader (S11) |
| `VITE_ENABLE_COMMUNITY_PORTAL` | `true` or absent | yes | A link to the community site in Help |
| `VITE_COMMUNITY_PORTAL_URL` | https address | `https://community.enzime.app` | Where that link goes |

## 19. The stored workspace

The one value under `workspace_meta_v5` (S1).

| Field | Type | Meaning |
| --- | --- | --- |
| `archives` | `ZimArchive[]` | Books on the device |
| `articles` | `ZimArticle[]` | Parsed articles of those books |
| `notes` | `AnchoredNote[]` | 16.2 |
| `bookmarkedArticleIds` | string[] | Article ids |
| `historyArticleIds` | string[] | Article ids, most recent first |
| `activeZimId` | string | Book last open |
| `activeArticleId` | string | Article last open |
| `dyndonSourceZims` | string[] | Books DynDon works on |
| `storageLocations` | `StorageLocation[]` | Places from S3 as last seen |
| `preferences` | `EnzimePreferences` | Below |
| `entitlement` | `EntitlementState` | 2.2 |
| `lastDynDonReport` | record or null | Result of the last DynDon run |

`EnzimePreferences`:

| Field | Type | Valid values | First-run value |
| --- | --- | --- | --- |
| `deviceBudgetGib` | number | 16 to 16,384 | 256 |
| `budgetUnlimited` | boolean | | `false` |
| `totalDriveGib` | number | Above 0 | 512 |
| `readerFontSizePx` | number | 14 to 24, step 1 | 17 |
| `readerMeasure` | string | `standard`, `wide` | `standard` |
| `colorTheme` | string | A built-in theme id or the id of a theme in `customThemes` | `daybreak` |
| `accentColor` | string | `teal`, `amber`, `emerald`, `indigo` | `teal` |
| `themePolarityOverride` | string | `auto`, `light`, `dark` | `auto` |
| `customThemes` | theme[] | 16.3 | empty |
| `ttsEngine` | string | `kokoro` | `kokoro` |
| `ttsKokoroVoice` | string | A voice id (section 10) | `af_heart` |
| `ttsRate` | number | 0.75, 1.0, 1.25, 1.5, 1.75, 2.0 | 1.0 |
| `ttsPitch` | number | 1.0 (kept; not offered) | 1.0 |
| `ttsVolume` | number | 0.0 to 1.0, step 0.05 | 1.0 |
| `ttsContinuous` | boolean | `true` carries on to the next block | `true` |
| `ttsKaraokeGlow` | boolean | `true` highlights the word being spoken | `true` |
| `ttsAutoScroll` | boolean | `true` keeps the spoken block in view | `true` |
| `ttsVoiceUri` | string | Kept empty; not offered | empty |
| `synthesisProvider` | string | `hosted_gemini`, `offline_extractive`, `on_device_wllama` | `offline_extractive` (`hosted_gemini` when the assistant switch of section 18 is on) |
| `hostedAiModel` | string | `gemini-4-hydrogen`, `gemini-3.1-flash-lite` | `gemini-4-hydrogen` |
| `localAiModel` | string | Name of the on-device model | `Llama-3.2-3B-Instruct-Q4_K_M (wllama3 native)` |
| `localAiEnabled` | boolean | | `false` (`true` when the assistant switch is on) |
| `diagramZoomPercent` | number | Above 0 | 115 |
| `mediaDetailPolicy` | string | `diagrams-compress-photos`, `full`, `diagrams-only` | `diagrams-compress-photos` |
| `autoVerifyChecksums` | boolean | | `true` |

`ZimArchive`:

| Field | Type | Valid values |
| --- | --- | --- |
| `id` | string | The `zimId` (file name ending `.zim`) |
| `title`, `shortLabel`, `filename`, `description`, `language` | string | |
| `sizeBytes`, `originalSizeBytes` | number | Whole bytes; equal unless the book was cut |
| `sizeGib`, `originalSizeGib` | number | The same in GiB |
| `articleCount` | number | Whole number, 0 or more |
| `statusBadge` | string | `VERIFIED`, `68% SCALED`, `DYNDON SCALED`, `CUSTOM EXCERPT`, `STITCHED` |
| `lastOpenedLabel` | string | Shown as written, e.g. `Opened just now` |
| `lastOpenedRank` | number | Lower is more recent |
| `retentionPercent` | number | 1 to 100 |
| `checksumSha256` | string | 64 hex characters, or `zim-md5:` plus 32 hex characters for a book read in slices |
| `sourceCatalog` | string, optional | `bundled`, `local`, `kiwix`, `enzime`, `dyndon` |
| `isStarterPack` | boolean, optional | The book that ships inside the app |
| `domains`, `topics` | string[], optional | |
| `compressionSummary`, `verifiedAt`, `license`, `attribution`, `derivedFrom` | string, optional | |

`StorageLocation` (as kept in the workspace): `id` (string), `name` (string), `mountPath` (string, shown as written), `kind` (`Internal SSD`, `microSD Card`, `USB-C Archive Drive`, `Browser IndexedDB / OPFS`, `Device Offline Library`, `mba.robin Shared Storage`, `SD Card (Folder Access)`), `totalGib` (number), `usedGib` (number), `isActive` (boolean, exactly one is `true`).

`ZimArticle`, `ArticleBlock` and `DynDonRecoveryReport` are made and read only by the interface; their fields are in `src/types/enzime.ts`.

## 20. Where each connection is used

| Connection | Screens |
| --- | --- |
| S1 `kv` | All |
| S2 `books` | Library, Reader, Add a book, Offline check, DynDon, Build a book |
| S3 `space` | Home, Library, DynDon, Where books are kept, Preferences |
| S4 `catalog` | Get offline books, fit-before-download dialog, DynDon |
| S5 `importFile` | Add a book, Reader, Themes |
| S6 `exportFile` | Notes, Themes, Reader, Preferences |
| S7 `billing` | Pro Lite dialog, Preferences, every gate |
| S8 `speech` | Reader, Preferences |
| S9 `capture` | Reader |
| S10 `connectivity` | App shell, Home, Offline check, Help |
| S11 `synthesis` | Ask across books, Reader |
| S12 `shell` | App shell, Pro Lite dialog, Preferences, Library |
