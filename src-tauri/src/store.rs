//! Google Play purchases through RevenueCat.
//!
//! Android only: the commands here pass straight through to the Kotlin class
//! `mba.robin.enzime.RevenueCatPlugin` (plugin name "store"), which holds the
//! RevenueCat SDK. On Windows and Linux every command except `store_status`
//! answers `store_unavailable`, and `store_status` says the store is not
//! available, so the interface shows no prices and offers nothing to buy.
//!
//! The public Play key is build configuration from `.env`
//! (`VITE_REVENUECAT_ANDROID_PUBLIC_KEY`, compiled in by `build.rs`); the
//! process environment may override it at run time. With no key the build
//! has no Play purchases. Store credentials and payment verification remain
//! with RevenueCat.

use std::sync::OnceLock;

use serde::Serialize;
use serde_json::{json, Value};

#[cfg(target_os = "android")]
static PLUGIN: OnceLock<tauri::plugin::PluginHandle<tauri::Wry>> = OnceLock::new();
static CONFIGURED: OnceLock<()> = OnceLock::new();

const KEY_ENV: &str = "VITE_REVENUECAT_ANDROID_PUBLIC_KEY";

/// The public Play SDK key of this app's RevenueCat Play app, from `.env`
/// (compiled in by `build.rs`). Without one the build has no Play purchases.
fn play_key() -> Option<String> {
    std::env::var(KEY_ENV)
        .ok()
        .or_else(|| option_env!("VITE_REVENUECAT_ANDROID_PUBLIC_KEY").map(str::to_string))
        .map(|s| s.trim().to_string())
        .filter(|s| s.starts_with("goog_"))
}

/// Registers the Kotlin plugin class with Tauri's mobile plugin boundary.
/// Desktop builds register nothing.
pub fn init() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new("store")
        .setup(|_app, api| {
            #[cfg(target_os = "android")]
            {
                let registration = api
                    .register_android_plugin("mba.robin.enzime", "RevenueCatPlugin");
                match registration {
                    Ok(handle) => { let _ = PLUGIN.set(handle); }
                    Err(e) => eprintln!("Play registration unavailable: {e:?}"),
                }
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = api;
            }
            Ok(())
        })
        .build()
}

#[cfg(target_os = "android")]
async fn run(command: &str, payload: Value) -> Result<Value, String> {
    let handle = PLUGIN
        .get()
        .ok_or_else(|| "store_unavailable: the store plugin is not initialized".to_string())?;
    handle
        .run_mobile_plugin_async::<Value>(command, payload)
        .await
        .map_err(|e| {
            // The Kotlin side rejects with "code: sentence"; keep that line whole.
            let text = e.to_string();
            match text.find("store_") {
                Some(at) => text[at..].to_string(),
                None => format!("store_failed: {text}"),
            }
        })
}

#[cfg(not(target_os = "android"))]
async fn run(_command: &str, _payload: Value) -> Result<Value, String> {
    Err("store_unavailable: purchases run through Google Play on Android".to_string())
}

/// `store_status()` result.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreStatus {
    /// True when this build can sell: Android, and a Play key is present.
    pub available: bool,
    /// True for a production Play key (`goog_…`), false for any other key,
    /// absent when there is no key.
    pub live_key: Option<bool>,
}

/// `store_status()`. Never fails.
#[tauri::command]
pub async fn store_status() -> Result<StoreStatus, String> {
    let key = play_key();
    Ok(StoreStatus {
        available: cfg!(target_os = "android") && key.is_some(),
        live_key: key.map(|k| k.starts_with("goog_")),
    })
}

/// `store_configure({ appUserId? })`. Starts the SDK once per process and
/// returns `{ appUserId }` as the store knows this person.
#[tauri::command]
pub async fn store_configure(app_user_id: Option<String>) -> Result<Value, String> {
    let key = play_key()
        .ok_or_else(|| "store_not_configured: this build carries no Play key".to_string())?;
    let result = run(
        "configure",
        json!({ "apiKey": key, "appUserId": app_user_id.filter(|s| !s.trim().is_empty()) }),
    )
    .await?;
    let _ = CONFIGURED.set(());
    Ok(result)
}

async fn ensure_configured() -> Result<(), String> {
    if CONFIGURED.get().is_none() {
        store_configure(None).await?;
    }
    Ok(())
}

/// `store_customer()`. `{ appUserId, entitlements: [{ identifier,
/// productIdentifier, willRenew, isSandbox, store, expiresAtMs? }],
/// managementUrl? }`: only entitlements active right now are listed.
#[tauri::command]
pub async fn store_customer() -> Result<Value, String> {
    ensure_configured().await?;
    run("status", json!({})).await
}

/// `store_offerings({ offeringId? })`. `{ offeringId, packages: [{ identifier,
/// productId, title, description, formattedPrice, priceMicros, currencyCode,
/// periodIso? }] }`. With no `offeringId` the store's current offering.
#[tauri::command]
pub async fn store_offerings(offering_id: Option<String>) -> Result<Value, String> {
    ensure_configured().await?;
    run("offerings", json!({ "offeringId": offering_id })).await
}

/// `store_purchase({ offeringId?, packageId })`. Opens Google Play's purchase
/// sheet and returns the same shape as `store_customer` once it is paid.
#[tauri::command]
pub async fn store_purchase(
    offering_id: Option<String>,
    package_id: String,
) -> Result<Value, String> {
    if package_id.trim().is_empty() {
        return Err("store_failed: packageId must not be empty".into());
    }
    ensure_configured().await?;
    run(
        "purchase",
        json!({ "offeringId": offering_id, "packageId": package_id }),
    )
    .await
}

/// `store_restore()`. Asks Play what this account already owns.
#[tauri::command]
pub async fn store_restore() -> Result<Value, String> {
    ensure_configured().await?;
    run("restore", json!({})).await
}

/// `store_identify({ appUserId })`. Switches to that id and returns what it owns.
#[tauri::command]
pub async fn store_identify(app_user_id: String) -> Result<Value, String> {
    if app_user_id.trim().is_empty() {
        return Err("store_failed: appUserId must not be empty".into());
    }
    ensure_configured().await?;
    run("identify", json!({ "appUserId": app_user_id })).await
}

/// `store_present_paywall({ offeringId? })`. Shows the paywall designed in
/// the RevenueCat dashboard for that offering, full screen, and returns when
/// it closes: `{ result: "purchased" | "restored" | "cancelled", customer? }`.
#[tauri::command]
pub async fn store_present_paywall(offering_id: Option<String>) -> Result<Value, String> {
    ensure_configured().await?;
    run("presentPaywall", json!({ "offeringId": offering_id })).await
}
