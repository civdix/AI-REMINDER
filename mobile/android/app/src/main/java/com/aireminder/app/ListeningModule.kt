package com.aireminder.app

import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class ListeningModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    init {
        ListeningService.eventCallback = { eventName, data ->
            if (reactContext.hasActiveReactInstance()) {
                val map = Arguments.createMap().apply {
                    putString("type", eventName)
                    putString("data", data)
                    putInt("detectedCount", ListeningService.detectedCount)
                }
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("AIListeningEvent", map)
            }
        }
    }

    override fun getName(): String = "ListeningModule"

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}

    @ReactMethod
    fun start(apiUrl: String, token: String, lang: String, promise: Promise) {
        try {
            val intent = Intent(reactContext, ListeningService::class.java).apply {
                action = ListeningService.ACTION_START
                putExtra(ListeningService.EXTRA_API_URL, apiUrl)
                putExtra(ListeningService.EXTRA_TOKEN, token)
                putExtra(ListeningService.EXTRA_LANG, lang)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                reactContext.startForegroundService(intent)
            } else {
                reactContext.startService(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("START_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stop(promise: Promise) {
        try {
            val intent = Intent(reactContext, ListeningService::class.java).apply {
                action = ListeningService.ACTION_STOP
            }
            reactContext.startService(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getStatus(promise: Promise) {
        val map = Arguments.createMap().apply {
            putBoolean("running", ListeningService.isRunning)
            putString("lastTranscript", ListeningService.lastTranscript)
            putInt("detectedCount", ListeningService.detectedCount)
        }
        promise.resolve(map)
    }
}
