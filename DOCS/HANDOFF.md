# Handoff: the interface

Written 2026-12-10 against `master`. This project's part is the interface and its experience: screens, themes, wording, and the exact description of what the interface connects to. The Android and desktop shells, Rust, store setup and builds are handled outside this project and are not discussed here.

## Overview

1. The interface is complete across 15 screens and the Pro Lite dialog, in 20 themes, light and dark, at phone, tablet and desktop widths.
2. What it needs from underneath is written out call by call in [`FRONTEND_CONNECTIONS.md`](FRONTEND_CONNECTIONS.md): 12 connections, every parameter, type, meaning and valid value. The same contract as types is `src/platform/ports.ts`.
3. Design, themes and access rules each have their own document (table below).

```
 Screens ──► useEnzime() ──► EnzimePlatform (12 ports) ──► whatever the app runs in
   done          done          specified, typed
```

## What this project hands over

| Piece | Where | State |
| --- | --- | --- |
| Screens and layout | `src/views`, `src/components` | 15 screens plus the Pro Lite dialog. Phone layout below 1,024 px, desktop above. |
| Themes | `src/lib/themes.ts`, [`THEMES/`](THEMES/README.md) | 20 themes, light and dark. Body text at 7:1, labels at 4.5:1, enforced in code for every theme including ones a person imports. |
| Wording | every screen | Plain sentence case, written for the person holding the phone |
| Connection specification | [`FRONTEND_CONNECTIONS.md`](FRONTEND_CONNECTIONS.md), `src/platform/ports.ts` | Every call, parameter, type, valid value, return and failure sentence |
| Design description | [`DESIGN.md`](DESIGN.md) | Layout, tokens, readability floor, how it was checked |
| Access rules and catalogue ids | [`ENTITLEMENTS.md`](ENTITLEMENTS.md) | Entitlements, packages, products, the offline pass |
| Older seam overview | [`UI_BACKEND_SEAMS.md`](UI_BACKEND_SEAMS.md) | Short map of the 12 connections; the specification above is the full version |

## How the interface was checked

| Check | Result |
| --- | --- |
| Type check (`npx tsc --noEmit`) | Clean |
| Build (`npx vite build`) | Passes |
| Every screen and the Pro Lite dialog, 20 themes, light and dark, at 360, 820 and 1,280 wide (1,920 states) | 0 low-contrast text on solid backgrounds, 0 sideways scrolling |
| Seen by eye at 360 wide in every theme | Home, Library, Reader, DynDon, Notes, Preferences, Themes, Get offline books, Search, Build a book, Pro Lite dialog |
| Search of the interface code for practice modes, sample data, fixed prices, trust badges | Empty |

Within the interface, these were read in code and not seen on a screen:

- States that appear only with a large library, an active paid plan, or a live Kiwix catalogue (it could not be reached from where the checks ran).
- Text on translucent and gradient backings (about one text run in six) was judged by eye, since a script cannot measure it.
- Screen reader, large-font and keyboard-only passes have not been made.
- Add a book, Bookmarks, Where books are kept, Ask across books, Offline check and Help were checked by script in every theme; they were not looked at by eye in each theme.

## Statement on stand-in content

Every screen and dialog was gone through for content that stands in for something real. What was found and what happened to it:

| Found | Done |
| --- | --- |
| Pro Lite turned on by a practice button when billing was not configured | Removed. Without a real entitlement nothing unlocks |
| "Simulate day 31" switch, "Switch back to Free (Preview)" button | Removed |
| Made-up prices ($4.99 a month and others), "BEST VALUE", "Save 25%" | Removed from the app and from `revenuecat-blueprint.json`. Prices come only from the store |
| Author-and-publish buttons, creator revenue share, a paywall for an authoring studio | Removed. No such service exists |
| A 512 GiB shared folder and a 1 TiB SD card listed under Where books are kept | Removed. The list holds what the device reports |
| A ready-made note, a bookmark and reading history present on first run | Removed. A first run has the bundled book and nothing else |
| "Verified" badges, seals and "Ed25519 Verified" rows | Removed |
| Credit packs for an assistant that is switched off | Hidden behind the same switch as the assistant |
| A raw `$RCAnonymousID:…` shown as the account | Shown as "Not signed in" |
| "EnZIME power, radio and medical packs" sold as a Pro Lite benefit, backed by one two-article book | Claim removed everywhere; the book is free |
| Colours fixed in code (checkboxes, sketch pad, DynDon ring) that ignored the theme | Now read theme tokens |
| Labels written for whoever built the app (mounted archives, cluster remapping, sidecar, vault, lease) | Rewritten for the reader |

**What can be said plainly:** a search of the interface code for practice modes, sample data, fixed prices and trust badges now comes back empty, and none was seen on any screen in the final pass.

**Left as they are, and named here so nobody is surprised:**

1. **The four bundled EnZIME packs are sample-sized, and their text has not been reviewed by anyone qualified.** They are real `.zim` books that open and work, but together they hold eight articles in about 11 KiB (one to three articles each), written into `server.ts`. They contain medical and survival instructions (wound irrigation, rehydration, water filtration, and more) that read as finished guidance. Whether every figure in them is right is unknown. One was sold as a Pro Lite benefit; it is now free, and the app no longer lists packs among what Pro Lite adds. Before release they need a subject reviewer and real substance, or they should be withheld. This is the one item in the app that could hurt someone.
2. The Themes screen shows a two-line sample ("Field Wound Irrigation") inside each theme card. It is a specimen of how the theme looks, and reads as one.
3. Screens were checked with one small book. States that only appear with large libraries, failed downloads from a real Kiwix server, or an active paid plan were read in code, not seen on screen. The Kiwix catalogue could not be reached from the checking environment at all.
4. `README.md`, `ROADMAP.md`, `CHECKLIST.md`, `ARCHITECTURE.md` and the two research files predate this pass and still describe removed features and old names in places.


## Designed, not built

These exist in the prototype only. None is needed for a first release of the reader.

- Drills and the reward loop (sounds, effects, streaks)
- Natally as host
- The three-step in-app Field Kit flow
- Earthquake alerts and drills (phase 2 by decision)
- Links between passages across books; the assistant as a guide to synthesis

## How to re-run the checks

```
pnpm install --frozen-lockfile
python3 scripts/check-ipc-commands.py .             # every command the interface calls is registered in the shell
pnpm exec tsc --noEmit
pnpm exec vite build                                # writes dist-web/
cargo check --locked -p reader                      # the Tauri 2 shell
NODE_ENV=production PORT=4173 npx tsx server.ts     # browser adapter only: serves dist-web/ with the catalogue API
```

The app itself is built by `./build_all.sh` and by nothing else (architecture §7.11). It stamps the version, builds the interface and every native target the host can build, and writes the stamped artifacts to `dist/`. For Google Play purchases the build host sets `VITE_REVENUECAT_ANDROID_PUBLIC_KEY` (architecture §7.10).

The theme check is a Playwright script that visits each route (by dispatching a `popstate` event with `state.enzimeRoute`), applies each theme and mode with `resolveThemeById` and `applyThemeToDocument`, and measures every text run. It is not in the repository.
