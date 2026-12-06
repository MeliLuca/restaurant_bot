package it.trattoria.rms

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * WebView fullscreen immersive sul server in LAN.
 *
 * Contratto con la sessione B (kiosk):
 *  - in onCreate chiama  KioskController.onAppStart(this)
 *  - la pressione lunga di 3 s nell'angolo in alto a sinistra chiama
 *    KioskController.onMaintenanceGesture(this)
 *
 * SetupActivity può essere aperta da qui, dal gesto o da AdminPinActivity: per questo il ricaricamento
 * dopo il setup non usa activity result ma confronta Prefs con l'URL caricato in onResume.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var prefs: Prefs
    private val main = Handler(Looper.getMainLooper())
    private val io: ExecutorService = Executors.newSingleThreadExecutor()

    /** homeUrl con cui è stata caricata la WebView: se Prefs cambia, si ricarica. */
    private var loadedHome: String? = null

    /** Pagina offline mostrata: URL da ritentare (null = online). */
    private var retryUrl: String? = null
    private var probing = false
    private var clearHistoryOnFinish = false

    // ---------------------------------------------------------------- ciclo di vita

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_main)
        setupImmersive()

        webView = findViewById(R.id.webview)
        configureWebView()
        findViewById<View>(R.id.maintenance_corner).setOnTouchListener(CornerGesture())

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Mai uscire dall'app: indietro solo nella cronologia della WebView.
                if (retryUrl == null && webView.canGoBack()) webView.goBack()
            }
        })

        KioskController.onAppStart(this)

        val restored = savedInstanceState?.let { webView.restoreState(it) }
        if (restored != null && restored.size > 0) {
            loadedHome = savedInstanceState.getString(STATE_HOME)
        }
        // Setup e caricamento iniziale avvengono in onResume (stesso percorso del ritorno dal setup).
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        hideSystemBars()
        val home = prefs.homeUrl
        if (home == null) {
            // In onResume e non in onCreate: con singleTask un rilancio (icona, HOME) chiude
            // SetupActivity e riporta qui senza onCreate, lasciando la WebView vuota.
            startActivity(Intent(this, SetupActivity::class.java))
            return
        }
        if (home != loadedHome) {
            loadedHome = home
            stopRetry()
            clearHistoryOnFinish = true
            webView.loadUrl(home)
        } else if (retryUrl != null) {
            scheduleProbe(0)
        }
    }

    override fun onPause() {
        webView.onPause()
        main.removeCallbacksAndMessages(null)
        probing = false
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (retryUrl == null) webView.saveState(outState)
        outState.putString(STATE_HOME, loadedHome)
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        io.shutdownNow()
        webView.destroy()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    // ---------------------------------------------------------------- schermo intero

    private fun setupImmersive() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // Con edge-to-edge adjustResize non ridimensiona più: la tastiera si gestisce a mano
        // aggiungendo in basso lo spazio occupato dall'IME, così i campi restano visibili.
        val root = findViewById<View>(R.id.root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(0, 0, 0, ime.bottom)
            insets
        }
    }

    private fun hideSystemBars() {
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    // ---------------------------------------------------------------- WebView

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true // il PIN vive in localStorage e deve sopravvivere ai riavvii
            @Suppress("DEPRECATION")
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            userAgentString = "$userAgentString TrattoriaRMS-Android/${versionName()}"
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = ShellClient()
        webView.addJavascriptInterface(OfflineBridge(), "RMS")
    }

    private fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
    } catch (e: Exception) {
        "?"
    }

    private inner class ShellClient : WebViewClient() {

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (uri.scheme == "file" || uri.scheme == "about" || uri.scheme == "data") return false
            if (isServerHost(uri)) return false
            openExternally(uri)
            return true
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (clearHistoryOnFinish) {
                clearHistoryOnFinish = false
                view.clearHistory()
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) showOffline(request.url.toString())
        }

        override fun onReceivedHttpError(
            view: WebView,
            request: WebResourceRequest,
            errorResponse: WebResourceResponse,
        ) {
            if (request.isForMainFrame && errorResponse.statusCode >= 500) {
                showOffline(request.url.toString())
            }
        }
    }

    private fun isServerHost(uri: Uri): Boolean {
        val server = Uri.parse(prefs.serverUrl)
        return uri.host != null && uri.host.equals(server.host, ignoreCase = true)
    }

    private fun openExternally(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            // Nessuna app per questo link (es. in kiosk): ignora.
        }
    }

    // ---------------------------------------------------------------- offline + riprova

    private fun showOffline(failedUrl: String) {
        if (failedUrl.startsWith(OFFLINE_BASE)) return
        // Ritenta l'URL fallito se è del nostro server, altrimenti la pagina iniziale.
        val target = if (isServerHost(Uri.parse(failedUrl))) failedUrl else prefs.homeUrl ?: return
        val alreadyOffline = retryUrl != null
        retryUrl = target
        main.post {
            clearHistoryOnFinish = true // indietro non deve tornare all'URL fallito
            // Contenuto dell'asset, non loadUrl(file://): dopo una pagina http la WebView ignora in
            // silenzio la navigazione verso file:///android_asset (provato su WebView 83, API 30).
            webView.loadDataWithBaseURL(OFFLINE_BASE, offlineHtml, "text/html", "utf-8", null)
        }
        if (!alreadyOffline) scheduleProbe(RETRY_MS)
    }

    /** Un solo ciclo di riprova alla volta: probe HTTP in background, poi carica l'URL vero. */
    private fun scheduleProbe(delayMs: Long) {
        main.removeCallbacks(probeRunnable)
        main.postDelayed(probeRunnable, delayMs)
    }

    private val probeRunnable = Runnable { probe() }

    private fun probe() {
        val target = retryUrl ?: return
        if (probing) return
        probing = true
        // Prefs letto fresco: il server può essere cambiato mentre eravamo offline.
        val url = if (isServerHost(Uri.parse(target))) target else prefs.homeUrl ?: target
        try {
            io.execute {
                val ok = isReachable(url)
                main.post {
                    probing = false
                    if (retryUrl == null || isFinishing) return@post
                    if (ok) {
                        stopRetry()
                        clearHistoryOnFinish = true
                        webView.loadUrl(url)
                    } else {
                        scheduleProbe(RETRY_MS)
                    }
                }
            }
        } catch (e: Exception) {
            probing = false // executor chiuso: activity in distruzione
        }
    }

    private val offlineHtml: String by lazy {
        assets.open(OFFLINE_ASSET).bufferedReader().use { it.readText() }
    }

    private fun stopRetry() {
        retryUrl = null
        main.removeCallbacks(probeRunnable)
    }

    private inner class OfflineBridge {
        @JavascriptInterface
        fun serverAddress(): String = prefs.serverUrl

        @JavascriptInterface
        fun retry() {
            main.post { if (retryUrl != null) scheduleProbe(0) }
        }
    }

    // ---------------------------------------------------------------- gesto di manutenzione

    /**
     * Quadrato trasparente 64dp in alto a sinistra. Inoltra ogni evento alla WebView (la vista è
     * all'origine dello stesso FrameLayout, quindi le coordinate coincidono), così i pulsanti della
     * webapp in quell'angolo funzionano. Solo se il dito resta fermo 3 s: annulla il tocco nella
     * WebView, ingoia il resto del gesto e chiama KioskController.
     */
    private inner class CornerGesture : View.OnTouchListener {
        private val slop = ViewConfiguration.get(this@MainActivity).scaledTouchSlop
        private var downX = 0f
        private var downY = 0f
        private var fired = false
        private val fire = Runnable {
            fired = true
            val now = android.os.SystemClock.uptimeMillis()
            val cancel = MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, downX, downY, 0)
            webView.dispatchTouchEvent(cancel)
            cancel.recycle()
            KioskController.onMaintenanceGesture(this@MainActivity)
        }

        @SuppressLint("ClickableViewAccessibility")
        override fun onTouch(v: View, event: MotionEvent): Boolean {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    fired = false
                    downX = event.x
                    downY = event.y
                    main.postDelayed(fire, HOLD_MS)
                }
                MotionEvent.ACTION_POINTER_DOWN -> main.removeCallbacks(fire)
                MotionEvent.ACTION_MOVE ->
                    if (abs(event.x - downX) > slop || abs(event.y - downY) > slop) main.removeCallbacks(fire)
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> main.removeCallbacks(fire)
            }
            if (!fired) webView.dispatchTouchEvent(event)
            return true
        }
    }

    companion object {
        private const val OFFLINE_ASSET = "offline.html"
        private const val OFFLINE_BASE = "about:blank"
        private const val RETRY_MS = 5_000L
        private const val HOLD_MS = 3_000L
        private const val STATE_HOME = "loaded_home"
        private const val PROBE_TIMEOUT_MS = 3_000

        /** Il server risponde (qualsiasi codice sotto 500)? Da chiamare fuori dal main thread. */
        fun isReachable(url: String): Boolean = try {
            val c = URL(url).openConnection() as HttpURLConnection
            c.connectTimeout = PROBE_TIMEOUT_MS
            c.readTimeout = PROBE_TIMEOUT_MS
            c.requestMethod = "GET"
            c.instanceFollowRedirects = true
            try {
                c.responseCode in 1..499
            } finally {
                c.disconnect()
            }
        } catch (e: Exception) {
            false
        }
    }
}
