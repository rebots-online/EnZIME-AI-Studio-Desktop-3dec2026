# Configuration and what is not in git

All app configuration lives in one place, `.env`, read the same way by every build step
(Vite, `src-tauri/build.rs`, Gradle, `scripts/release.py`, `scripts/update-version.sh`):

1. the process environment (CI variables and secrets),
2. the private `.env` beside `.env.example` (git-ignored; holds pointers and local overrides),
3. the secrets files that `*_CREDENTIALS` keys point to in the private Admin-Manual repository,
4. the edition file `.env.<APP_EDITION>`, tracked in git, when `APP_EDITION` is set,
5. the committed public defaults in `.env.example`.

`.env.example` documents every key. A key with nothing after `=` has no value yet, and the
build leaves out whatever uses it. Key names carry no product name, so the same set serves
every app (same convention as SanctissiMissa: `VITE_APP_*`, `VITE_REVENUECAT_*`).

## Identity for this release

| Key | Value |
| --- | --- |
| `VITE_APP_NAME` | EnZIME: Prepper Edition |
| `VITE_APP_NAMESPACE` | `mba.robin.enzimeprepperslite`, the same on every platform. The lite edition, without the chatbot; `mba.robin.enzimepreppers` is kept for the chatbot edition. Replaces `mba.robin.enzime-preppers-lite` and `mba.robin.enzime_preppers_lite` (22 December 2026, never uploaded to a store): ids carry no hyphens or underscores. The Android code package stays `mba.robin.enzime`; it is internal and not the installed id |
| `APP_ANDROID_SIGNING_CERT_SHA256` | Fingerprint of the one shared Android signing certificate; the release workflow refuses any other |
| `VITE_APP_COPYRIGHT` | Copyright ©2026 Robin L. M. Cheung, MBA. All Rights Reserved. |
| `VITE_APP_THEME_COLOR` | `#12211d` (pine, from the brand sheet): browser bar, install splash, Android icon background |

The Kotlin code package and Tauri's internal identifier stay `mba.robin.enzime`; the
installable Android application id, desktop identifier, names and titles come from `.env`.

## Editions

One tree builds both. Lite is `.env.example` as it stands. `APP_EDITION=chatbot` puts `.env.chatbot` on top of it: the
id `mba.robin.enzimepreppers`, the two assistant switches and the on-device model list. The build stops with a clear
error when `APP_EDITION` names a file that is not there. `VITE_ENABLE_SYNTHESIS_CHATBOT` is settled at build time, so
the lite bundle holds no assistant screen, engine or model code.

## Keys without a value yet

| Key | What it is for | Where the value comes from | Platforms |
| --- | --- | --- | --- |
| `APP_CREDENTIALS` | Pointer to this app's secrets file in the Admin-Manual | Admin-Manual path, e.g. `~/Admin-Manual/CREDENTIALS/<app>/client-build.env` | All builds that need a secret |
| `VITE_APP_URL` | Marketing site link | The site being built for the Prepper Edition | All |
| `VITE_APP_SUPPORT_URL` | Support page link | Robin | All |
| `VITE_APP_SUPPORT_EMAIL` | Support email | Robin | All |
| `VITE_APP_PRIVACY_URL` | Privacy policy link; Google Play requires one | Robin / the site | All; required for Play |
| `VITE_APP_TERMS_URL` | Terms of use link | Robin / the site | All |
| `VITE_REVENUECAT_ANDROID_PUBLIC_KEY` | Play purchases | RevenueCat Play app for `mba.robin.enzimeprepperslite` (create once the Play Console app exists) | Android |
| `VITE_REVENUECAT_PUBLIC_KEY` | Web purchases | RevenueCat Web Billing app (needs Stripe connected) | Web |
| `REVENUECAT_PROJECT_ID` | Provisioning script target | RevenueCat project that will hold this app | Build host |
| `REVENUECAT_SECRET_KEY`, `REVENUECAT_V2_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_WEBHOOK_SIGNING_SECRET` | Server-side checks, provisioning, webhooks (secrets) | Admin-Manual via `APP_CREDENTIALS` | Web server, build host |
| `APP_PRICE_PRO_LITE_MONTHLY_CAD`, `…_ANNUAL_CAD`, `…_LIFETIME_CAD` | Price targets the provisioning script compares with the store | Robin | Build host |
| `APP_BILLING_URL`, `APP_ENTITLEMENT_KEY_ID`, `APP_ENTITLEMENT_PUBKEY` | Desktop licence service for purchases | The licence service deployment | Windows, Linux |
| `APP_ENTITLEMENT_ED25519_PRIVATE_KEY` | Licence signing key (secret) | Admin-Manual via `APP_CREDENTIALS` | Licence server |
| `APP_GA_MEASUREMENT_ID`, `APP_GA_API_SECRET` | Analytics (secret for the API secret) | Google Analytics; Admin-Manual | All (optional) |
| `VITE_COMMUNITY_PORTAL_URL` | Feature switched off for this release | — | — |

Chatbot edition only. Without these, online answers and purchases are off and the assistant shows the matching passages
word for word:

| Key | What it is for | Where the value comes from | Platforms |
| --- | --- | --- | --- |
| `VITE_APP_API_URL` | Address of our service (`server.ts`), which issues the AI keys | Where the service is deployed | Android, Windows, Linux; the web uses its own address |
| `APP_HOSTED_AI_PROVIDER` | `openrouter` or `venice` | Robin | Service |
| `APP_HOSTED_AI_MODEL` | Model every issued key is used with | The provider's model list | Service |
| `OPENROUTER_MANAGEMENT_KEY` or `VENICE_ADMIN_KEY` | Makes and stops customers' keys (secret) | The provider's account; Admin-Manual via `APP_CREDENTIALS` | Service |
| `REVENUECAT_PROJECT_ID`, `REVENUECAT_V2_SECRET_KEY` | What each customer paid (secret) | RevenueCat; Admin-Manual via `APP_CREDENTIALS` | Service |
| `APP_SERVER_DATA_DIR` | Folder for the ledger of keys and spending; must survive restarts and be backed up | The service's host | Service |
| `VITE_REVENUECAT_CREDITS_LINK`, `VITE_REVENUECAT_LOCAL_AI_LINK` | RevenueCat purchase pages; the app adds the customer's id | RevenueCat Web Purchase Links | Windows, Linux, web |
| `VITE_REVENUECAT_ANDROID_PUBLIC_KEY` | Play purchases for `mba.robin.enzimepreppers` | RevenueCat Play app for that id | Android |

Set and ready to change: `APP_HOSTED_AI_SPEND_SHARE` (0.40 of each payment), `APP_HOSTED_AI_KEY_TTL_HOURS` (24),
`VITE_LOCAL_AI_MODELS` (`release date|name|repository|file`, newest first; a file must stay under 2 GB),
`APP_MODEL_BASE_URL`, `REVENUECAT_OFFERING_CREDITS`, `REVENUECAT_OFFERING_LOCAL_AI`,
`REVENUECAT_ENTITLEMENT_LOCAL_AI_UPDATES`.

Page access: `VITE_ASSISTANT_PAGE_ACCESS` says what the assistant may do to the page the reader has open: `off` (lite),
`read`, `limited` (the chatbot edition: writes only inside `VITE_ASSISTANT_PAGE_WRITE_SET`, by default the
`[data-assistant-slot]` place under each article) or `full` (any element). Scripts and event handlers are removed at
every level; `limited` also drops anything that loads from the network.

`APP_SHARED_STORAGE_ROOT`, `APP_SHARED_STORAGE_ROOT_ANDROID` and `APP_SHARED_SDCARD_ROOT`
are empty on purpose: the platform defaults apply.

## What git leaves out, and how to rebuild it

| Ignored | Needed to build? | How to get it |
| --- | --- | --- |
| `.env` | No (defaults are in `.env.example`) | Copy `.env.example` to `.env` and set `APP_CREDENTIALS` and any overrides |
| Android upload keystore and passwords | Yes, for a signed Android release | Admin-Manual `CREDENTIALS/PlayStore/` (`production.keystore`, `signing.env` / `keystore.properties`); CI uses the `ANDROID_KEYSTORE_*` / `ANDROID_KEY_*` repository secrets made from them |
| `signing/build-credentials.json`, `keystore.properties`, `key.properties` | Legacy signing inputs | Same Admin-Manual folder |
| `node_modules/`, `target/`, `dist-web/`, `build/`, Gradle `build/`, `.gradle`, `.cxx` | No | Made by `pnpm install`, Cargo, Vite and Gradle during `./build_all.sh` |
| `src-tauri/gen/android/local.properties` | No | Written by Android Studio / the Tauri CLI with the local SDK path |
| `src-tauri/gen/android/app/tauri.properties`, `tauri.build.gradle.kts`, `proguard-tauri.pro`, `src/main/**/generated`, `jniLibs/**/*.so`, `assets/tauri.conf.json`, `/.tauri`, `/tauri.settings.gradle` | No | Generated by `tauri android build` |
| `dist/v*/*-android-arm64-release.aab`, `…-arm64-release.apk`, `…-android-native-debug-symbols.zip`, `…-linux-release.AppImage` | No (can pass GitHub's 100 MiB limit) | Downloadable from the version's GitHub release; rebuild with `./build_all.sh --platform android` or `--platform linux`; name, size and SHA-256 are in the build manifest |
| Read-aloud voice (Kokoro-82M, ~100 MB) | No (downloaded at run time) | Fetched once into shared storage `mba.robin/models/` and reused by every app |

## The shared folder

Desktop and Android keep these in the shared folder named by `APP_STORAGE_NAMESPACE` (`mba.robin`), so every one of
our apps on the device uses one copy. On Android it is `/storage/emulated/0/mba.robin`; on Linux it sits beside the
app-data folder; on Windows it is `%LOCALAPPDATA%\mba.robin` (the Roaming copy is still read).

| What | Where under the shared folder | Format |
| --- | --- | --- |
| Read-aloud voice and other models | `models/sha256/<digest>/`, index `models/hf/<owner>__<repo>.json` | Files as published, checked by SHA-256 |
| Imported and cut-to-size books | `zim/<file>.zim` | ZIM; a different book under a taken name is refused, never overwritten |
| Notes, highlights, sketches, photos, voice notes | `annotations/notes/<note id>.json` | `mba.robin.annotations.note.v1`: `{format, originApp, savedAt, deleted?, note}`, where `note` is the `mba.robin.annotations.v1` AnchoredNote; the later `savedAt` wins; deleting writes `deleted: true` |
| Catalogue downloads | Managed by the download service in the same roots | ZIM |

Every write goes to a temporary file, is flushed and renamed into place, so a crash or a second app never leaves half a
file. Credentials, purchase state and analytics stay in the app's private settings. An earlier version's private books and
notes are copied over and checked; the private copies are kept. The web version cannot share files with other apps and
keeps everything in the browser.


### Organization-wide model interoperability (2026-12-22)

The existing `models/sha256/<digest>/<basename>`, `meta.json`, `.complete`, and `models/hf/<owner>__<repo>.json` layouts are the common organization contract, not an EnZIME-specific API. See [Admin-Manual shared model registry](https://github.com/rebots-online/Admin-Manual/blob/master/DOCS/TOOLING_CONVENTIONS/shared-model-registry.md) for the cross-app integration recipe. SanctissiMissa uses the same base format and adds a pinned file-manifest consumer (`{repo,path,sha256,byteLength}`) for verified offline resolution, including a granted Android SAF tree and supported browser directory. No change to existing content-index schema or already-downloaded files. Installed compatible models can coexist with additional choices; engine metadata and runtime availability remain independent of registry identity. Shared scope and real cross-app reuse must be verified per platform; origin-local browser fallback is not universal storage. EnZIME's existing `shared_model_ensure` currently identifies files by repository name/path and index; stronger exact manifest validation and catalog selection are the common integration direction, not a claim of additional EnZIME implementation in this documentation commit.
