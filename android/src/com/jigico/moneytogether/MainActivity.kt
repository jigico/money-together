package com.jigico.moneytogether

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

/** 배포된 가계부 웹을 보여준다 */
class MainActivity : Activity() {
    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.background))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.webChromeClient = WebChromeClient() // alert, confirm 창
        web.webViewClient = Client()
        // 가계부가 아닌 주소는 Client가 외부 브라우저로 넘기므로 이 기능은 가계부에서만 보인다
        web.addJavascriptInterface(AppBridge(this), "MoneyTogetherApp")

        val root = FrameLayout(this)
        root.addView(web)
        // 상태 표시줄과 키보드가 화면을 가리지 않게 한다
        root.setOnApplyWindowInsetsListener { view: View, insets ->
            @Suppress("DEPRECATION")
            view.setPadding(
                insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
                insets.systemWindowInsetRight, insets.systemWindowInsetBottom,
            )
            @Suppress("DEPRECATION")
            insets.consumeSystemWindowInsets()
        }
        setContentView(root)
        web.loadUrl(getString(R.string.base_url) + "/dashboard")
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onPause() {
        web.onPause()
        CookieManager.getInstance().flush() // 바로 종료돼도 로그인이 남게 한다
        super.onPause()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
    }

    private inner class Client : WebViewClient() {
        private val home = Uri.parse(getString(R.string.base_url))

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (url.scheme == home.scheme && url.authority == home.authority) return false
            try {
                startActivity(Intent(Intent.ACTION_VIEW, url))
            } catch (e: ActivityNotFoundException) {
                // 열 수 있는 앱이 없으면 그대로 둔다
            }
            return true
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame || isFinishing) return
            AlertDialog.Builder(this@MainActivity)
                .setMessage("가계부에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.")
                .setPositiveButton("다시 시도") { _, _ -> view.reload() }
                .setCancelable(false)
                .show()
        }
    }
}
