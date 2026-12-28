package com.jigico.moneytogether

import android.content.Context

/** 연결 토큰과 설정. 앱 전용 저장소라 다른 앱은 읽을 수 없다 */
class Store(context: Context) {
    private val prefs = context.getSharedPreferences("store", Context.MODE_PRIVATE)

    val token: String? get() = prefs.getString("token", null)
    val connectedAt: Long get() = prefs.getLong("connectedAt", Long.MAX_VALUE)
    val apps: Set<String> get() = prefs.getStringSet("apps", null).orEmpty()

    fun connect(token: String) {
        prefs.edit().putString("token", token).putLong("connectedAt", System.currentTimeMillis()).apply()
    }

    /** 고른 앱은 남겨 다시 연결할 때 그대로 쓴다 */
    fun disconnect() {
        prefs.edit().remove("token").remove("connectedAt").remove("seen").apply()
    }

    fun setApp(name: String, enabled: Boolean) = synchronized(LOCK) {
        prefs.edit().putStringSet("apps", if (enabled) apps + name else apps - name).apply()
    }

    /** 처음 보는 알림이면 기억하고 true. 최근 200건만 기억한다 */
    fun remember(key: String): Boolean = synchronized(LOCK) {
        val seen = prefs.getString("seen", "")!!.split(' ').filter { it.isNotEmpty() }
        if (key in seen) return false
        prefs.edit().putString("seen", (seen + key).takeLast(200).joinToString(" ")).apply()
        true
    }

    private companion object {
        val LOCK = Any()
    }
}
