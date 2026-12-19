package `in`.gov.smkc.geopresence

import android.app.NotificationManager
import android.content.Intent
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import io.flutter.FlutterInjector
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID

class MainActivity : FlutterActivity() {
    private val NATIVE_CHANNEL = "in.gov.smkc.geopresence/native"
    private val AUDIO_CHANNEL = "in.gov.smkc.geopresence/audio"
    private var mediaPlayer: MediaPlayer? = null
    private var audioMethodChannel: MethodChannel? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, NATIVE_CHANNEL).setMethodCallHandler { call, result ->
            when (call.method) {
                "isIgnoringBatteryOptimizations" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        val pm = getSystemService(POWER_SERVICE) as PowerManager
                        result.success(pm.isIgnoringBatteryOptimizations(packageName))
                    } else {
                        result.success(true)
                    }
                }
                "requestIgnoreBatteryOptimizations" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        try {
                            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                data = Uri.parse("package:$packageName")
                            }
                            startActivity(intent)
                            result.success(true)
                        } catch (e: Exception) {
                            try {
                                val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                                startActivity(fallback)
                                result.success(true)
                            } catch (e2: Exception) {
                                result.success(false)
                            }
                        }
                    } else {
                        result.success(true)
                    }
                }
                "openAppSettings" -> {
                    try {
                        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                        result.success(true)
                    } catch (e: Exception) {
                        result.success(false)
                    }
                }
                "startTrackingService" -> {
                    val wardName = call.argument<String>("wardName") ?: "Assigned Ward"
                    try {
                        val intent = Intent(this, SmkcTrackingService::class.java).apply {
                            putExtra("wardName", wardName)
                        }
                        ContextCompat.startForegroundService(this, intent)
                        result.success(true)
                    } catch (e: Exception) {
                        result.success(false)
                    }
                }
                "peekCapturedPoints" -> {
                    result.success(SmkcTrackingService.peekCapturedPoints(applicationContext))
                }
                "ackCapturedPoints" -> {
                    val ids = call.argument<List<String>>("ids") ?: emptyList()
                    SmkcTrackingService.ackCapturedPoints(applicationContext, ids)
                    result.success(true)
                }
                "getTrackingDiagnostics" -> {
                    result.success(SmkcTrackingService.getDiagnostics(applicationContext))
                }
                "clearCapturedPoints" -> {
                    SmkcTrackingService.clearCapturedPoints(applicationContext)
                    result.success(true)
                }
                "stopTrackingServiceNow" -> {
                    forceStopBackgroundTrackingService()
                    Handler(Looper.getMainLooper()).postDelayed({
                        forceStopBackgroundTrackingService()
                    }, 350)
                    Handler(Looper.getMainLooper()).postDelayed({
                        forceStopBackgroundTrackingService()
                    }, 1200)
                    result.success(true)
                }
                "openMapLocation" -> {
                    val lat = call.argument<Double>("latitude")
                    val lng = call.argument<Double>("longitude")
                    val label = call.argument<String>("label") ?: "Employee Location"
                    if (lat == null || lng == null) {
                        result.error("INVALID_COORDS", "Missing coordinates", null)
                        return@setMethodCallHandler
                    }
                    try {
                        val encodedLabel = Uri.encode(label)
                        val geoUri = Uri.parse("geo:$lat,$lng?q=$lat,$lng($encodedLabel)")
                        val mapIntent = Intent(Intent.ACTION_VIEW, geoUri)
                        startActivity(mapIntent)
                        result.success(true)
                    } catch (e: Exception) {
                        try {
                            val webUri = Uri.parse("https://www.openstreetmap.org/?mlat=$lat&mlon=$lng#map=17/$lat/$lng")
                            startActivity(Intent(Intent.ACTION_VIEW, webUri))
                            result.success(true)
                        } catch (e2: Exception) {
                            result.success(false)
                        }
                    }
                }
                "getAppVersionCode" -> {
                    try {
                        val pInfo = packageManager.getPackageInfo(packageName, 0)
                        val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            pInfo.longVersionCode
                        } else {
                            @Suppress("DEPRECATION")
                            pInfo.versionCode.toLong()
                        }
                        result.success(code.toInt())
                    } catch (e: Exception) {
                        result.success(1)
                    }
                }
                "computeFileSha256" -> {
                    val filePath = call.argument<String>("filePath")
                    if (filePath.isNullOrEmpty()) {
                        result.error("INVALID_PATH", "Missing filePath", null)
                        return@setMethodCallHandler
                    }
                    try {
                        val file = File(filePath)
                        if (!file.exists()) {
                            result.error("FILE_NOT_FOUND", "APK file not found", null)
                            return@setMethodCallHandler
                        }
                        val digest = MessageDigest.getInstance("SHA-256")
                        FileInputStream(file).use { fis ->
                            val buffer = ByteArray(8192)
                            var read: Int
                            while (fis.read(buffer).also { read = it } != -1) {
                                digest.update(buffer, 0, read)
                            }
                        }
                        val hex = digest.digest().joinToString("") { "%02x".format(it) }
                        result.success(hex)
                    } catch (e: Exception) {
                        result.error("HASH_FAILED", e.message, null)
                    }
                }
                "installApk" -> {
                    val filePath = call.argument<String>("filePath")
                    if (filePath.isNullOrEmpty()) {
                        result.error("INVALID_PATH", "Missing filePath", null)
                        return@setMethodCallHandler
                    }
                    try {
                        val apkFile = File(filePath)
                        if (!apkFile.exists()) {
                            result.error("FILE_NOT_FOUND", "Downloaded APK not found", null)
                            return@setMethodCallHandler
                        }
                        val contentUri = FileProvider.getUriForFile(
                            this,
                            "$packageName.fileprovider",
                            apkFile
                        )
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(contentUri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(installIntent)
                        result.success(true)
                    } catch (e: Exception) {
                        result.error("INSTALL_FAILED", e.message, null)
                    }
                }
                else -> result.notImplemented()
            }
        }

        audioMethodChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, AUDIO_CHANNEL)
        initTts()
        audioMethodChannel?.setMethodCallHandler { call, result ->
            when (call.method) {
                "playAsset" -> {
                    val assetPath = call.argument<String>("assetPath")
                    if (assetPath.isNullOrEmpty()) {
                        result.error("INVALID_ASSET", "Missing assetPath", null)
                        return@setMethodCallHandler
                    }
                    try {
                        stopAllAudio()
                        val loader = FlutterInjector.instance().flutterLoader()
                        val key = loader.getLookupKeyForAsset(assetPath)
                        val afd = assets.openFd(key)
                        val player = MediaPlayer()
                        player.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                        afd.close()
                        player.setOnCompletionListener {
                            runOnUiThread {
                                audioMethodChannel?.invokeMethod("onCompleted", null)
                            }
                            releaseMediaPlayer()
                        }
                        player.setOnErrorListener { _, _, _ ->
                            runOnUiThread {
                                audioMethodChannel?.invokeMethod("onError", null)
                            }
                            releaseMediaPlayer()
                            true
                        }
                        player.prepare()
                        player.start()
                        mediaPlayer = player
                        result.success(player.duration)
                    } catch (e: Exception) {
                        releaseMediaPlayer()
                        result.error("AUDIO_PLAY_FAILED", e.message, null)
                    }
                }
                "isTtsLanguageAvailable" -> {
                    val localeTag = call.argument<String>("localeTag") ?: "en-IN"
                    result.success(isLocaleAvailableForTts(localeTag))
                }
                "speakTts" -> {
                    val text = call.argument<String>("text")
                    val localeTag = call.argument<String>("localeTag") ?: "en-IN"
                    if (text.isNullOrBlank()) {
                        result.error("INVALID_TTS_TEXT", "Missing text for TTS", null)
                        return@setMethodCallHandler
                    }
                    if (!isLocaleAvailableForTts(localeTag)) {
                        result.error("TTS_UNAVAILABLE", "Offline TTS voice not installed for $localeTag", null)
                        return@setMethodCallHandler
                    }
                    try {
                        stopAllAudio()
                        val locale = Locale.forLanguageTag(localeTag)
                        val langRes = tts?.setLanguage(locale) ?: TextToSpeech.LANG_NOT_SUPPORTED
                        if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                            result.error("TTS_UNAVAILABLE", "Offline TTS voice not supported for $localeTag", null)
                            return@setMethodCallHandler
                        }
                        tts?.setSpeechRate(0.95f)
                        val utteranceId = UUID.randomUUID().toString()
                        val params = Bundle()
                        params.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, utteranceId)
                        val status = tts?.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId) ?: TextToSpeech.ERROR
                        if (status == TextToSpeech.SUCCESS) {
                            result.success(true)
                        } else {
                            result.error("TTS_SPEAK_FAILED", "TTS engine returned error", null)
                        }
                    } catch (e: Exception) {
                        result.error("TTS_SPEAK_FAILED", e.message, null)
                    }
                }
                "stopAudio" -> {
                    stopAllAudio()
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun initTts() {
        try {
            tts = TextToSpeech(applicationContext) { status ->
                ttsReady = (status == TextToSpeech.SUCCESS)
                if (ttsReady) {
                    tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                        override fun onStart(utteranceId: String?) {}
                        override fun onDone(utteranceId: String?) {
                            runOnUiThread {
                                audioMethodChannel?.invokeMethod("onCompleted", null)
                            }
                        }
                        @Deprecated("Deprecated in Java")
                        override fun onError(utteranceId: String?) {
                            runOnUiThread {
                                audioMethodChannel?.invokeMethod("onError", null)
                            }
                        }
                        override fun onError(utteranceId: String?, errorCode: Int) {
                            runOnUiThread {
                                audioMethodChannel?.invokeMethod("onError", null)
                            }
                        }
                    })
                }
            }
        } catch (_: Exception) {
            ttsReady = false
        }
    }

    private fun isLocaleAvailableForTts(localeTag: String): Boolean {
        val engine = tts
        if (!ttsReady || engine == null) return false
        return try {
            val locale = Locale.forLanguageTag(localeTag)
            val availability = engine.isLanguageAvailable(locale)
            availability >= TextToSpeech.LANG_AVAILABLE
        } catch (_: Exception) {
            false
        }
    }

    private fun stopAllAudio() {
        releaseMediaPlayer()
        try {
            tts?.stop()
        } catch (_: Exception) {}
    }

    private fun forceStopBackgroundTrackingService() {
        try {
            stopService(Intent(this, SmkcTrackingService::class.java))
        } catch (_: Exception) {}
        try {
            // Mark plugin config manually stopped synchronously before WatchdogReceiver can fire
            getSharedPreferences("id.flutter.background_service", MODE_PRIVATE)
                .edit()
                .putBoolean("is_manually_stopped", true)
                .commit()
        } catch (_: Exception) {}
        try {
            val watchdogClass = Class.forName("id.flutter.flutter_background_service.WatchdogReceiver")
            val removeMethod = watchdogClass.getMethod("remove", android.content.Context::class.java)
            removeMethod.invoke(null, applicationContext)
        } catch (_: Exception) {}
        try {
            val serviceClass = Class.forName("id.flutter.flutter_background_service.BackgroundService")
            stopService(Intent(this, serviceClass))
        } catch (_: Exception) {}
        try {
            getSharedPreferences("id.flutter.background_service", MODE_PRIVATE)
                .edit()
                .putBoolean("is_manually_stopped", true)
                .commit()
            val watchdogClass = Class.forName("id.flutter.flutter_background_service.WatchdogReceiver")
            val removeMethod = watchdogClass.getMethod("remove", android.content.Context::class.java)
            removeMethod.invoke(null, applicationContext)
        } catch (_: Exception) {}
        try {
            val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(888)
        } catch (_: Exception) {}
    }

    private fun releaseMediaPlayer() {
        try {
            mediaPlayer?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        } catch (_: Exception) {}
        mediaPlayer = null
    }

    override fun onDestroy() {
        stopAllAudio()
        try {
            tts?.shutdown()
        } catch (_: Exception) {}
        tts = null
        super.onDestroy()
    }
}
