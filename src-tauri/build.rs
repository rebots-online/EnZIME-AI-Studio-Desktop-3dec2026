//! Build script for the EnZIME reader shell.
//!
//! Compiles the mandatory shared-resource storage policy into the binary:
//! the six `.env` keys below are read from the repository-root `.env` and the
//! crate-local `.env` (process environment wins over both files), validated,
//! and emitted as `rustc-env` so `shared_storage.rs` reads them with `env!()`
//! at compile time. Optional roots may be empty (platform defaults / no
//! configured card); a storage scope other than `common` fails the build.

use std::path::PathBuf;

/// The only `.env` keys this build consumes. Nothing else is forwarded.
/// Values come from the process environment, then `.env`, then the edition file, then the public
/// defaults in the committed `.env.example` (the one documented key list).
const STORAGE_ENV_KEYS: [&str; 15] = [
    "VITE_APP_NAMESPACE",
    "VITE_STORAGE_SCOPE",
    "APP_STORAGE_NAMESPACE",
    "APP_SHARED_STORAGE_ROOT",
    "APP_SHARED_STORAGE_ROOT_ANDROID",
    "APP_SHARED_SDCARD_ROOT",
    // Purchases: an empty value leaves the matching store out of the build.
    "VITE_REVENUECAT_ANDROID_PUBLIC_KEY",
    "APP_BILLING_URL",
    "APP_ENTITLEMENT_KEY_ID",
    "APP_ENTITLEMENT_PUBKEY",
    // The swappable ZIM catalogue source.
    "APP_ZIM_CATALOG_URL",
    "APP_ZIM_CATALOG_NAME",
    // The assistant's store offerings and where model files come from.
    "REVENUECAT_OFFERING_CREDITS",
    "REVENUECAT_OFFERING_LOCAL_AI",
    "APP_MODEL_BASE_URL",
];

/// Keys that must have a value for the shell to work at all.
const REQUIRED_KEYS: [&str; 6] = [
    "VITE_APP_NAMESPACE",
    "VITE_STORAGE_SCOPE",
    "APP_STORAGE_NAMESPACE",
    "APP_ZIM_CATALOG_URL",
    "APP_ZIM_CATALOG_NAME",
    "APP_MODEL_BASE_URL",
];

/// The edition chosen by APP_EDITION: its tracked file sits between `.env` and `.env.example`.
fn edition_file(root: &std::path::Path) -> Option<PathBuf> {
    println!("cargo:rerun-if-env-changed=APP_EDITION");
    let named = |file: &str| {
        let bytes = std::fs::read(root.join(file)).ok()?;
        parse_env_file(&bytes).into_iter().find(|(key, value)| key == "APP_EDITION" && !value.is_empty()).map(|(_, value)| value)
    };
    let edition = std::env::var("APP_EDITION")
        .ok()
        .filter(|value| !value.is_empty())
        .or_else(|| named(".env"))
        .or_else(|| named(".env.example"))?;
    let file = root.join(format!(".env.{edition}"));
    let plain = edition.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if !plain || !file.is_file() {
        panic!("APP_EDITION={edition}: there is no .env.{edition}");
    }
    Some(file)
}

/// Minimal dotenv parse: `KEY=VALUE` lines, `#` comments, no interpolation.
fn parse_env_file(bytes: &[u8]) -> Vec<(String, String)> {
    let text = String::from_utf8_lossy(bytes);
    let mut out = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let (key, value) = match line.split_once('=') {
            Some((key, value)) => (key.trim(), value.trim().trim_matches('"')),
            None => continue,
        };
        if key.is_empty() {
            continue;
        }
        out.push((key.to_string(), value.to_string()));
    }
    out
}

fn main() {
    // Repository root (one level above this crate) and the crate itself.
    let manifest_dir = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    // Later files only fill keys the earlier ones left out.
    let env_files = [
        manifest_dir.parent().map(|root| root.join(".env")),
        Some(manifest_dir.join(".env")),
        manifest_dir.parent().and_then(edition_file),
        manifest_dir.parent().map(|root| root.join(".env.example")),
    ];
    let mut file_values: Vec<(String, String)> = Vec::new();
    for file in &env_files {
        let Some(file) = file else { continue };
        // Track both known .env paths even while absent, so creating one
        // later triggers recompilation.
        println!("cargo:rerun-if-changed={}", file.display());
        if let Ok(bytes) = std::fs::read(file) {
            file_values.extend(parse_env_file(&bytes));
        }
    }
    for key in STORAGE_ENV_KEYS {
        println!("cargo:rerun-if-env-changed={key}");
    }
    for key in STORAGE_ENV_KEYS {
        // Process environment wins, then `.env`, then `.env.example`; an empty
        // value means "not set here" and falls through to the next source.
        let value = std::env::var(key)
            .ok()
            .filter(|value| !value.is_empty())
            .or_else(|| {
                file_values
                    .iter()
                    .find(|(file_key, value)| file_key == key && !value.is_empty())
                    .map(|(_, value)| value.clone())
            })
            .unwrap_or_default();
        if REQUIRED_KEYS.contains(&key) && value.is_empty() {
            panic!("{key} must be set in .env or .env.example");
        }
        if key == "VITE_STORAGE_SCOPE" && value != "common" {
            panic!(
                "VITE_STORAGE_SCOPE must be 'common': large resources are shared by \
                 design and a private storage mode is not permitted in this build \
                 (found '{value}')"
            );
        }
        println!("cargo:rustc-env={key}={value}");
    }
    tauri_build::build()
}
