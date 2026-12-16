//! Android (and ChromeOS, which runs the Android app): updates by installing
//! the newer APK from the GitHub release, through the Kotlin ApkUpdatePlugin
//! (gen/android/.../ApkUpdatePlugin.kt). The page learns the newest version
//! from the release's latest.json and asks for it by number; apk_url.rs builds
//! the download URL from that, so nothing but this repository's release APKs can be
//! fetched. Android itself refuses an APK not signed with the app's key.

use serde::Deserialize;
use serde_json::json;
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

use crate::apk_url::apk_url;

/// A larger download isn't the app (the APK is well under this).
const MAX_APK_BYTES: u64 = 400 * 1024 * 1024;

/// The Kotlin plugin.
struct Installer<R: Runtime>(PluginHandle<R>);

/// Registers the Kotlin plugin.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("apk-update")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.dungeonbooks.app", "ApkUpdatePlugin")?;
            app.manage(Installer(handle));
            Ok(())
        })
        .build()
}

fn installer<R: Runtime>(app: &AppHandle<R>) -> PluginHandle<R> {
    app.state::<Installer<R>>().0.clone()
}

/// Downloads a version's APK and checks it is this app at that version.
#[tauri::command]
pub async fn apk_update_download<R: Runtime>(app: AppHandle<R>, version: String) -> Result<(), String> {
    let url = apk_url(&version)?;
    installer(&app)
        .run_mobile_plugin_async::<serde_json::Value>(
            "download",
            json!({ "url": url, "version": version, "maxBytes": MAX_APK_BYTES }),
        )
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[derive(Deserialize)]
struct CanInstall {
    allowed: bool,
}

/// Whether the user lets this app install apps (Android's "Install unknown apps").
#[tauri::command]
pub async fn apk_update_can_install<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    installer(&app)
        .run_mobile_plugin_async::<CanInstall>("canInstall", ())
        .await
        .map(|r| r.allowed)
        .map_err(|e| e.to_string())
}

/// Opens Android's "Install unknown apps" switch for this app.
#[tauri::command]
pub async fn apk_update_open_settings<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    installer(&app)
        .run_mobile_plugin_async::<serde_json::Value>("openInstallSettings", ())
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Hands the downloaded APK to Android's installer, which asks the user first.
#[tauri::command]
pub async fn apk_update_install<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    installer(&app)
        .run_mobile_plugin_async::<serde_json::Value>("install", ())
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}
