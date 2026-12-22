# Entitlements: plans, purchase and what each one opens

What can be bought, how a purchase becomes access inside the app, and how that access holds with no signal. Written against `master` and the RevenueCat project "EnZIME" as they stood on 2026-12-09.

## At a glance

1. One paid level is on sale: **Pro Lite**. It can be paid yearly, monthly or once.
2. Reading, written notes, editing notes and backing notes up are free and stay free. Nothing a person has made is ever taken away when a plan ends.
3. Google Play takes the money. RevenueCat records who is entitled. The app asks RevenueCat, then keeps a signed 30-day pass so Pro Lite works with no signal.
4. The catalogue, packages and a hosted paywall screen exist in RevenueCat. **No real purchase has been made or can be made yet**: the Play products do not exist in Play Console, RevenueCat has no Play service account key, and the Android shell does not call the RevenueCat SDK from this repository. The steps that close that gap are under "What is left".

```
 Person taps "See Pro Lite"
          │
          ▼
 ┌─────────────────────┐   Android shell present?      ┌──────────────────────────┐
 │ openUpgradeModal()  │──── yes ─────────────────────▶│ RevenueCat hosted paywall │
 │ (EnzimeContext)     │                               │ offering "default"        │
 └─────────┬───────────┘                               └─────────────┬────────────┘
           │ no (web / desktop)                                      │ Continue
           ▼                                                         ▼
 ┌─────────────────────┐                               ┌──────────────────────────┐
 │ App's own themed    │                               │ Google Play purchase      │
 │ dialog, same        │                               │ sheet                     │
 │ packages            │                               └─────────────┬────────────┘
 └─────────┬───────────┘                                             │ receipt
           │ web purchase (Web Billing, not set up)                  ▼
           └──────────────────────────────────────────▶┌──────────────────────────┐
                                                        │ RevenueCat: customer     │
                                                        │ gains entitlement        │
                                                        │ pro_lite                 │
                                                        └─────────────┬────────────┘
                                                                      │ sync
                                                                      ▼
                                                        ┌──────────────────────────┐
                                                        │ App stores tier +        │
                                                        │ signed 30-day pass       │
                                                        └─────────────┬────────────┘
                                                                      ▼
                                                        canUseCapability() opens
                                                        DynDon saves, unlimited
                                                        voice/sketch/photo notes,
                                                        Build a book
```

## The entitlements

| Identifier | Shown as | State | Opens |
| --- | --- | --- | --- |
| `pro_lite` | Pro Lite | On sale once the store side is finished | Saving a DynDon-shrunk book; voice, sketch and photo notes past the free five; Build a book from chosen topics |
| `pro_plus_local_ai` | On-device assistant | Chatbot edition. Exists in RevenueCat with no product attached | Everything in Pro Lite, and the on-device assistant: the version current on the day it was bought, for good |
| `local_ai_updates` | Updates for the on-device assistant | Chatbot edition. To be created in RevenueCat | Newer versions of the on-device assistant while the subscription runs |

### What each level can do

| Capability (`CapabilityKey`) | Free | Pro Lite |
| --- | --- | --- |
| `read_offline`: read any book, search, bookmarks | yes | yes |
| `plain_note`, `edit_note`: written notes and highlights | yes | yes |
| `export_notes`: back notes up to a file | yes | yes |
| `rich_annotation`: voice, sketch, photo notes | unlimited on the bundled book; 5 on other books | unlimited |
| DynDon planning (seeing what would fit) | yes | yes |
| `dyndon`: saving the shrunken book | no | yes |
| Build a book from chosen topics (save) | no | yes |

The rule lives in one function: `canUseCapability` in `src/context/EnzimeContext.tsx`. Screens never decide access themselves.

### The assistant (chatbot edition)

Not part of any plan, and there is no trial. `server.ts` reads what the customer paid from RevenueCat and answers two calls:

- `POST /api/ai/access`: credit bought and left, and what they hold of the on-device assistant.
- `POST /api/ai/key`: the customer's own OpenRouter or Venice key. Its limit is `APP_HOSTED_AI_SPEND_SHARE` of their
  payments less what they have spent. It ends after `APP_HOSTED_AI_KEY_TTL_HOURS`; the app then asks for the next one,
  limited to what is left. One key per customer is live at a time, a refund stops it, and a store test purchase buys
  nothing unless `APP_HOSTED_AI_ACCEPT_TEST_PURCHASES` is `true`.

The app sends questions straight to the provider with that key. No question passes through our service. The app keeps
the last answer about the on-device purchase, so a customer who has bought it needs no connection again.

Known limit: accounts have no password, so someone who knows the email a customer signed in with can use that customer's credit.

### When a plan ends

`isProActive` turns false. The four always-free capabilities carry on. Books already shrunk stay as they are, notes of every kind stay readable and editable, and only making further Pro Lite things stops.

## The catalogue in RevenueCat

Project **EnZIME** (`proj4170079b`). One project serves Android, desktop and web, because it is one app.

| Thing | Identifier | RevenueCat id | Note |
| --- | --- | --- | --- |
| App | EnZIME Android, package `mba.robin.enzime` | `app31c8ead410` | Play Store app. Service account key: **not set** |
| App | Test Store | `appf11d6c9662` | RevenueCat's built-in practice store. Not part of the release path |
| Entitlement | `pro_lite` | `entlc8272bf96e` | |
| Entitlement | `pro_plus_local_ai` | `entl61f628aa66` | no products |
| Offering | `default` (current) | `ofrngd56b0c19c8` | display name "Pro Lite" |
| Hosted paywall | attached to `default` | `pw86580c60c17542ea` | draft, **not published** |

### Packages and products

| Package | Play product (`productId:basePlanId`) | RevenueCat product id | Grants |
| --- | --- | --- | --- |
| `$rc_annual` | `pro_lite:annual` | `prod1c42471e7d` | `pro_lite` |
| `$rc_monthly` | `pro_lite:monthly` | `prodb6dd158fa7` | `pro_lite` |
| `$rc_lifetime` | `pro_lite_lifetime` (one-time) | `prode747913afc` | `pro_lite` |

The design is one Play subscription, `pro_lite`, with two base plans (`monthly`, `annual`), plus one one-time product. One subscription with two base plans lets a person move between monthly and yearly inside Play without buying twice.

The app reads packages by their identifiers (`$rc_annual`, `$rc_monthly`, `$rc_lifetime`) and access by entitlement identifier. It never looks at a product id, so the Play identifiers above can change without touching the app.

Each package also still carries its Test Store product from the project's creation. Those are served only to a build using the Test Store key.

### Prices

No price is set, and none is written into the app or this repository's catalogue file. The app shows whatever the store returns at the moment of sale. The amounts visible in the paywall preview image are RevenueCat's sample values for the Test Store, not decisions.

The policy the prices have to meet when they are set in Play Console:

- Full cost, nothing subsidised.
- One steady price. No introductory discount, no countdown, no struck-through price.
- Clearly below what it is worth to the buyer, and substantial enough to be taken seriously.
- A pay-once price only makes sense if Pro Lite carries no cost that recurs per customer.

## The hosted paywall

RevenueCat's own paywall, shown by its SDK, is the low-friction route on Android: the SDK draws the screen, opens the Play purchase sheet, and reports the result.

**What exists:** one screen, draft `pw86580c60c17542ea`, attached to offering `default`, light and dark. Label "Pro Lite"; the headline and sentence used in the app; three benefit rows; Yearly, Monthly and Pay once with live store prices; Continue; the renewal sentence Play requires; "If you cancel, your books and notes stay on this device."; Restore, Terms, Privacy.

**What it is not, yet:**

1. **It is one step, not several.** RevenueCat's editor supports multi-step paywalls (steps joined by buttons set to "Navigate to next step"), but the connector this was built through can only create and edit a single screen. The further steps have to be added by hand in the dashboard editor. The intended flow:

   | Step | Purpose | Content |
   | --- | --- | --- |
   | 1 | What it does | Headline, the sentence, three benefit rows, "Next" |
   | 2 | What stays free | "Reading, written notes and backups cost nothing and stay that way." plus the cancel sentence, "Next" |
   | 3 | Choose and pay | The three packages, Continue, renewal sentence, Restore, Terms, Privacy |

   The draft as it stands is step 3 with step 1's content above it, so it is usable alone. On an SDK older than the multi-step minimum, RevenueCat shows only the final step, which is why the pay step must stand on its own.
2. **It is not published.** Publishing needs a Terms URL and a Privacy URL for its two footer links. Neither exists yet.
3. **It uses the system font**, because no custom font is uploaded to the RevenueCat project. RevenueCat's paywall cannot wear the app's 20 themes; it has one light and one dark scheme, matched to Daybreak.
4. **Nothing calls it.** See the next section.

Because the hosted paywall cannot follow the app's themes, the app keeps its own themed Pro Lite dialog (`src/components/UpgradeModal.tsx`) showing the same packages. It is what web and desktop show, and what Android can fall back to.

## How the app side works

| Piece | Where | Does |
| --- | --- | --- |
| State | `EntitlementState` in `src/types/enzime.ts` | tier, provider, product, expiry, offline pass |
| Gate | `canUseCapability`, `isProActive` in `EnzimeContext.tsx` | the only place access is decided |
| Themed dialog | `src/components/UpgradeModal.tsx` | lists live packages; buys through the web SDK |
| Web SDK wrapper | `src/lib/revenuecat.ts` | config, offerings, purchase, restore, `presentRevenueCatPaywall` |
| Server | `src/server/revenuecat.ts`, mounted at `/api/billing` | `config`, `sync`, `webhook`, `verify-lease` |
| Shell contract | `BillingPort`, `ShellPort.presentNativePaywall` in `src/platform/ports.ts` | what an Android shell supplies |

### The offline pass

```
 app ── POST /api/billing/sync {appUserId} ──▶ server ── asks RevenueCat (secret key) ──▶
     ◀── tier + pass signed with Ed25519, good for 30 days ─────────────────────────────
 app stores the pass; checks its signature on the device with the public key from /config
```

- A pass lasts 30 days from the last successful check. Any check with signal starts the 30 days again.
- With no signal, a held pass keeps Pro Lite open until it runs out. A failed check never shortens or extends it.
- On Android without the Express server, the RevenueCat SDK's own cached customer info does this job; the server pass is only needed where the server is the one talking to RevenueCat (web and desktop).

### When buying is not set up

With no public key configured, the app shows no packages and no prices, says "Buying is switched off in this build", and neither Continue nor "I already paid" grants anything. There is no practice mode and no way to turn Pro Lite on without a real entitlement.

### Who the customer is

`appUserId` starts as an anonymous RevenueCat id, shown in the app as "Not signed in". A plan bought that way lives on that device. Signing in with an email or an id from another device (`linkBillingAccountId`) moves the customer to that id so the plan follows them.

## What is left, in order

| # | Step | Where | Who |
| --- | --- | --- | --- |
| 1 | Create subscription `pro_lite` with base plans `monthly` and `annual`, and one-time product `pro_lite_lifetime`; set prices | Play Console | Robin |
| 2 | Add the Play service account key | RevenueCat, app EnZIME Android | Robin |
| 3 | Publish Terms and Privacy pages; put their URLs in the paywall footer | web, then RevenueCat paywall editor | Robin |
| 4 | Add steps 1 and 2 to the paywall and publish it | RevenueCat paywall editor | Robin |
| 5 | In the Android shell: add the RevenueCat SDK with the Play public key, implement `BillingPort` and `presentNativePaywall`, call `identify` with the stored `appUserId` | native shell | Robin's build |
| 6 | Point `launchNativePaywall` at `ShellPort.presentNativePaywall` when the shell is present, themed dialog otherwise | `EnzimeContext.tsx` | small change once step 5 exists |
| 7 | Buy with a Play licence-tester account on a real phone; confirm `pro_lite` turns on, survives airplane mode, and Restore works after reinstall | phone | Robin |
| 8 | Set the server's webhook secret and RevenueCat webhook if web or desktop purchases are wanted | server env, RevenueCat | later |

Until step 7 passes, "purchase authorises the entitlement" is designed and wired on the RevenueCat side and untested end to end.
