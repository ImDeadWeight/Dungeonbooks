package com.dungeonbooks.app

import android.app.Activity
import android.net.Uri
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.InputStream
import java.io.OutputStream

@InvokeArg
class CopyToDocumentArgs {
  /** The export, already written to a file in the app's cache. */
  lateinit var path: String
  /** The document the user picked in the Save dialog. */
  lateinit var uri: String
  /** The export's size, to check the copy against. */
  var bytes: Long = 0
}

/**
 * Writes exports to the document the user picked in Android's Save dialog
 * (a content:// URI; src-tauri/src/document_file.rs reaches this).
 *
 * The fs plugin writes such a URI through a raw file descriptor it detaches
 * from Android, and some document providers (ChromeOS's bridge to its Files
 * app among them) then never take the bytes, leaving the empty file the Save
 * dialog created. Copying through ContentResolver's stream and closing it lets
 * the provider commit the file. The document is then read back, so an export
 * that didn't land fails loudly instead of leaving an empty file behind.
 *
 * The export arrives as a file, not as text: Tauri parses plugin arguments
 * with Jackson, which refuses strings over 20 million characters.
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

  /** Bytes in a stream, read to its end. */
  private fun countBytes(input: InputStream): Long {
    val buf = ByteArray(64 * 1024)
    var total = 0L
    while (true) {
      val n = input.read(buf)
      if (n < 0) return total
      total += n
    }
  }

  @Command
  fun copyToDocument(invoke: Invoke) {
    val args = invoke.parseArgs(CopyToDocumentArgs::class.java)
    Thread {
      try {
        val uri = Uri.parse(args.uri)
        val source = File(args.path)
        if (source.length() != args.bytes) {
          throw IllegalStateException("The export was staged with ${source.length()} bytes instead of ${args.bytes}")
        }
        openForWriting(uri).use { out ->
          source.inputStream().use { it.copyTo(out, 64 * 1024) }
          out.flush()
        }
        val written = activity.contentResolver.openInputStream(uri)?.use { countBytes(it) }
        if (written != null && written != args.bytes) {
          throw IllegalStateException("The saved file has $written bytes instead of ${args.bytes}")
        }
        val r = JSObject()
        r.put("bytes", args.bytes)
        invoke.resolve(r)
      } catch (ex: Throwable) {
        invoke.reject(ex.message ?: ex.javaClass.simpleName)
      }
    }.start()
  }
}
