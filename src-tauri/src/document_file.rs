//! Android (and ChromeOS, which runs the Android app): writes exports to the
//! document the user picked in the Save dialog, a content:// URI, through the
//! Kotlin DocumentFilePlugin (gen/android/.../DocumentFilePlugin.kt), which
//! writes it through Android's ContentResolver and reads it back. The fs
//! plugin's own write left some providers' files empty (ChromeOS's Files app).

use serde_json::json;
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

/// The Kotlin plugin.
struct Documents<R: Runtime>(PluginHandle<R>);

/// Registers the Kotlin plugin.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("document-file")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.dungeonbooks.app", "DocumentFilePlugin")?;
            app.manage(Documents(handle));
            Ok(())
        })
        .build()
}

/// Writes `text` to the content:// document `uri` (from the Save dialog), replacing what it held.
#[tauri::command]
pub async fn document_write_text<R: Runtime>(app: AppHandle<R>, uri: String, text: String) -> Result<(), String> {
    if !uri.starts_with("content://") {
        return Err(format!("not a document the Save dialog picked: {uri}"));
    }
    app.state::<Documents<R>>()
        .0
        .clone()
        .run_mobile_plugin_async::<serde_json::Value>("writeText", json!({ "uri": uri, "text": text }))
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}
