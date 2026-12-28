package com.jigico.moneytogether

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.PersistableBundle
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** 결제 한 건을 서버로 보낸다. 네트워크가 없거나 서버 오류면 Android가 나중에 다시 실행한다 */
class SendJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        val store = Store(this)
        val token = store.token ?: return false
        thread {
            val retry = try {
                val status = post(token, params.extras)
                // 다른 휴대폰에서 다시 발급해 막힌 토큰이다. 그사이 새로 연결했으면 지우지 않는다
                if (status == 401 && store.token == token) store.disconnect()
                status == 429 || status >= 500
            } catch (e: IOException) {
                true
            }
            jobFinished(params, retry)
        }
        return true
    }

    override fun onStopJob(params: JobParameters) = true

    private fun post(token: String, extras: PersistableBundle): Int {
        val connection = URL(getString(R.string.base_url) + "/api/card-import").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            val body = JSONObject().put("token", token)
            for (key in extras.keySet()) body.put(key, extras.getString(key))
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
            return connection.responseCode
        } finally {
            connection.disconnect()
        }
    }

    companion object {
        fun schedule(context: Context, source: String, title: String, text: String) {
            val extras = PersistableBundle()
            extras.putString("source", source)
            extras.putString("title", title)
            extras.putString("text", text)
            val id = (System.nanoTime() and 0x7fffffff).toInt()
            // setExpedited는 쓰지 않는다. 재시도 대기 중에 재부팅하면 Android가 작업을 버린다
            val job = JobInfo.Builder(id, ComponentName(context, SendJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .setExtras(extras)
            context.getSystemService(JobScheduler::class.java).schedule(job.build())
        }

        fun cancelAll(context: Context) = context.getSystemService(JobScheduler::class.java).cancelAll()
    }
}
