package com.aireminder.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Visible Foreground Service for consented continuous listening & automatic AI detection.
 * Always shows a persistent "🔴 AI REMINDER — Listening" notification with a one-tap Stop button.
 * Includes Android 11–15 package-visibility support, explicit RecognitionService fallback,
 * language fallback (en-IN -> en-US), and live status/error reporting.
 */
class ListeningService : Service() {

    companion object {
        const val TAG = "AIListeningService"
        const val CHANNEL_ID = "ai_reminder_listening_channel"
        const val DETECTED_CHANNEL_ID = "ai_reminder_detected_channel"
        const val NOTIFICATION_ID = 4101
        const val ACTION_START = "com.aireminder.app.ACTION_START_LISTENING"
        const val ACTION_STOP = "com.aireminder.app.ACTION_STOP_LISTENING"
        const val EXTRA_API_URL = "api_url"
        const val EXTRA_TOKEN = "token"
        const val EXTRA_LANG = "lang"
        const val PREFS = "ai_reminder_listening_prefs"

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var lastTranscript: String = ""
            private set

        @Volatile
        var detectedCount: Int = 0
            private set

        @Volatile
        var lastStatus: String = "stopped"
            private set

        var eventCallback: ((eventName: String, data: String) -> Unit)? = null
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private var recognizer: SpeechRecognizer? = null
    private var apiUrl: String = "http://127.0.0.1:8000"
    private var token: String = ""
    private var lang: String = "en-IN"
    private var triedFallbackLang = false
    private var triedFallbackService = false
    private var serverDisconnectCount = 0
    private var stopping = false
    private var errorBackoffMs = 1000L
    private var peakRms = -99f
    private var lastRmsEmitMs = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannels()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopListeningAndService()
            return START_NOT_STICKY
        }

        val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        apiUrl = (intent?.getStringExtra(EXTRA_API_URL) ?: prefs.getString(EXTRA_API_URL, apiUrl) ?: apiUrl).trimEnd('/')
        token = intent?.getStringExtra(EXTRA_TOKEN) ?: prefs.getString(EXTRA_TOKEN, "") ?: ""
        lang = intent?.getStringExtra(EXTRA_LANG) ?: prefs.getString(EXTRA_LANG, "en-IN") ?: "en-IN"

        prefs.edit()
            .putString(EXTRA_API_URL, apiUrl)
            .putString(EXTRA_TOKEN, token)
            .putString(EXTRA_LANG, lang)
            .apply()

        stopping = false
        isRunning = true
        triedFallbackLang = false
        triedFallbackService = false
        lastStatus = "starting"

        val notif = buildListeningNotification("Starting speech engine ($lang)...")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notif,
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                else 0
            )
        } else {
            startForeground(NOTIFICATION_ID, notif)
        }

        Log.i(TAG, "ListeningService started | lang=$lang | apiUrl=$apiUrl | hasToken=${token.isNotBlank()}")
        emit("status", "listening")
        mainHandler.post { initAndStartRecognizer() }
        return START_STICKY
    }

    private fun errorName(code: Int): String = when (code) {
        SpeechRecognizer.ERROR_AUDIO -> "AUDIO"
        SpeechRecognizer.ERROR_CLIENT -> "CLIENT"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "NO_MIC_PERMISSION"
        SpeechRecognizer.ERROR_NETWORK -> "NETWORK"
        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "NETWORK_TIMEOUT"
        SpeechRecognizer.ERROR_NO_MATCH -> "NO_MATCH"
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "BUSY"
        SpeechRecognizer.ERROR_SERVER -> "SERVER"
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "SILENCE"
        11 -> "SERVER_DISCONNECTED"
        12 -> "LANG_NOT_SUPPORTED"
        13 -> "LANG_UNAVAILABLE"
        else -> "CODE_$code"
    }

    private fun createBestRecognizer(): SpeechRecognizer? {
        val available = SpeechRecognizer.isRecognitionAvailable(this)
        Log.i(TAG, "isRecognitionAvailable=$available | triedFallbackService=$triedFallbackService")

        if (!triedFallbackService) {
            try {
                if (available) {
                    val defService = Settings.Secure.getString(contentResolver, "voice_recognition_service")
                    Log.i(TAG, "Default voice_recognition_service=$defService")
                    if (!defService.isNullOrBlank()) {
                        val comp = ComponentName.unflattenFromString(defService)
                        if (comp != null) {
                            return SpeechRecognizer.createSpeechRecognizer(this, comp)
                        }
                    }
                    return SpeechRecognizer.createSpeechRecognizer(this)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Primary recognizer failed: ${e.message}")
            }
        }

        // Fallback 1 when default GoogleTTS disconnects: Android 12+ On-Device Speech Recognizer (AiAi)
        if (triedFallbackService && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
            try {
                Log.i(TAG, "Trying createOnDeviceSpeechRecognizer")
                return SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
            } catch (e: Exception) {
                Log.w(TAG, "OnDevice recognizer fallback failed: ${e.message}")
            }
        }

        // Fallback 2: explicit Google TTS Speech Recognition Service
        try {
            val comp = ComponentName(
                "com.google.android.tts",
                "com.google.android.apps.speech.tts.googletts.service.GoogleTTSRecognitionService"
            )
            Log.i(TAG, "Trying explicit GoogleTTSRecognitionService")
            return SpeechRecognizer.createSpeechRecognizer(this, comp)
        } catch (e: Exception) {
            Log.w(TAG, "GoogleTTSRecognitionService fallback failed: ${e.message}")
        }

        // Fallback 3: On-device recognizer even before fallback flag
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
            try {
                Log.i(TAG, "Trying createOnDeviceSpeechRecognizer (final fallback)")
                return SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
            } catch (e: Exception) {
                Log.w(TAG, "OnDevice recognizer fallback failed: ${e.message}")
            }
        }

        return null
    }

    private fun initAndStartRecognizer() {
        if (stopping) return

        try {
            recognizer?.cancel()
            recognizer?.destroy()
        } catch (_: Exception) {}
        recognizer = null

        val rec = createBestRecognizer()
        if (rec == null) {
            val msg = "No speech recognition engine found on tablet. Install/enable Google Speech Services."
            Log.e(TAG, msg)
            lastStatus = "error"
            emit("error", msg)
            updateNotification(msg)
            return
        }

        recognizer = rec.apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    errorBackoffMs = 1000L
                    serverDisconnectCount = 0
                    peakRms = -99f
                    lastStatus = "listening"
                    Log.i(TAG, "onReadyForSpeech ($lang)")
                    emit("status", "listening")
                    updateNotification("Listening ($lang) — speak normally...")
                }

                override fun onBeginningOfSpeech() {
                    Log.i(TAG, "onBeginningOfSpeech ($lang)")
                    emit("status", "hearing")
                    updateNotification("Hearing speech...")
                }

                override fun onRmsChanged(rmsdB: Float) {
                    if (rmsdB > peakRms) peakRms = rmsdB
                    val now = System.currentTimeMillis()
                    if (now - lastRmsEmitMs >= 160L) {
                        lastRmsEmitMs = now
                        emit("rms", String.format("%.1f", rmsdB))
                    }
                }
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {
                    Log.i(TAG, "onEndOfSpeech | peakRms=$peakRms — transcribing...")
                    updateNotification("Transcribing...")
                }

                override fun onError(error: Int) {
                    if (stopping) return
                    val name = errorName(error)
                    Log.w(TAG, "onError: $error ($name) | lang=$lang | peakRms=$peakRms")

                    if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        lastStatus = "error"
                        emit("error", "Microphone permission denied.")
                        stopListeningAndService()
                        return
                    }

                    // Error 11 = ERROR_SERVER_DISCONNECTED (common on Samsung/Google TTS when restarted fast)
                    // Reconnect quietly with a calm cooldown; switch to on-device engine if it repeats.
                    if (error == 11) {
                        serverDisconnectCount += 1
                        if (serverDisconnectCount >= 3 && !triedFallbackService) {
                            triedFallbackService = true
                            serverDisconnectCount = 0
                            updateNotification("Switching to offline speech engine...")
                            scheduleRestart(delayMs = 1500L, recreate = true)
                            return
                        }
                        updateNotification("Listening ($lang) — reconnecting...")
                        scheduleRestart(delayMs = 1400L, recreate = true)
                        return
                    }

                    // If language unsupported/unavailable, switch cleanly to en-US
                    if ((error == 12 || error == 13) && !triedFallbackLang && lang != "en-US") {
                        triedFallbackLang = true
                        lang = "en-US"
                        emit("status", "switching_lang")
                        updateNotification("Switching speech language to en-US...")
                        scheduleRestart(delayMs = 800L, recreate = true)
                        return
                    }

                    // If network/server fails repeatedly, switch service once
                    if ((error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_SERVER || error == SpeechRecognizer.ERROR_CLIENT) && !triedFallbackService) {
                        triedFallbackService = true
                        updateNotification("Retrying with alternate engine ($name)...")
                        scheduleRestart(delayMs = 1200L, recreate = true)
                        return
                    }

                    when (error) {
                        SpeechRecognizer.ERROR_NO_MATCH,
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                            // IMPORTANT: reuse existing SpeechRecognizer instance to avoid ERROR_SERVER_DISCONNECTED (11)
                            updateNotification("Listening ($lang) — speak normally...")
                            scheduleRestart(delayMs = 700L, recreate = false)
                        }
                        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> {
                            scheduleRestart(delayMs = 1400L, recreate = false)
                        }
                        else -> {
                            updateNotification("Reconnecting ($name)...")
                            val cur = errorBackoffMs
                            errorBackoffMs = (errorBackoffMs * 2).coerceAtMost(5000L)
                            scheduleRestart(delayMs = cur, recreate = true)
                        }
                    }
                }

                override fun onResults(results: Bundle?) {
                    val matches = results?.getStringArrayList(RecognizerIntent.EXTRA_RESULTS)
                        ?: results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    Log.i(TAG, "onResults: '$text'")
                    if (text.length >= 2) {
                        lastTranscript = text
                        emit("transcript", text)
                        updateNotification("Heard: ${text.take(55)}")
                        analyzeAndSaveInBackground(text)
                    }
                    if (!stopping) {
                        scheduleRestart(delayMs = 700L, recreate = false)
                    }
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    if (text.isNotEmpty()) {
                        Log.d(TAG, "onPartialResults: '$text'")
                        emit("partial", text)
                        updateNotification("Hearing: ${text.take(55)}")
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
        }

        val recIntent = buildRecognizerIntent()

        try {
            recognizer?.startListening(recIntent)
            Log.i(TAG, "startListening invoked ($lang)")
        } catch (e: Exception) {
            Log.e(TAG, "startListening exception: ${e.message}")
            updateNotification("Start error: ${e.message}")
            scheduleRestart(delayMs = 1500L, recreate = true)
        }
    }

    private fun buildRecognizerIntent(): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
    }

    private fun scheduleRestart(delayMs: Long, recreate: Boolean = false) {
        mainHandler.removeCallbacksAndMessages(null)
        mainHandler.postDelayed({
            if (stopping) return@postDelayed
            if (!recreate && recognizer != null) {
                try {
                    recognizer?.startListening(buildRecognizerIntent())
                    Log.i(TAG, "Reused recognizer startListening ($lang)")
                    return@postDelayed
                } catch (e: Exception) {
                    Log.w(TAG, "Reuse failed, recreating: ${e.message}")
                }
            }
            initAndStartRecognizer()
        }, delayMs)
    }

    private fun analyzeAndSaveInBackground(text: String) {
        if (token.isBlank()) {
            Log.w(TAG, "No auth token; skipping backend save.")
            return
        }
        ioExecutor.execute {
            var conn: HttpURLConnection? = null
            try {
                val url = URL("$apiUrl/api/conversations")
                conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 8000
                    readTimeout = 10000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                }

                val payload = JSONObject().apply {
                    put("language", "hinglish")
                    put("source_type", "background_listening")
                    put("consent_acknowledged", true)
                    put("auto_analyze", true)
                    put("transcript_lines", JSONArray().apply {
                        put(JSONObject().apply {
                            put("speaker", "Speech")
                            put("text", text)
                            put("timestamp_offset_seconds", 0.0)
                        })
                    })
                }

                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(payload.toString())
                    writer.flush()
                }

                val code = conn.responseCode
                Log.i(TAG, "POST /api/conversations -> HTTP $code")
                if (code in 200..299) {
                    val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                    val json = JSONObject(body)
                    val counts = json.optJSONObject("counts")
                    val tasks = counts?.optInt("tasks", 0) ?: 0
                    val rems = counts?.optInt("reminders", 0) ?: 0
                    val mems = counts?.optInt("memories", 0) ?: 0
                    val events = counts?.optInt("events", 0) ?: 0
                    val total = tasks + rems + mems + events
                    if (total > 0) {
                        detectedCount += total
                        val conv = json.optJSONObject("conversation")
                        val summary = conv?.optString("summary", "") ?: ""
                        emit("detected", summary)
                        showDetectedNotification(tasks, rems, mems, events, summary)
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Background analyze failed: ${e.message}")
                emit("error", "Backend save failed: ${e.message}")
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun buildListeningNotification(contentText: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPi = PendingIntent.getActivity(
            this, 0, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, ListeningService::class.java).apply { action = ACTION_STOP }
        val stopPi = PendingIntent.getService(
            this, 1, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("🔴 AI REMINDER — Listening")
            .setContentText(contentText)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(openPi)
            .addAction(android.R.drawable.ic_media_pause, "Stop", stopPi)
            .build()
    }

    private fun updateNotification(contentText: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildListeningNotification(contentText))
    }

    private fun showDetectedNotification(tasks: Int, rems: Int, mems: Int, events: Int, summary: String) {
        val parts = mutableListOf<String>()
        if (tasks > 0) parts.add("$tasks task")
        if (rems > 0) parts.add("$rems reminder")
        if (mems > 0) parts.add("$mems memory")
        if (events > 0) parts.add("$events event")
        val openIntent = Intent(this, MainActivity::class.java)
        val openPi = PendingIntent.getActivity(
            this, 2, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val notif = NotificationCompat.Builder(this, DETECTED_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("✓ Detected: ${parts.joinToString(", ")}")
            .setContentText(summary.ifBlank { "Saved automatically to AI REMINDER." })
            .setStyle(NotificationCompat.BigTextStyle().bigText(summary.ifBlank { "Saved automatically." }))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(openPi)
            .build()
        nm.notify((System.currentTimeMillis() % 100000).toInt() + 5000, notif)
    }

    private fun createChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val listenCh = NotificationChannel(
                CHANNEL_ID,
                "Background Listening (Visible)",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Persistent indicator while AI REMINDER listens with your consent."
            }
            val detectedCh = NotificationChannel(
                DETECTED_CHANNEL_ID,
                "Auto-Detected Memories & Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alerts when AI REMINDER automatically detects a task, deadline, or memory."
            }
            nm.createNotificationChannel(listenCh)
            nm.createNotificationChannel(detectedCh)
        }
    }

    private fun emit(event: String, data: String) {
        eventCallback?.invoke(event, data)
    }

    private fun stopListeningAndService() {
        stopping = true
        isRunning = false
        lastStatus = "stopped"
        mainHandler.removeCallbacksAndMessages(null)
        try {
            recognizer?.cancel()
            recognizer?.destroy()
        } catch (_: Exception) {}
        recognizer = null
        emit("status", "stopped")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    override fun onDestroy() {
        stopping = true
        isRunning = false
        lastStatus = "stopped"
        mainHandler.removeCallbacksAndMessages(null)
        try {
            recognizer?.cancel()
            recognizer?.destroy()
        } catch (_: Exception) {}
        ioExecutor.shutdownNow()
        super.onDestroy()
    }
}
