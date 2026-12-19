package `in`.gov.smkc.geopresence

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

class SmkcTrackingService : Service() {

    companion object {
        const val CHANNEL_ID = "smkc_tracking_channel"
        const val NOTIFICATION_ID = 888
        const val PREFS_NAME = "smkc_native_tracking"
        const val KEY_QUEUE_JSON = "captured_points_json"
        const val KEY_LAST_CAPTURE_STATUS = "last_capture_status"
        const val KEY_LAST_CAPTURE_AT = "last_capture_at"
        const val KEY_WARD_NAME = "active_ward_name"
        const val KEY_IS_ACTIVE = "is_tracking_active"

        private const val MIN_MOVEMENT_METERS = 30.0f
        private const val MIN_MOVEMENT_INTERVAL_MS = 25_000L
        private const val HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000L
        private const val GPS_UPDATE_INTERVAL_MS = 10_000L
        private const val GPS_MIN_DISTANCE_M = 10.0f

        val queueLock = Any()

        fun peekCapturedPoints(context: Context): List<Map<String, Any>> {
            synchronized(queueLock) {
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val raw = prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]"
                val list = mutableListOf<Map<String, Any>>()
                try {
                    val arr = JSONArray(raw)
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        list.add(
                            mapOf(
                                "id" to obj.optString("id"),
                                "latitude" to obj.optDouble("latitude"),
                                "longitude" to obj.optDouble("longitude"),
                                "accuracy" to obj.optDouble("accuracy"),
                                "timestamp" to obj.optString("timestamp"),
                                "isMock" to obj.optBoolean("isMock", false),
                            )
                        )
                    }
                } catch (_: Exception) {
                }
                return list
            }
        }

        fun ackCapturedPoints(context: Context, ids: List<String>) {
            if (ids.isEmpty()) return
            val idSet = ids.toSet()
            synchronized(queueLock) {
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val raw = prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]"
                try {
                    val arr = JSONArray(raw)
                    val remaining = JSONArray()
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        if (!idSet.contains(obj.optString("id"))) {
                            remaining.put(obj)
                        }
                    }
                    prefs.edit().putString(KEY_QUEUE_JSON, remaining.toString()).commit()
                } catch (_: Exception) {
                }
            }
        }

        fun clearCapturedPoints(context: Context) {
            synchronized(queueLock) {
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                prefs.edit()
                    .remove(KEY_QUEUE_JSON)
                    .remove(KEY_LAST_CAPTURE_STATUS)
                    .remove(KEY_LAST_CAPTURE_AT)
                    .remove(KEY_WARD_NAME)
                    .putBoolean(KEY_IS_ACTIVE, false)
                    .commit()
            }
        }

        fun getDiagnostics(context: Context): Map<String, Any?> {
            synchronized(queueLock) {
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val raw = prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]"
                val count = try {
                    JSONArray(raw).length()
                } catch (_: Exception) {
                    0
                }
                return mapOf(
                    "nativePendingCount" to count,
                    "lastCaptureStatus" to prefs.getString(KEY_LAST_CAPTURE_STATUS, null),
                    "lastCaptureAt" to prefs.getString(KEY_LAST_CAPTURE_AT, null),
                    "isActive" to prefs.getBoolean(KEY_IS_ACTIVE, false),
                )
            }
        }
    }

    private var locationManager: LocationManager? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var isStopped = false
    private var wardName = "Assigned Ward"
    private var serviceStartedMs = 0L
    private var lastCapturedLocation: Location? = null
    private var lastCapturedMs = 0L
    private var lastGpsFixMs = 0L
    private var latestKnownLocation: Location? = null
    private var listenersRegistered = false

    private val gpsListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            lastGpsFixMs = System.currentTimeMillis()
            handleIncomingLocation(location, isFromHeartbeat = false)
        }

        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {
            recordStatus("GPS_DISABLED")
        }

        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    }

    private val networkListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            // Prefer hardware GPS whenever recent GPS fix exists (< 60s old)
            if (System.currentTimeMillis() - lastGpsFixMs < 60_000L) {
                return
            }
            handleIncomingLocation(location, isFromHeartbeat = false)
        }

        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}

        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    }

    private val heartbeatRunnable = object : Runnable {
        override fun run() {
            if (isStopped) return
            try {
                triggerHeartbeatCapture()
            } catch (_: Exception) {
            }
            mainHandler.postDelayed(this, HEARTBEAT_INTERVAL_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        serviceStartedMs = System.currentTimeMillis()
        createNotificationChannel()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        isStopped = false
        val incomingWard = intent?.getStringExtra("wardName")
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!incomingWard.isNullOrBlank()) {
            wardName = incomingWard
            prefs.edit().putString(KEY_WARD_NAME, wardName).putBoolean(KEY_IS_ACTIVE, true).commit()
        } else {
            wardName = prefs.getString(KEY_WARD_NAME, "Assigned Ward") ?: "Assigned Ward"
            prefs.edit().putBoolean(KEY_IS_ACTIVE, true).commit()
        }

        startForegroundCompat("GPS tracking active for $wardName")
        acquireWakeLock()
        startLocationUpdates()

        mainHandler.removeCallbacks(heartbeatRunnable)
        mainHandler.postDelayed(heartbeatRunnable, HEARTBEAT_INTERVAL_MS)

        return START_STICKY
    }

    override fun onDestroy() {
        isStopped = true
        mainHandler.removeCallbacks(heartbeatRunnable)
        stopLocationUpdates()
        releaseWakeLock()
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_IS_ACTIVE, false)
            .commit()
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(NOTIFICATION_ID)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "SMKC Field Presence Tracking",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Continuous & 5-minute GPS location updates during active municipal shift"
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun startForegroundCompat(contentText: String) {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = if (launchIntent != null) {
            PendingIntent.getActivity(this, 11, launchIntent, pendingFlags)
        } else null

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("SMKC GeoPresence: Active Duty")
            .setContentText(contentText)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .apply {
                if (pendingIntent != null) setContentIntent(pendingIntent)
            }
            .build()

        val fgType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
        } else {
            0
        }

        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgType)
        } catch (e: SecurityException) {
            recordStatus("FG_SERVICE_SECURITY_ERR")
        }
    }

    private fun updateNotificationText(contentText: String) {
        if (isStopped) return
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = if (launchIntent != null) {
            PendingIntent.getActivity(this, 11, launchIntent, pendingFlags)
        } else null

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("SMKC GeoPresence: Active Duty")
            .setContentText(contentText)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .apply {
                if (pendingIntent != null) setContentIntent(pendingIntent)
            }
            .build()

        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIFICATION_ID, notification)
        } catch (_: Exception) {
        }
    }

    private fun acquireWakeLock() {
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "smkc:TrackingWakeLock").apply {
                    setReferenceCounted(false)
                }
            }
            if (wakeLock?.isHeld == false) {
                wakeLock?.acquire(12 * 60 * 60 * 1000L) // Max 12-hour shift safety cap
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (_: Exception) {
        }
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
        return fine == PackageManager.PERMISSION_GRANTED || coarse == PackageManager.PERMISSION_GRANTED
    }

    private fun startLocationUpdates() {
        if (listenersRegistered) return
        val lm = locationManager ?: return
        if (!hasLocationPermission()) {
            recordStatus("GPS_PERMISSION_DENIED")
            return
        }

        var anyProviderEnabled = false
        try {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    GPS_UPDATE_INTERVAL_MS,
                    GPS_MIN_DISTANCE_M,
                    gpsListener,
                    Looper.getMainLooper()
                )
                anyProviderEnabled = true
            }
        } catch (_: SecurityException) {
            recordStatus("GPS_PERMISSION_DENIED")
        } catch (_: Exception) {
        }

        try {
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    25_000L,
                    25.0f,
                    networkListener,
                    Looper.getMainLooper()
                )
                anyProviderEnabled = true
            }
        } catch (_: SecurityException) {
        } catch (_: Exception) {
        }

        if (!anyProviderEnabled) {
            recordStatus("GPS_DISABLED")
        } else {
            listenersRegistered = true
            recordStatus("CAPTURE_LISTENING")
            // Request an immediate single last-known check so OS permission clock refreshes
            try {
                val cached = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                    ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                if (cached != null && System.currentTimeMillis() - cached.time < 60_000L) {
                    latestKnownLocation = cached
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun stopLocationUpdates() {
        if (!listenersRegistered) return
        try {
            locationManager?.removeUpdates(gpsListener)
        } catch (_: Exception) {
        }
        try {
            locationManager?.removeUpdates(networkListener)
        } catch (_: Exception) {
        }
        listenersRegistered = false
    }

    private fun triggerHeartbeatCapture() {
        if (!hasLocationPermission()) {
            recordStatus("GPS_PERMISSION_DENIED")
            return
        }
        if (!listenersRegistered) {
            startLocationUpdates()
        }
        val lm = locationManager ?: return
        val freshCandidate = latestKnownLocation ?: try {
            lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
        } catch (_: SecurityException) {
            null
        } catch (_: Exception) {
            null
        }

        if (freshCandidate != null) {
            handleIncomingLocation(freshCandidate, isFromHeartbeat = true)
        } else {
            recordStatus("GPS_TIMEOUT")
        }
    }

    private fun handleIncomingLocation(location: Location, isFromHeartbeat: Boolean) {
        if (isStopped) return
        latestKnownLocation = location

        // Filter wild indoor jumps for movement triggers, allow reasonable fixes on heartbeat
        if (!isFromHeartbeat && location.hasAccuracy() && location.accuracy > 150.0f) {
            return
        }

        val nowMs = System.currentTimeMillis()
        val prev = lastCapturedLocation

        val shouldRecord = if (prev == null) {
            // Avoid immediately duplicating check-in at T=0s, wait >= 15s or capture on heartbeat
            isFromHeartbeat || (nowMs - serviceStartedMs >= 15_000L)
        } else {
            val moved = prev.distanceTo(location)
            val elapsed = nowMs - lastCapturedMs
            isFromHeartbeat ||
                (elapsed >= HEARTBEAT_INTERVAL_MS) ||
                (moved >= MIN_MOVEMENT_METERS && elapsed >= MIN_MOVEMENT_INTERVAL_MS)
        }

        if (!shouldRecord) return

        lastCapturedLocation = location
        lastCapturedMs = nowMs

        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val tsIso = isoFmt.format(Date(nowMs))
        val isMock = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            location.isMock
        } else {
            @Suppress("DEPRECATION")
            location.isFromMockProvider
        }

        val point = JSONObject().apply {
            put("id", UUID.randomUUID().toString())
            put("latitude", location.latitude)
            put("longitude", location.longitude)
            put("accuracy", if (location.hasAccuracy()) location.accuracy.toDouble() else 25.0)
            put("timestamp", tsIso)
            put("isMock", isMock)
        }

        val queueSize = synchronized(queueLock) {
            val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]"
            val arr = try {
                JSONArray(raw)
            } catch (_: Exception) {
                JSONArray()
            }
            arr.put(point)
            prefs.edit()
                .putString(KEY_QUEUE_JSON, arr.toString())
                .putString(KEY_LAST_CAPTURE_STATUS, "CAPTURE_OK")
                .putString(KEY_LAST_CAPTURE_AT, tsIso)
                .commit()
            arr.length()
        }

        val localTimeFmt = SimpleDateFormat("HH:mm:ss", Locale.getDefault())
        updateNotificationText("$wardName • $queueSize pts captured (Last: ${localTimeFmt.format(Date(nowMs))})")
    }

    private fun recordStatus(status: String) {
        synchronized(queueLock) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_LAST_CAPTURE_STATUS, status)
                .commit()
        }
    }
}
