package com.jigico.moneytogether

import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import android.provider.Telephony
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

/** 웹의 카드 결제 자동 등록 화면이 쓰는 기능. 이름을 바꾸면 lib/android-app.ts도 바꾼다 */
class AppBridge(private val activity: Activity) {
    private val store = Store(activity)

    @JavascriptInterface
    fun status(): String = JSONObject()
        .put("connected", store.token != null)
        .put("notificationAccess", activity.getSystemService(NotificationManager::class.java)
            .isNotificationListenerAccessGranted(ComponentName(activity, PaymentListener::class.java)))
        .put("batteryUnrestricted", activity.getSystemService(PowerManager::class.java)
            .isIgnoringBatteryOptimizations(activity.packageName))
        .put("apps", apps())
        .toString()

    private fun apps(): JSONArray {
        val sms = Telephony.Sms.getDefaultSmsPackage(activity)
        val enabled = store.apps
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return activity.packageManager.queryIntentActivities(launcher, 0)
            .distinctBy { it.activityInfo.packageName }
            .filter { it.activityInfo.packageName != activity.packageName }
            .map {
                val name = it.activityInfo.packageName
                JSONObject()
                    .put("id", name)
                    .put("name", it.loadLabel(activity.packageManager).toString())
                    .put("sms", name == sms)
                    .put("enabled", name in enabled)
            }
            .let(::JSONArray)
    }

    @JavascriptInterface
    fun connect(token: String) {
        store.connect(token)
        SendJob.schedule(activity, "", "", "연결 확인")
    }

    @JavascriptInterface
    fun disconnect() {
        store.disconnect()
        SendJob.cancelAll(activity)
    }

    @JavascriptInterface
    fun setApp(id: String, enabled: Boolean) = store.setApp(id, enabled)

    @JavascriptInterface
    fun openNotificationAccess() = open(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))

    @JavascriptInterface
    fun openAppInfo() = open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()))

    @SuppressLint("BatteryLife")
    @JavascriptInterface
    fun allowBackground() = open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, packageUri()))

    private fun packageUri() = Uri.fromParts("package", activity.packageName, null)

    private fun open(intent: Intent) = activity.runOnUiThread {
        try {
            activity.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            activity.startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }
}
