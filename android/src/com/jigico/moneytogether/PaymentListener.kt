package com.jigico.moneytogether

import android.app.Notification
import android.os.Bundle
import android.provider.Telephony
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** 사용자가 고른 앱의 알림에서 결제만 골라 전송을 맡긴다 */
class PaymentListener : NotificationListenerService() {
    // 연결이 끊긴 사이 온 결제도 알림이 남아 있으면 보낸다
    override fun onListenerConnected() {
        activeNotifications?.forEach(::handle)
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) = handle(sbn)

    private fun handle(sbn: StatusBarNotification) {
        val store = Store(this)
        val notification = sbn.notification
        if (store.token == null || sbn.packageName !in store.apps) return
        if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

        val isSms = sbn.packageName == Telephony.Sms.getDefaultSmsPackage(this)
        val source = if (isSms) "문자" else appLabel(sbn.packageName)
        // 문자의 제목은 보낸 사람이라 보내지 않는다
        val title = if (isSms) "" else notification.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()

        for ((time, text) in bodies(sbn)) {
            if (time < store.connectedAt || !looksLikePayment("$title\n$text")) continue
            if (store.remember("$time:${text.hashCode()}")) SendJob.schedule(this, source, title, text)
        }
    }

    /** 대화형 알림에는 읽지 않은 메시지가 함께 들어 있어 하나씩 나눈다 */
    private fun bodies(sbn: StatusBarNotification): List<Pair<Long, String>> {
        val extras = sbn.notification.extras
        @Suppress("DEPRECATION")
        val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
            ?.filterIsInstance<Bundle>()
            ?.mapNotNull { m -> m.getCharSequence("text")?.let { m.getLong("time") to it.toString() } }
        if (!messages.isNullOrEmpty()) return messages

        val body = extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT)
        // 앱이 같은 알림을 다시 표시해도 when은 그대로라 한 번만 보낸다
        val time = sbn.notification.`when`.takeIf { it > 0 } ?: sbn.postTime
        return listOf(time to body?.toString().orEmpty())
    }

    private fun appLabel(name: String) = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(name, 0)).toString()
    } catch (e: Exception) {
        name
    }
}
