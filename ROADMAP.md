# EnZIME — Product Roadmap & Complete RevenueCat Integration Guide (For Engineers & AI Agents)

> **Copyright © 2026 Robin L. M. Cheung, MBA. All Rights Reserved.**  
> **Target Git Remote / Branch:** Always push & integrate against **`origin/master`** (never `main`).  
> **Operating Principle:** 100% Offline-First, Zero Mandatory Login, Zero-Subsidy Unit Economics (no subsidized free trials or unrecovered cloud inference spend), Day-31 Offline Guarantee.

---

## EnZIME’s #1 selling point — personal knowledge that evolves offline

Full EnZIME and the appliance are designed to turn reference material and personal observations into a working guide that reflects the reader’s circumstances. Local LLM inference brings the evidence together. The reader can correct the synthesis, keep the result and let less useful detail atrophy through DynDon.

The flagship demonstration is the offline pump-repair exercise in [K01–K04](./CHECKLIST.md#flagship-acceptance--adapt-a-field-guide-offline). Show what happens when a premise changes and when the original catalogue is no longer on the device. Claim the complete workflow once those checks pass on the advertised target.

Lite alone excludes local LLM inference. Its hosted integration starts immediately after beta upload.

## 1. Documentation & Architecture Map

| Document | Scope |
| :--- | :--- |
| `README.md` | Project overview, setup, run commands, directory layout, and `origin/master` git rules |
| `ROADMAP.md` *(this file)* | Phased release roadmap + **authoritative RevenueCat entity relationships, connection architecture, and purchase/webhook/lease flows** for assisting agents |
| `revenuecat-blueprint.json` | Declarative source of truth for RevenueCat apps, entitlements, products, offerings, packages, and webhook events |
| `DOCS/ARCHITECTURE.md` | EnZIME v5 system architecture & `EnZIME-v4` Rust/Tauri reuse map |
| `DOCS/ZIM_AUTHORING_AND_PAYWALL_SPEC.md` | All 14 paywall placements, ZIM WYSIWYG editor plan, Web/PDF-to-ZIM ingestion pipeline, derivative/de novo ZIM licensing matrix, integrated EnZIME Creator Library monetization, hidden community portal, and LoRa/Helium overview |
| `DOCS/RESEARCH_INFERENCE_AND_MODELS.md` | Deep research & benchmark workspace for offline models (Qwen4, Gemma, Llama), runners (`llama.cpp`/`wllama3`, `atomic-chat`, `Unsloth`, `Strata`, LiteRT-LM), TurboQuant, MTP, Qwen4 n-gram tables, and mobile NPU/GPU acceleration |
| `DOCS/RESEARCH_ENZIME_APPLIANCE.md` | Deep research & BOM workspace for the EnZIME Off-Grid Appliance (Pietra sourcing, MediaTek Genio/Filogic, AOSP/OpenWrt/Linux, Wi-Fi captive-portal ZIM server, LoRa Mesh + Helium gateway) |

---

## 2. Complete RevenueCat Architecture, Relationships & Purchase Flows (Agent Reference)

This section documents **every entity, relationship, environment variable, API endpoint, SDK call, webhook handler, and cryptographic offline lease flow** in EnZIME so any assisting agent or engineer can extend billing, add new offerings (e.g., `pro_author` or `creator_packs`), wire Android Google Play Billing, or debug live transactions safely.

### 2.1 Entity Relationship Diagram (RevenueCat Project Graph)

```text
RevenueCat Project (REVENUECAT_PROJECT_ID) — "EnZIME — Offline Knowledge Workspace" (org: mba.robin)
│
├── Apps (Cross-Platform Shared Subscriber Pool via single `appUserId`)
│   ├── App 1: "EnZIME Web Billing" (type: rc_billing)
│   │   └─ Browser SDK Key: REVENUECAT_WEB_PUBLIC_KEY (rcb_... live | rcb_sb_... / test_... sandbox)
│   │      Checkout Processor: Stripe / Paddle via @revenuecat/purchases-js
│   └── App 2: "EnZIME Android" (type: play_store, packageName: mba.robin.enzime)
│       └─ Native SDK Key: Google Play RevenueCat public key (goog_...) in Tauri Android Kotlin plugin
│
├── Entitlements (What Capabilities a User Unlocks)
│   ├── `pro_lite` ("Pro-Prepper Pro Lite")
│   │   └─ Attached Products:
│   │       ├── `pro_prepper_lite_annual`    (subscription, P1Y, $44.99 reference)
│   │       ├── `pro_prepper_lite_monthly`   (subscription, P1M, $4.99 reference)
│   │       └── `pro_prepper_lite_lifetime`  (one_time, non-renewing, $99.99 reference)
│   ├── `pro_plus_local_ai` ("Pro + On-Device Offline AI") [Post-v1.0 Add-On]
│   ├── `pro_author` [Planned Phase 2: WYSIWYG ZIM Editor + Web/PDF Ingestion Studio]
│   └── `creator_pack_<slug>` [Planned Phase 2: Paid User-Generated EnZIME Library ZIMs]
│
├── Consumable Products (Zero Entitlement — Credited to Prepaid Balance Ledger)
│   ├── `enzime_ai_credits_5`   (consumable, $5.00  -> +500 cents)
│   └── `enzime_ai_credits_20`  (consumable, $20.00 -> +2000 cents)
│
└── Offerings & Packages (What the Paywall Presents)
    ├── Offering: `default` (is_current: true) — "EnZIME Pro-Prepper Standard Paywall"
    │   ├── Optional RevenueCat Dashboard Paywall (`offering.hasPaywall === true`) -> `presentPaywall()`
    │   ├── Package `$rc_annual`   -> `pro_prepper_lite_annual`
    │   ├── Package `$rc_monthly`  -> `pro_prepper_lite_monthly`
    │   └── Package `$rc_lifetime` -> `pro_prepper_lite_lifetime`
    ├── Offering: `ai_credits` (is_current: false) — "Prepaid Cost-Plus Hosted AI Credits"
    │   ├── Package `credits_5`    -> `enzime_ai_credits_5`
    │   └── Package `credits_20`   -> `enzime_ai_credits_20`
    └── [Planned] Offerings: `pro_author`, `creator_packs`
```

### 2.2 Codebase Touchpoint Map (Exact Files & Responsibilities)

| Layer | File Path | Exact Responsibilities |
| :--- | :--- | :--- |
| **Blueprint Schema** | `revenuecat-blueprint.json` | Canonical definition of apps, entitlements, products, offerings, packages, and webhook events |
| **Provisioning CLI** | `scripts/provision-revenuecat.mjs` (`npm run revenuecat:provision`) | Idempotent RevenueCat REST **API v2** provisioner (`REVENUECAT_V2_SECRET_KEY` + `REVENUECAT_PROJECT_ID`). Creates entitlements, offerings, packages, sets `default` as current, and attaches products by `store_identifier`. |
| **Server Billing Router** | `src/server/revenuecat.ts` (mounted at `/api/billing` in `server.ts`) | Exposes 4 endpoints: `GET /api/billing/config`, `POST /api/billing/sync`, `POST /api/billing/webhook`, `POST /api/billing/verify-lease`. Holds server-only secrets, calls RevenueCat REST v1, verifies webhooks, and signs **Ed25519 30-day offline leases**. |
| **Client Billing SDK Wrapper** | `src/lib/revenuecat.ts` | Lazy-loads `@revenuecat/purchases-js`, fetches `/api/billing/config`, configures `Purchases`, loads `default` + `ai_credits` offerings, executes `purchase()`, `presentPaywall()`, `changeUser()`, `trackCustomPaywallImpression()`, and calls `POST /api/billing/sync`. |
| **App State & Capability Gating** | `src/context/EnzimeContext.tsx` | Persists `EntitlementState` + `OfflineEntitlementLease` in IndexedDB (`enzime_state_v1`), enforces `canUseCapability(...)` & Day-31 offline guarantee, manages `openUpgradeModal(reason, { placement, focusTab, preferredPackageId })`, and runs `purchaseBillingPackage` / `launchNativePaywall` / `linkBillingAccountId` / `restorePurchases`. |
| **Paywall UI** | `src/components/UpgradeModal.tsx` | 2-tab contextual paywall (`Pro-Prepper Pro Lite` vs `Lifetime & Add-Ons`), highlights the exact triggered capability, includes inline optional **Account ID / Email linking** (offline-first, no Firebase login), renders native RevenueCat Dashboard Paywall trigger when attached, and executes live or preview checkout. |

### 2.3 Environment Variables & Strict Security Boundaries

| Variable | Exposure | Validation / Guardrail in `src/server/revenuecat.ts` |
| :--- | :--- | :--- |
| `REVENUECAT_WEB_PUBLIC_KEY` | **Public** (returned by `GET /api/billing/config`) | Regex-gated by `PUBLIC_WEB_KEY_RE` (`/^(rcb_\|rcb_sb_\|strp_\|pddl_\|test_)[a-zA-Z0-9_-]{8,128}$/`). **Explicitly blocks `sk_` and `dk_`** so server secrets can never leak to browsers. |
| `REVENUECAT_SECRET_KEY` | **Server-Only Secret** | Used exclusively by `POST /api/billing/sync` to call `GET https://api.revenuecat.com/v1/subscribers/:appUserId` with `Authorization: Bearer <key>`. Never serialized to clients. |
| `REVENUECAT_WEBHOOK_AUTH` | **Server-Only Secret** | Required fail-closed `Authorization` header check on `POST /api/billing/webhook` (timing-safe SHA-256 comparison; accepts bare token or `Bearer <token>`). Webhook returns `503` if unset. |
| `REVENUECAT_WEBHOOK_SIGNING_SECRET` | **Server-Only Secret** *(Optional)* | Verifies `X-RevenueCat-Webhook-Signature` (`t=<unix>,v1=<hmac_sha256_hex>`) against raw request bytes with a strict **300-second replay window**. |
| `APP_ENTITLEMENT_ED25519_PRIVATE_KEY` | **Server-Only Secret** *(Recommended in prod)* | PEM-encoded Ed25519 private key used to sign 30-day offline leases (`enzime.entitlement.v1`). Falls back to an ephemeral in-memory keypair in dev if unset (note: persistent production deployments MUST set a fixed key so leases verify across server restarts). |
| `REVENUECAT_ENTITLEMENT_PRO_LITE` / `REVENUECAT_ENTITLEMENT_LOCAL_AI` / `REVENUECAT_OFFERING_ID` | Config | Defaults: `pro_lite`, `pro_plus_local_ai`, `default`. |
| `REVENUECAT_PROJECT_ID` + `REVENUECAT_V2_SECRET_KEY` | CLI-Only Secret | Used only when running `npm run revenuecat:provision` (never read by runtime server). |

### 2.4 End-to-End Connection & Purchase Flows

#### Flow A: App Boot & Runtime Config Hydration
1. `EnzimeContext` loads persisted `EntitlementState` from IndexedDB (`appUserId` defaults to `enzime_local_<uuid>`, zero login required).
2. `fetchBillingRuntimeConfig()` calls `GET /api/billing/config`.
3. Server responds with `{ mode: 'live' | 'preview', webBillingEnabled, webPublicApiKey, serverVerificationEnabled, webhookConfigured, entitlementIds, offeringId, leasePublicKeySpkiB64 }`.
4. If `webPublicApiKey` is present, `loadBillingOfferings(appUserId)` lazily imports `@revenuecat/purchases-js`, calls `Purchases.configure({ apiKey, appUserId })`, and calls `instance.getOfferings()` to hydrate both `offerings.all[offeringId]` (ranked Annual → Monthly → Lifetime) and `offerings.all['ai_credits']`.
5. If keys are not yet configured (`mode: 'preview'`), EnZIME cleanly falls back to `PREVIEW_FALLBACK_PACKAGES` and `PREVIEW_AI_CREDIT_PACKAGES` without breaking UI or offline functionality.

#### Flow B: Custom Paywall & Direct Web Billing Checkout (`UpgradeModal` -> `purchaseBillingPackage`)
```text
User taps any of 14 upsell/cross-sell triggers
   │
   ▼
openUpgradeModal(reason, { placement, focusTab, preferredPackageId })
   │ -> trackCustomPaywallShown(appUserId, offering, `enzime_${placement}`)
   ▼
[Optional] User enters Email / Cross-Device Account ID inline & clicks "Link"
   │ -> identifyRevenueCatUser(newId) -> Purchases.changeUser(newId) + POST /api/billing/sync
   ▼
User clicks "Continue to Checkout" on selected package ($rc_annual | $rc_monthly | $rc_lifetime | credits_*)
   │
   ▼
executeRevenueCatPurchase({ appUserId, pkg, customerEmail })
   ├─► 1. @revenuecat/purchases-js -> instance.purchase({ rcPackage, customerEmail })
   │      (Stripe / Paddle hosted Web Billing checkout modal)
   ├─► 2. Maps immediate SDK `CustomerInfo` -> `mapCustomerInfoToResult()`
   └─► 3. Calls `POST /api/billing/sync` `{ appUserId }`
            │
            ▼
      Server calls `GET https://api.revenuecat.com/v1/subscribers/:appUserId` (Bearer REVENUECAT_SECRET_KEY)
            ├─► Resolves highest active entitlement (`pro_plus_local_ai` > `pro_lite` > `free`)
            ├─► Reconciles consumable credits from `non_subscriptions` + `webhookLedger`
            ├─► Mints `SignedEntitlementLeasePayload` (`schema: 'enzime.entitlement.v1'`, `graceExpiresAtIso = now + 30 days`)
            └─► Signs JSON payload with Ed25519 private key -> returns `{ subscriber, lease }`
   │
   ▼
Client persists updated `EntitlementState` + `offlineLease` to IndexedDB -> Pro capabilities unlock immediately!
```

#### Flow C: RevenueCat Dashboard Hosted Paywall (`launchNativePaywall`)
- When a RevenueCat Dashboard Paywall is attached to the active offering (`offering.hasPaywall === true`), `UpgradeModal` renders an **"Open RevenueCat Paywall"** action.
- Calling `presentRevenueCatPaywall({ appUserId, offering, customerEmail })` invokes `instance.presentPaywall(...)`, then runs the exact same `POST /api/billing/sync` Ed25519 lease minting step on completion.
- Error code `1` (`UserCancelledError`) is handled gracefully as a non-error cancellation.

#### Flow D: Server Webhook Lifecycle (`POST /api/billing/webhook`)
1. **Fail-Closed Auth:** Checks `REVENUECAT_WEBHOOK_AUTH` (returns `503` if unconfigured, `401` on mismatch).
2. **Optional HMAC Check:** If `REVENUECAT_WEBHOOK_SIGNING_SECRET` is set, validates `X-RevenueCat-Webhook-Signature` (`t=...,v1=...`) against `req.rawBody` within ±300 seconds.
3. **Idempotency:** Deduplicates by `event.id` in `processedWebhookEventIds` (FIFO cap `5000`). `TEST` events return `200 OK` immediately.
4. **Alias Fan-Out:** Updates `webhookLedger` for `event.app_user_id`, `event.original_app_user_id`, and up to 12 `event.aliases` so linked anonymous→email users stay synchronized.
5. **Event State Machine:**
   - `INITIAL_PURCHASE` / `RENEWAL` / `UNCANCELLATION` / `PRODUCT_CHANGE` → sets tier (`pro_plus_local_ai` or `pro_lite`), `willRenew = true`.
   - `CANCELLATION` / `BILLING_ISSUE` → `willRenew = false` (retains access until `expiration_at_ms`).
   - `EXPIRATION` → downgrades to `tier = 'free'`, `willRenew = false`.
   - `NON_RENEWING_PURCHASE` → if `product_id` matches `CREDIT_PACK_CENTS_BY_PRODUCT` (`enzime_ai_credits_5`: +500¢, `enzime_ai_credits_20`: +2000¢), increments `hostedAiCreditsCents`; otherwise if `entitlement_ids` present (e.g., `pro_prepper_lite_lifetime`), activates lifetime tier.
6. **Production Persistence Note for Assisting Agents:** `webhookLedger` and `processedWebhookEventIds` are currently in-memory `Map`/`Set` in `src/server/revenuecat.ts`. Before scaling across multiple Cloud Run replicas, back `webhookLedger` + `processedWebhookEventIds` with durable storage (e.g., SQLite volume or PostgreSQL/Redis) while keeping `GET api.revenuecat.com/v1/subscribers/:id` as the live source of truth on `/api/billing/sync`.

#### Flow E: Offline Grace Lease & Day-31 Enforcement (`canUseCapability`)
- Every signed lease carries `graceExpiresAtIso` (`issuedAt + 30 days`) and can be verified via `POST /api/billing/verify-lease` (or locally using `leasePublicKeySpkiB64`).
- **Always Unlocked (Free Forever & Day-31 Offline):**
  - `read_offline` (all downloaded & DynDon-resized ZIMs)
  - `plain_note` (text highlights & passage-anchored notes)
  - `edit_note` (editing existing notes)
  - `export_notes` (JSON workspace backup export)
- **Pro-Gated Capabilities (Unlocked during Active Pro + 30-Day Offline Lease; Paused on Day 31 until Online Re-Verify):**
  - `dyndon` (on-device binary repacking, stitching, custom excerpts)
  - `rich_annotation` (voice, sketch, photo, video notes beyond the 3-note local taste-test on non-starter archives; starter pack allows unlimited local testing)
  - `pro_catalog` (curated `pro_lite` packs in EnZIME Library)
  - `pro_author` *(Phase 2)* (WYSIWYG ZIM Editor + Web/PDF-to-ZIM Ingestion Studio)
- **Zero-Subsidy Prepaid Capabilities:**
  - `hosted_synthesis` (disconnected in the initial Lite beta via `VITE_ENABLE_SYNTHESIS_CHATBOT="false"`; when enabled, requires positive `hostedAiCreditsCents`, bills `1.35×` upstream cost, returns HTTP 402 at `$0`).

#### Flow F: Android Native (Tauri v2 + Google Play Billing) Parity Checklist for Assisting Agents
1. In the Tauri Android Kotlin plugin (`mba.robin.enzime`), initialize the RevenueCat Android SDK with the **exact same `appUserId`** stored in EnZIME's local workspace (allowing users who linked an email/Account ID on Web to restore immediately on Android, and vice versa).
2. Configure identical product store IDs in Google Play Console matching `revenuecat-blueprint.json`:
   - `pro_prepper_lite_annual`, `pro_prepper_lite_monthly`, `pro_prepper_lite_lifetime` → mapped to `pro_lite`
   - `enzime_ai_credits_5`, `enzime_ai_credits_20` → consumables
3. After Play Billing purchase succeeds on Android, call `POST /api/billing/sync` (or sign via embedded Rust `crates/entitlement`) to refresh the 30-day Ed25519 `enzime.entitlement.v1` offline lease.

---

## 3. Phased Product & Engineering Roadmap

**First priority immediately after successful Lite beta upload · 2026-12-13** — Start hosted inference integration in the next **Lite** build (S11, CHK-08H), ahead of authoring, creator monetization and on-device inference. Keep the Lite beta disconnected with no chat or AI credit offers. The credit flows above describe the subsequent hosted work. Engineering starts while store review proceeds. Hosted inference is part of Lite. Local LLM inference is permanently reserved for higher editions.

### Phase 0 — Rapid-Response v1.0 GA (Ship Immediately — Zero Subsidy, Zero Ad Burn)
- [x] Offline-first ZIM v6 Reader (`AnZimmermanLib` parity), zero-copy multi-GB local `.zim` mounting, Kokoro-82M offline neural read-aloud
- [x] Live Pre-Download DynDon on-the-fly HTTP 206 Range cluster remapping (`49 GiB Wikipedia -> 3.45 MiB valid ZIM` in seconds)
- [x] On-device DynDon Uniform & Weighted-by-Topic binary repacker + anchor-surviving notes
- [x] RevenueCat Web Billing SDK + Server Sync + Webhook + Ed25519 30-day offline lease + 14 contextual upsell/cross-sell placements
- [x] ZIM Derivative License Remarking (`M/License`, `M/Attribution`, `M/DerivedFrom`) + De Novo Redistribution License clarifier
- [x] Hidden self-hosted User/Prepper Community Portal link (`VITE_ENABLE_COMMUNITY_PORTAL="false"`)
- [ ] **Immediate Launch Checklist:**
  - [ ] Populate production RevenueCat keys (`REVENUECAT_WEB_PUBLIC_KEY`, `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH`, `APP_ENTITLEMENT_ED25519_PRIVATE_KEY`) in Cloud Run / host secrets
  - [ ] Run `npm run revenuecat:provision` and configure webhook URL `https://<prod-host>/api/billing/webhook`
  - [ ] Publish Rapid-Response **California / Los Angeles Earthquake & Seismic Preparedness ZIM Pack** directly into EnZIME Library (CC BY-SA / Public Domain FEMA + USGS + Trauma Triage)
  - [ ] Package Android APK/AAB from `origin/master` with Play Billing plugin wired to `mba.robin.enzime`

### Phase 1 — ZIM Authoring Studio, Universal Ingestion & Integrated Creator Monetization (v1.1)
- [ ] Implement **ZIM Rich Content Editor (WYSIWYG)** (`pro_author` RevenueCat offering) per `DOCS/ZIM_AUTHORING_AND_PAYWALL_SPEC.md §3`
- [ ] Implement **Universal Content-to-ZIM Ingestion** (Websites via Readability + bounded crawler, PDF via `pdfjs-dist`, DOCX/Markdown/EPUB → Create New ZIM or Insert/Merge into Existing ZIM with license compatibility check) per `§4`
- [ ] Launch **Integrated EnZIME Creator Distribution** directly inside the **EnZIME Library** tab (`creator_packs` offering + Stripe Connect Express 75/25 revenue share + automated license & SHA-256 preflight validator) per `§6`
- [ ] Persist server `webhookLedger` in durable DB (SQLite/PostgreSQL) for multi-instance Cloud Run high availability

### Phase 1b — Interactive-First Content (after launch, by decision 2026-12-22)
Launch does not wait for these. Media and interactive exercises are to be a headline selling point, shown on Home, in the Library, in the manual's first article and in the store description.
- [ ] Interactive-first authored ZIMs: every ZIM we write is designed as something to do (step-through, checklist, quiz, calculator), with plain text as the fallback. Starts with the household survival manual. Which exercise suits which content is not decided.
- [ ] Pictorials for every manual article that describes an action, animation first with stills for paper. Three exist; the rest are CHECKLIST PC-05.
- [ ] Drills and the reward loop (designed in the prototype, absent from the app; see `DOCS/HANDOFF.md`).
- [ ] Assistant answers are interactive, not plain text (chatbot edition). `src/chat/quiz.ts` is the start.
- [ ] A setting for how the assistant presents new content: interactive exhibit (default), lecture, or programmed learning (small steps, each followed by a question that decides the next step). Where the setting lives is not decided.
- [ ] Printing an animation or video we did not author, by having a model pick the stills. Parked.
- Proposed architecture for the three rows below, with diagrams and an AST: `DOCS/ARCHITECTURE_KNOWLEDGE_LAYER.md` (2026-12-24; not in force until adopted after launch). The same architecture as a brAInstormer board is `DOCS/boards/knowledge-layer.brainstormer.json`. Owner, 2026-12-24: the board is to be both the picture and the working architecture, with modules filled in with code "like a christmas tree adorned in code modules"; the thinkspace canvas is brAInstormer embedded; useful features of its predecessors (excallmdraw, tl;justdraw and others) are to be picked back up. What brAInstormer lacks for this is listed in section 10 of that document.
- [ ] **ZIMs that carry their own search index** (asked for 2026-12-22): besides its articles, a ZIM we author can hold an embedding for each passage and a set of graph triples (subject, relation, object) drawn from its text, so the assistant can find and connect passages without building an index on the device. Passages are already keyed by a stable anchor in `src/lib/storageDb.ts`, which gives the embeddings and triples something to point at. What they add, in the owner's words: vectors "can surface latent relations or parallel/analogous implementations otherwise hidden", for example a "related passages" list that links passages in different articles or different ZIMs that share a principle but no wording. For full EnZIME (the edition after the Prepper Edition, aimed at researchers, students and academics) the owner names this a key selling point: finding related and analogous work across a whole library that no keyword search would connect. Decided 2026-12-22: this is optional. A ZIM without embeddings or triples opens and works exactly as now, the app uses them only when they are present and match a model it has, and nothing in a release depends on them. Storage (owner, 2026-12-22): either or both. They can sit in sidecar files beside the ZIM or as entries inside it, and the author chooses which in the creator studio. The ZIM format allows this: every entry has its own type and a one-letter namespace, so entries that are not articles are legal and other readers skip them. Our own writer (`buildZimBinary`) writes only metadata and HTML articles today and would need to accept other entry types. The creator studio (owner: "think Inkscape, but for thinkspaces") is a WYSIWYG editor for building these, and belongs with Phase 1's ZIM Authoring Studio. Owner, 2026-12-24: the self-contained form is not only for ZIMs we originate. Because EnZIME is a ZIM editor and creator studio, it can take in a ZIM from elsewhere (for example a reduced-size Wikipedia), rewrite it with embeddings from one or several models and a graph inside, and the user can later beef it up or edit it further. Rewriting makes a new file, so it no longer matches the original's checksum, and a third-party ZIM's licence terms for modified copies apply. Not decided: the entry and sidecar formats and naming, which one wins when both exist, which embedding model (candidates are in `DOCS/RESEARCH_INFERENCE_AND_MODELS.md`), how a ZIM built with one model is read by an app using another, and whether DynDon resizing keeps them in step.
- [ ] **Knowledge Pysanky 6-DOF navigator, fed by those embeddings and triples** (asked for 2026-12-22): a space the person flies through in which each passage or concept is a node, and the distance and direction between nodes reflect how closely the embeddings relate them, so the strength of a latent relation can be seen and judged, not only listed. The name is deliberate (owner, 2026-12-22): the pysanky egg launcher, with its targeting reticle and overcharge glitch, is an Easter egg that is the navigator's personality and its signature, so it is kept as a central part and not treated as decoration. The mockup and the owner's earlier notes are in `VENDORED/rebots-online/EnZIME-v4/VENDOR/knowledge-pysanky/` and `VENDORED/rebots-online/EnZIME-v4/DOCS/TODO-LEDGER.md`; the mockup places nodes at random today. Lineage (owner, 2026-12-22): the ThinkSpace Navigator (`thinkspace-navigatorv1107.tsx`, 2,742 lines) is the progenitor, and the Knowledge Pysanky (`knowledgepysanky-v102.tsx`, 1,203 lines) descends from it; the reticle and the glitching when overcharged are the parts to carry over faithfully. The one addition (owner, 2026-12-22): the heads-up display shows the quantitative relatedness figures, so the person reads how strongly the targeted node relates to where they are, in numbers, while flying. Idea to test, the owner's "semantic parallax" (2026-12-22): any one view is only a shadow of the higher-dimensional space and distorts true distances, but how the shadows shift as the viewpoint or the projection changes may reveal the real distances, the way parallax gives depth, and may resolve more than any single view shows. The owner's own statement of it: "it's just the tension using intersecting vectors from the embedding". That is, one embedding is enough: a concept is fixed by where the lines from several other concepts cross, as a position is fixed by several bearings, and the crossing can be finer than any single distance reading. Unproven; needs an experiment before anything is built on it. Not decided: how many-dimensional vectors are laid out in a space a person can fly through without misrepresenting distances, and the open points in that ledger. Already decided there (2026-11-10): the navigator is one of two viewer modes for ZIM content, switched by a toggle, shown beside the reader or inset in a small window; and it should fly like a spaceship, with the wheel as forward thrust.
- [ ] **Improvise mode** for the assistant (chatbot edition; working name, asked for 2026-12-22 as a "MacGyver mode"): the person photographs or lists what they have to hand, and an on-device multimodal model (a Gemma or Qwen vision build) suggests how to make or fix what they need from it, drawing on the installed ZIMs. Intended experience, in the owner's words: "point your camera and slowly scan the room, bounding boxes appear and instructions how to use only a gourd, an old bic lighter, ...". So: a live camera scan that boxes and names the objects it sees, a list of found items the person can correct, then step-by-step instructions that use only those items. Prior work: the owner's earlier "find my sh*" project experimented with the room scan and object boxes, and may need updating; its location is not recorded here. Not decided: the shipped name ("MacGyver" is a registered trademark, and a respelling does not get round that), which model, and how unsafe suggestions are kept out.

### Phase 2 — Community Launch, Off-Grid Mesh & On-Device AI Add-On (v1.2, higher edition only)
- [ ] Launch self-hosted User/Prepper Community Portal and flip `VITE_ENABLE_COMMUNITY_PORTAL="true"`
- [ ] Implement **LoRa Mesh Support** (`VITE_ENABLE_LORA_MESH`): Web Bluetooth / Web Serial + Android BLE/USB bridge to Meshtastic / MeshCore radios for off-grid messenger/SMS routing and micro-ZIM emergency chunk transfer
- [ ] Implement **Helium IoT LoRaWAN Relay** (`VITE_ENABLE_HELIUM_RELAY`): encrypted emergency check-in / SOS-to-SMS gateway over surviving Helium hotspots
- [ ] Complete benchmark shootout in `DOCS/RESEARCH_INFERENCE_AND_MODELS.md` (Qwen4 + MTP + N-gram tables + TurboQuant + `llama.cpp` vs `atomic-chat` vs `Strata` vs LiteRT-LM on Qualcomm/MediaTek NPUs) and release **Pro + On-Device Offline AI** (`pro_plus_local_ai`)

### Phase 3 — Dedicated EnZIME Hardware Appliance (v2.0)
- [ ] Release zero-capex **EnZIME Appliance Software Image** (Linux ARM64 / OpenWrt / AOSP Kiosk mode) turning off-the-shelf routers & phones into local captive-portal Wi-Fi ZIM + LoRa Mesh servers
- [ ] Complete hardware sourcing & BOM validation in `DOCS/RESEARCH_ENZIME_APPLIANCE.md` (MediaTek Filogic/Genio vs RK3576, pre-certified Wi-Fi + SX1262 LoRa modules, Pietra turnkey enclosure & batch-funded pre-order launch)
