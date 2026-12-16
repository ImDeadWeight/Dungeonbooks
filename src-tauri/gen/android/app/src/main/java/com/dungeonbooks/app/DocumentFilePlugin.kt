package com.dungeonbooks.app

import android.app.Activity
import android.net.Uri
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.OutputStream

@InvokeArg
class WriteTextArgs {
  lateinit var uri: String
  lateinit var text: String
}

/**
 * Writes exports to the document the user picked in Android's Save dialog
 * (a content:// URI; src-tauri/src/document_file.rs reaches this).
 *
 * The fs plugin writes such a URI through a raw file descriptor it detaches
 * from Android, and some document providers (ChromeOS's bridge to its Files
 * app among them) then never take the bytes, leaving the empty file the Save
 * dialog created. Writing through ContentResolver's stream and closing it lets
 * the provider commit the file. The file is then read back, so an export that
 * didn't land fails loudly instead of leaving an empty file behind.
 */
@TauriPlugin
class DocumentFilePlugin(private val activity: Activity) : Plugin(activity) {
  /** Opens `uri` for writing, emptying it first; "wt" isn't offered by every provider. */
  private fun openForWriting(uri: Uri): OutputStream {
    val resolver = activity.contentResolver
    val truncating = runCatching { resolver.openOutputStream(uri, "wt") }.getOrNull()
    return truncating ?: resolver.openOutputStream(uri, "w")
      ?: throw IllegalStateException("Android didn't open the file for writing")
  }

  @Command
  fun writeText(invoke: Invoke) {
    val args = invoke.parseArgs(WriteTextArgs::class.java)
    Thread {
      try {
        val uri = Uri.parse(args.uri)
        val bytes = args.text.toByteArray(Charsets.UTF_8)
        openForWriting(uri).use { out ->
          out.write(bytes)
          out.flush()
        }
        val written = activity.contentResolver.openInputStream(uri)?.use { it.readBytes().size.toLong() }
        if (written != null && written != bytes.size.toLong()) {
          throw IllegalStateException("The saved file has $written bytes instead of ${bytes.size}")
        }
        val r = JSObject()
        r.put("bytes", bytes.size)
        invoke.resolve(r)
      } catch (ex: Throwable) {
        invoke.reject(ex.message ?: ex.javaClass.simpleName)
      }
    }.start()
  }
}
