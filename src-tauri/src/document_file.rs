//! Android (and ChromeOS, which runs the Android app): writes exports to the
//! document the user picked in the Save dialog, a content:// URI, through the
//! Kotlin DocumentFilePlugin (gen/android/.../DocumentFilePlugin.kt), which
//! copies it there through Android's ContentResolver and reads it back. The fs
//! plugin's own write left some providers' files empty (ChromeOS's Files app).
//!
//! The text is written to a file in the app's cache first and only its path
//! goes to Kotlin: Tauri hands plugin arguments to Kotlin as JSON that Jackson
//! parses, and Jackson refuses any string over 20 million characters, which a
//! campaign with pictures easily is.

use std::path::PathBuf;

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

/// A fresh file under the app's cache for one export.
fn staging_file<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("exports");
    std::fs::create_dir_all(&dir).map_err(|e| format!("could not make the export folder: {e}"))?;
    let stamp =
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or_default();
    Ok(dir.join(format!("export-{stamp}.json")))
}

/// Writes `text` to the content:// document `uri` (from the Save dialog), replacing what it held.
#[tauri::command]
pub async fn document_write_text<R: Runtime>(app: AppHandle<R>, uri: String, text: String) -> Result<(), String> {
    if !uri.starts_with("content://") {
        return Err(format!("not a document the Save dialog picked: {uri}"));
    }
    let staged = staging_file(&app)?;
    std::fs::write(&staged, text.as_bytes()).map_err(|e| format!("could not stage the export: {e}"))?;
    let result = app
        .state::<Documents<R>>()
        .0
        .clone()
        .run_mobile_plugin_async::<serde_json::Value>(
            "copyToDocument",
            json!({ "path": staged.to_string_lossy(), "uri": uri, "bytes": text.len() }),
        )
        .await
        .map(|_| ())
        .map_err(|e| e.to_string());
    let _ = std::fs::remove_file(&staged);
    result
}
