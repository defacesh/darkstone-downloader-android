package expo.modules.darkstonedownloader

import android.Manifest
import android.net.Uri
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.ContentValues
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.documentfile.provider.DocumentFile
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Native bridge around youtubedl-android (real yt-dlp + ffmpeg on device).
 * Exposed to JS as "DarkStoneDownloader".
 */
class DarkStoneDownloaderModule : Module() {
  private var initialized = false

  private val channelId = "darkstone_downloads"

  private fun notificationManager(): NotificationManager? =
    appContext.reactContext?.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

  private fun ensureChannel() {
    val manager = notificationManager() ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
      manager.getNotificationChannel(channelId) == null
    ) {
      val channel = NotificationChannel(
        channelId,
        "Downloads",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Download progress and completion"
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun notificationId(id: String): Int = id.hashCode() and 0x7fffffff

  private fun showProgressNotification(id: String, title: String, progress: Int) {
    val context = appContext.reactContext ?: return
    ensureChannel()
    val safeProgress = progress.coerceIn(0, 100)
    val notification = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle(title.ifBlank { "Download" })
      .setContentText("$safeProgress%")
      .setProgress(100, safeProgress, false)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
    notificationManager()?.notify(notificationId(id), notification)
  }

  private fun finishNotification(id: String, title: String, message: String, success: Boolean) {
    val context = appContext.reactContext ?: return
    ensureChannel()
    val notification = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(
        if (success) android.R.drawable.stat_sys_download_done
        else android.R.drawable.stat_notify_error
      )
      .setContentTitle(title.ifBlank { "Download" })
      .setContentText(message.ifBlank { if (success) "Download complete" else "Download failed" })
      .setOngoing(false)
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .build()
    notificationManager()?.notify(notificationId(id), notification)
  }

  /**
   * Options shared by info and download runs.
   * A persistent cache lets the download reuse the extraction done for the preview.
   */
  private fun addSharedOptions(request: YoutubeDLRequest) {
    val context = appContext.reactContext ?: return
    val cacheDir = File(context.cacheDir, "yt-dlp-cache")
    if (!cacheDir.exists()) cacheDir.mkdirs()
    request.addOption("--cache-dir", cacheDir.absolutePath)
  }

  @Synchronized
  private fun ensureInit() {
    if (initialized) return
    val context = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
    try {
      YoutubeDL.getInstance().init(context)
      FFmpeg.getInstance().init(context)
      initialized = true
    } catch (e: Throwable) {
      android.util.Log.e("DarkStone", "yt-dlp init failed", e)
      val chain = generateSequence(e) { it.cause }
        .joinToString(" <- ") { "${it.javaClass.simpleName}: ${it.message}" }
      throw Exception("yt-dlp init failed: $chain")
    }
  }

  override fun definition() = ModuleDefinition {
    Name("DarkStoneDownloader")

    Events("downloadProgress")

    AsyncFunction("requestNotificationPermission") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val context = appContext.reactContext ?: return@AsyncFunction false
        val granted = ContextCompat.checkSelfPermission(
          context,
          Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
          appContext.currentActivity?.let { activity ->
            ActivityCompat.requestPermissions(
              activity,
              arrayOf(Manifest.permission.POST_NOTIFICATIONS),
              1001
            )
          }
        }
        granted
      } else {
        true
      }
    }

    Function("showProgressNotification") { id: String, title: String, progress: Double ->
      showProgressNotification(id, title, progress.toInt())
    }

    Function("finishNotification") { id: String, title: String, message: String, success: Boolean ->
      finishNotification(id, title, message, success)
    }

    AsyncFunction("getVersion") {
      ensureInit()
      val context = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
      YoutubeDL.getInstance().version(context) ?: "unknown"
    }

    AsyncFunction("updateEngine") {
      ensureInit()
      val context = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
      val status = YoutubeDL.getInstance().updateYoutubeDL(context, YoutubeDL.UpdateChannel.STABLE)
      status.toString()
    }

    AsyncFunction("fetchInfo") { url: String ->
      ensureInit()
      val request = YoutubeDLRequest(url)
      addSharedOptions(request)
      request.addOption("--dump-single-json")
      request.addOption("--no-warnings")
      request.addOption("--no-check-formats")
      request.addOption("--extractor-args", "youtube:player_skip=webpage,configs")
      request.addOption("--socket-timeout", "10")
      request.addOption("--extractor-retries", "1")
      if (url.contains("list=")) {
        request.addOption("--flat-playlist")
      }
      val response = YoutubeDL.getInstance().execute(request)
      if (response.exitCode != 0) {
        throw Exception((response.err ?: "").ifBlank { "yt-dlp failed with exit code ${response.exitCode}" })
      }
      response.out
    }

    AsyncFunction("download") { id: String, url: String, directory: String, options: Map<String, Any?> ->
      ensureInit()
      val dir = File(directory)
      if (!dir.exists()) dir.mkdirs()

      val request = YoutubeDLRequest(url)
      addSharedOptions(request)
      val format = (options["format"] as? String)?.lowercase()
      val mediaType = (options["mediaType"] as? String)?.lowercase() ?: "video"
      val quality = options["quality"] as? String

      request.addOption("-o", File(dir, "%(title).120s [%(id)s].%(ext)s").absolutePath)
      request.addOption("--no-mtime")
      request.addOption("--newline")
      request.addOption("--restrict-filenames")

      if (mediaType == "audio") {
        request.addOption("-x")
        val audioFormat = when (format) {
          "mp3", "m4a", "wav", "opus", "flac", "aac" -> format!!
          "ogg" -> "vorbis"
          else -> "mp3"
        }
        request.addOption("--audio-format", audioFormat)
        request.addOption("--audio-quality", "0")
      } else {
        val height = quality?.filter { it.isDigit() }?.takeIf { it.isNotEmpty() }
        val selector = if (height != null) {
          "bestvideo[height<=$height]+bestaudio/best[height<=$height]/best"
        } else {
          "bestvideo+bestaudio/best"
        }
        request.addOption("-f", selector)
        val container = if (format in listOf("mkv", "webm", "mov")) format!! else "mp4"
        request.addOption("--merge-output-format", container)
      }

      if (options["subtitles"] as? Boolean == true) {
        request.addOption("--write-subs")
        request.addOption("--embed-subs")
        request.addOption("--sub-langs", "all")
      }
      if (options["metadata"] as? Boolean == true) {
        request.addOption("--embed-metadata")
      }
      if (options["thumbnail"] as? Boolean == true) {
        request.addOption("--embed-thumbnail")
      }
      val proxy = options["proxy"] as? String
      if (!proxy.isNullOrBlank()) {
        request.addOption("--proxy", proxy)
      }

      request.addOption("--progress-template", "download:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s")

      val response = YoutubeDL.getInstance().execute(request, id) { progress, eta, line ->
        sendEvent(
          "downloadProgress",
          mapOf(
            "id" to id,
            "progress" to progress,
            "eta" to eta,
            "line" to line
          )
        )
      }

      if (response.exitCode != 0) {
        throw Exception((response.err ?: "").ifBlank { "yt-dlp failed with exit code ${response.exitCode}" })
      }

      mapOf(
        "exitCode" to response.exitCode,
        "out" to response.out
      )
    }

    Function("cancel") { id: String ->
      ensureInit()
      YoutubeDL.getInstance().destroyProcessById(id)
    }

    AsyncFunction("saveToGallery") { sourcePath: String, fileName: String, mimeType: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
      val source = File(sourcePath.removePrefix("file://"))
      if (!source.exists()) throw Exception("Source file not found: ${source.absolutePath}")

      val mime = mimeType.ifBlank { "application/octet-stream" }
      val isAudio = mime.startsWith("audio")
      val isVideo = mime.startsWith("video")
      val name = fileName.ifBlank { source.name }

      val collection = when {
        isAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ->
          MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        isVideo && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ->
          MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ->
          MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        isAudio -> MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        isVideo -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI
      }

      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, mime)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val relative = when {
            isAudio -> Environment.DIRECTORY_MUSIC
            isVideo -> Environment.DIRECTORY_MOVIES
            else -> Environment.DIRECTORY_DOWNLOADS
          }
          put(MediaStore.MediaColumns.RELATIVE_PATH, relative)
          put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
      }

      val resolver = context.contentResolver
      val uri = resolver.insert(collection, values)
        ?: throw Exception("MediaStore could not create an entry")
      try {
        resolver.openOutputStream(uri)?.use { output ->
          source.inputStream().use { input -> input.copyTo(output) }
        } ?: throw Exception("Could not open MediaStore output stream")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          values.clear()
          values.put(MediaStore.MediaColumns.IS_PENDING, 0)
          resolver.update(uri, values, null, null)
        }
      } catch (e: Exception) {
        try { resolver.delete(uri, null, null) } catch (_: Exception) {}
        throw e
      }
      uri.toString()
    }

    AsyncFunction("copyToFolder") { sourcePath: String, treeUri: String, fileName: String, mimeType: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
      val source = File(sourcePath.removePrefix("file://"))
      if (!source.exists()) throw Exception("Source file not found: ${source.absolutePath}")

      val tree = Uri.parse(treeUri)
      val directory = DocumentFile.fromTreeUri(context, tree)
        ?: throw Exception("Selected folder is not accessible")

      var targetName = fileName.ifBlank { source.name }
      if (directory.findFile(targetName) != null) {
        val dot = targetName.lastIndexOf('.')
        val base = if (dot > 0) targetName.substring(0, dot) else targetName
        val ext = if (dot > 0) targetName.substring(dot) else ""
        targetName = "$base (${System.currentTimeMillis() % 10000})$ext"
      }

      val target = directory.createFile(
        mimeType.ifBlank { "application/octet-stream" },
        targetName
      ) ?: throw Exception("Could not create file in the selected folder")

      context.contentResolver.openOutputStream(target.uri)?.use { output ->
        source.inputStream().use { input -> input.copyTo(output) }
      } ?: throw Exception("Could not open the output stream")

      target.uri.toString()
    }
  }
}
