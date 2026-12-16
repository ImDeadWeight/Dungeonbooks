package com.dungeonbooks.app

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.WebView
import android.widget.Toast
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

@InvokeArg
class ApkDownloadArgs {
  lateinit var url: String
  lateinit var version: String
  var maxBytes: Long = 0
}

/**
 * Updating on Android and ChromeOS by installing the newer APK (src/apk_update.rs
 * decides what to fetch; the page reaches this only through it).
 *
 * download() saves the release's APK to the app's cache and checks it is this
 * app at the expected version. install() hands it to Android's package
 * installer in a session that always asks the user first. Android only
 * installs it over this app if it is signed with the same key, so a file that
 * didn't come from the release build can't replace the app. On success Android
 * replaces the app and this process ends; Cancel leaves the update on offer;
 * any other failure shows as a toast.
 */
@TauriPlugin
class ApkUpdatePlugin(private val activity: Activity) : Plugin(activity) {
  private val statusAction = "${activity.packageName}.APK_UPDATE_STATUS"
  private val apk: File get() = File(File(activity.cacheDir, "updates"), "update.apk")

  private val statusReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
      when (status) {
        // Android wants the user to confirm: show its screen.
        PackageInstaller.STATUS_PENDING_USER_ACTION -> {
          val confirm: Intent? =
            if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
            else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_INTENT)
          confirm?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)?.let { activity.startActivity(it) }
        }
        PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED -> {}
        else -> {
          val why = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "status $status"
          Toast.makeText(activity, "The update didn't install: $why", Toast.LENGTH_LONG).show()
        }
      }
    }
  }

  override fun load(webView: WebView) {
    super.load(webView)
    ContextCompat.registerReceiver(activity, statusReceiver, IntentFilter(statusAction), ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  /** Runs `work` off the main thread, rejecting the call with its error message. */
  private fun background(invoke: Invoke, work: () -> Unit) {
    Thread {
      try {
        work()
      } catch (ex: Throwable) {
        invoke.reject(ex.message ?: ex.javaClass.simpleName)
      }
    }.start()
  }

  @Command
  fun download(invoke: Invoke) {
    val args = invoke.parseArgs(ApkDownloadArgs::class.java)
    background(invoke) {
      val file = apk
      file.parentFile?.mkdirs()
      file.delete()
      try {
        // GitHub answers with a redirect to its file host (https to https, which this follows).
        val conn = URL(args.url).openConnection() as HttpURLConnection
        conn.connectTimeout = 15_000
        conn.readTimeout = 60_000
        try {
          if (conn.responseCode !in 200..299) throw IllegalStateException("GitHub answered ${conn.responseCode}")
          var total = 0L
          conn.inputStream.use { input ->
            file.outputStream().use { out ->
              val buf = ByteArray(64 * 1024)
              while (true) {
                val n = input.read(buf)
                if (n < 0) break
                total += n
                if (total > args.maxBytes) throw IllegalStateException("The download is larger than the app can be")
                out.write(buf, 0, n)
              }
            }
          }
        } finally {
          conn.disconnect()
        }
        @Suppress("DEPRECATION")
        val info = activity.packageManager.getPackageArchiveInfo(file.path, 0)
          ?: throw IllegalStateException("The download isn't an Android app")
        if (info.packageName != activity.packageName || info.versionName != args.version) {
          throw IllegalStateException("The download is ${info.packageName} ${info.versionName}, not Dungeon Books ${args.version}")
        }
        invoke.resolve()
      } catch (ex: Throwable) {
        file.delete()
        throw ex
      }
    }
  }

  /** Whether the user has let this app install apps (Android 8+ asks per app). */
  @Command
  fun canInstall(invoke: Invoke) {
    val r = JSObject()
    r.put("allowed", Build.VERSION.SDK_INT < 26 || activity.packageManager.canRequestPackageInstalls())
    invoke.resolve(r)
  }

  /** Opens the "Install unknown apps" switch for this app. */
  @Command
  fun openInstallSettings(invoke: Invoke) {
    try {
      val intent =
        if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
        else Intent(Settings.ACTION_SECURITY_SETTINGS)
      activity.startActivity(intent)
      invoke.resolve()
    } catch (ex: Throwable) {
      invoke.reject(ex.message ?: ex.javaClass.simpleName)
    }
  }

  @Command
  fun install(invoke: Invoke) {
    background(invoke) {
      val file = apk
      if (!file.exists()) throw IllegalStateException("Download the update first")
      val installer = activity.packageManager.packageInstaller
      // Drop sessions an earlier, unanswered install left open.
      for (s in installer.mySessions) runCatching { installer.abandonSession(s.sessionId) }
      val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
      params.setAppPackageName(activity.packageName)
      params.setSize(file.length())
      if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED)
      val id = installer.createSession(params)
      installer.openSession(id).use { session ->
        session.openWrite("dungeon-books.apk", 0, file.length()).use { out ->
          file.inputStream().use { it.copyTo(out) }
          session.fsync(out)
        }
        // Explicit (this app only) and mutable, so the installer can add the status.
        val status = Intent(statusAction).setPackage(activity.packageName)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
        session.commit(PendingIntent.getBroadcast(activity, id, status, flags).intentSender)
      }
      invoke.resolve()
    }
  }
}
