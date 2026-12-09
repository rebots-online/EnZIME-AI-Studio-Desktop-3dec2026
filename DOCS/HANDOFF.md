# Handoff: what is done and what stands between this and a public release

Written 2026-12-09 against `master`. This repository holds the interface (React, TypeScript, Tailwind) and a small Express server. The Android and desktop shells, Rust, and store builds are made elsewhere and are outside what was checked here.

## Verdict

**Not ready for a public release.** The interface is in a releasable state as a web app with buying switched off. The product that matters, the Android app that sells Pro Lite through Google Play, cannot be shipped from what exists today: three blockers sit on the native and store side, and one piece of content needs a qualified reviewer.

```
 Interface (this repo)      ██████████████████░░  done, checked by script and by eye in a desktop browser
 RevenueCat catalogue       ████████████░░░░░░░░  wired; nothing purchasable yet
 Hosted paywall             ████████░░░░░░░░░░░░  one screen drafted; not multi-step, not published
 Android shell + seams      ░░░░░░░░░░░░░░░░░░░░  not in this repository
 Real-device testing        ░░░░░░░░░░░░░░░░░░░░  none
 Automated tests            ░░░░░░░░░░░░░░░░░░░░  none
```

## What was done in this pass

| Area | State |
| --- | --- |
| Themes | 20 themes, light and dark, on every screen and the Pro Lite dialog. See [`DESIGN.md`](DESIGN.md) for how it was checked and what was not |
| Stand-in content | Swept screen by screen; everything found was removed or made real. List below |
| Wording | Every screen, dialog and pop-up message rewritten in plain sentence case |
| Docs | [`DESIGN.md`](DESIGN.md), [`THEMES/`](THEMES/README.md) (one file per theme), [`UI_BACKEND_SEAMS.md`](UI_BACKEND_SEAMS.md), [`ENTITLEMENTS.md`](ENTITLEMENTS.md), this file |
| RevenueCat | Play products registered and attached to packages and to `pro_lite`; hosted paywall screen drafted and attached to the offering |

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

**What cannot be said, and is not being said:**

1. **The four bundled EnZIME packs are sample-sized, and their text has not been reviewed by anyone qualified.** They are real `.zim` books that open and work, but together they hold eight articles in about 11 KiB (one to three articles each), written into `server.ts`. They contain medical and survival instructions (wound irrigation, rehydration, water filtration, and more) that read as finished guidance. Whether every figure in them is right is unknown. One was sold as a Pro Lite benefit; it is now free, and the app no longer lists packs among what Pro Lite adds. Before release they need a subject reviewer and real substance, or they should be withheld. This is the one item in the app that could hurt someone.
2. The Themes screen shows a two-line sample ("Field Wound Irrigation") inside each theme card. It is a specimen of how the theme looks, and reads as one.
3. Screens were checked with one small book. States that only appear with large libraries, failed downloads from a real Kiwix server, or an active paid plan were read in code, not seen on screen. The Kiwix catalogue could not be reached from the checking environment at all.
4. `README.md`, `ROADMAP.md`, `CHECKLIST.md`, `ARCHITECTURE.md` and the two research files predate this pass and still describe removed features and old names in places.

## What stands between this and release

### Blockers

| # | What | Why it blocks | Owner |
| --- | --- | --- | --- |
| B1 | **Android shell does not supply the seams.** 8 of 12 seams call `/api/*` on the Express server, which does not exist inside a Tauri shell | Catalogue, downloads, DynDon-before-download and billing sync do nothing on a phone | native build |
| B2 | **Books are held whole in memory** on the web path; anything over about 256 MiB cannot open | Wikipedia is the reason the app exists. Needs files on disk with range reads (seam S2) | native build |
| B3 | **Nothing can be bought.** Play Console has no products or prices, RevenueCat has no Play service account key, the shell does not call the RevenueCat SDK | No revenue; the paid features are unreachable | Robin, native build |
| B4 | **Bundled pack content is unreviewed** (see above) | Safety | Robin to find a reviewer |
| B5 | **No run on a real phone.** Everything was checked in desktop Chromium at phone sizes | Touch, keyboard, back gesture, WebView rendering, performance and storage numbers are all unverified where they matter | Robin |

### Needed for the paid path specifically

Listed in order in [`ENTITLEMENTS.md`](ENTITLEMENTS.md), "What is left". In short: Play products and prices, service account key, Terms and Privacy pages, two more paywall steps added by hand in RevenueCat's editor, publish, SDK in the shell, one real test purchase.

**On the stated success condition** (a working RevenueCat-hosted multi-step paywall that authorises the entitlement): not met. What exists is one hosted screen, drafted, attached to the right offering, with products that grant `pro_lite`. It is single-step because the connector can only make one screen; it is unpublished because it needs Terms and Privacy URLs; and no purchase has gone through it because the store side and the shell are not there. Each of those three has a named step in the table.

### Should be done before release

| # | What | Note |
| --- | --- | --- |
| S1 | Read aloud fetches its voice model from huggingface.co on first use | An offline-first app should bundle it or let the shell supply it (seam S8) |
| S2 | No automated tests of any kind | At minimum: `canUseCapability`, the DynDon solver, theme readability, ZIM import |
| S3 | GitHub's default branch is still `main`, eight commits behind `master` | Switch the default to `master` in repository settings, or people will clone the old app |
| S4 | The sister repository `rebots-online/enzime-v5` holds the old app | Sync it or retire it |
| S5 | Storage numbers on web come from the browser's quota, not the device | DynDon plans to that number. The shell must supply real free space (seam S3) |
| S6 | Accessibility has only had a contrast check | No screen reader pass, no large-font pass, no keyboard-only pass |
| S7 | Translucent and gradient backings were judged by eye only | About one text run in six; see `DESIGN.md` |
| S8 | Older docs in the repo root and `DOCS/` are out of date | Listed above |
| S9 | Server variables for billing are unset | `REVENUECAT_WEB_PUBLIC_KEY`, `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH`, `ENZIME_ENTITLEMENT_ED25519_PRIVATE_KEY`; only needed for web and desktop purchases |
| S10 | The web code still calls browser APIs inline | `src/platform/ports.ts` is the contract; moving the web code behind it makes the Android work a matter of supplying one object |

### Designed, not built

These exist in the prototype only. None is needed for a first release of the reader.

- Drills and the reward loop (sounds, effects, streaks)
- Natally as host
- The three-step in-app Field Kit flow
- Earthquake alerts and drills (phase 2 by decision)
- Links between passages across books; the assistant as a guide to synthesis

## Suggested order

```
 B4 content review ─────────────────────────────────┐ (can start today, in parallel)
 B1 + B2 seams in the shell: S12, S2, S3, S5, S6 ───┤
 B3 store side: Play products → key → SDK → paywall ┤
                                                    ▼
                         B5 real phone: read, shrink, buy, airplane mode, restore
                                                    ▼
                               closed test on Play → public
```

## How to re-run the checks

```
npm install
npx tsc --noEmit
npx vite build
NODE_ENV=production PORT=4173 npx tsx server.ts     # serves the build with the catalogue API
```

The theme check is a Playwright script that visits each route (by dispatching a `popstate` event with `state.enzimeRoute`), applies each theme and mode with `resolveThemeById` and `applyThemeToDocument`, and measures every text run. It is not in the repository; adding it as a test is part of S2.
