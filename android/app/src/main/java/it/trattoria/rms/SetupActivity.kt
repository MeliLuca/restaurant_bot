package it.trattoria.rms

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.webkit.WebView
import android.widget.Button
import android.widget.EditText
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import java.net.HttpURLConnection
import java.net.URL

/** Indirizzo server + pagina iniziale, salvati in Prefs. MainActivity ricarica in onResume se cambiano. */
class SetupActivity : AppCompatActivity() {

    private lateinit var prefs: Prefs
    private lateinit var server: EditText
    private lateinit var group: RadioGroup
    private lateinit var customPath: EditText
    private lateinit var result: TextView
    private lateinit var bgNotifications: SwitchCompat

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_setup)
        prefs = Prefs(this)

        server = findViewById(R.id.server)
        group = findViewById(R.id.start_group)
        customPath = findViewById(R.id.custom_path)
        result = findViewById(R.id.test_result)
        bgNotifications = findViewById(R.id.bg_notifications)

        findViewById<TextView>(R.id.version).text = getString(R.string.setup_version, versionName())

        showWebViewWarningIfOld()

        if (savedInstanceState == null) {
            server.setText(prefs.serverUrl.removePrefix("http://"))
            bgNotifications.isChecked = prefs.backgroundNotifications
            val path = prefs.startPath
            when (path) {
                Prefs.PATH_PHONE -> group.check(R.id.start_phone)
                Prefs.PATH_FLOOR -> group.check(R.id.start_floor)
                Prefs.PATH_KITCHEN -> group.check(R.id.start_kitchen)
                Prefs.PATH_POS -> group.check(R.id.start_pos)
                else -> {
                    group.check(R.id.start_custom)
                    customPath.setText(path)
                }
            }
        }
        updateCustomVisibility()
        group.setOnCheckedChangeListener { _, _ -> updateCustomVisibility() }

        findViewById<Button>(R.id.test).setOnClickListener { testConnection() }
        findViewById<Button>(R.id.save).setOnClickListener { save() }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Al primo avvio non si può tornare a una WebView senza server.
                if (prefs.isConfigured) finish()
                else Toast.makeText(this@SetupActivity, R.string.setup_need_server, Toast.LENGTH_SHORT).show()
            }
        })
    }

    private fun updateCustomVisibility() {
        customPath.visibility = if (group.checkedRadioButtonId == R.id.start_custom) View.VISIBLE else View.GONE
    }

    private fun selectedPath(): String = when (group.checkedRadioButtonId) {
        R.id.start_floor -> Prefs.PATH_FLOOR
        R.id.start_kitchen -> Prefs.PATH_KITCHEN
        R.id.start_pos -> Prefs.PATH_POS
        R.id.start_custom -> Prefs.normalizePath(customPath.text.toString())
        else -> Prefs.PATH_PHONE
    }

    // ---------------------------------------------------------------- WebView vecchia

    /** Non blocca nulla: solo un avviso con il link al Play Store del pacchetto WebView in uso. */
    private fun showWebViewWarningIfOld() {
        val pkg = WebView.getCurrentWebViewPackage() ?: return
        val major = webViewMajor(pkg.versionName) ?: return
        if (major >= MIN_WEBVIEW_MAJOR) return
        findViewById<View>(R.id.webview_warning).visibility = View.VISIBLE
        findViewById<TextView>(R.id.webview_warning_text).text = getString(R.string.setup_webview_old, major)
        findViewById<Button>(R.id.webview_update).setOnClickListener { openStore(pkg.packageName) }
    }

    private fun openStore(packageName: String) {
        val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$packageName"))
        val web = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$packageName"))
        for (i in listOf(market, web)) {
            try {
                startActivity(i)
                return
            } catch (e: ActivityNotFoundException) {
                // prova il successivo
            } catch (e: SecurityException) {
                // es. bloccato in kiosk
            }
        }
        Toast.makeText(this, R.string.setup_webview_update, Toast.LENGTH_SHORT).show()
    }

    private fun normalizedServerOrError(): String? {
        val url = Prefs.normalizeServer(server.text.toString())
        if (url == null) server.error = getString(R.string.setup_invalid_server)
        return url
    }

    private fun testConnection() {
        val base = normalizedServerOrError() ?: return
        val target = base + selectedPath()
        result.setTextColor(COLOR_MUTED)
        result.text = getString(R.string.setup_testing)
        Thread {
            val (message, color) = try {
                val c = URL(target).openConnection() as HttpURLConnection
                c.connectTimeout = TIMEOUT_MS
                c.readTimeout = TIMEOUT_MS
                c.requestMethod = "GET"
                val code = try { c.responseCode } finally { c.disconnect() }
                if (code in 200..399) getString(R.string.setup_test_ok, code) to COLOR_OK
                else getString(R.string.setup_test_http_error, code) to COLOR_ERR
            } catch (e: Exception) {
                getString(R.string.setup_test_fail, e.javaClass.simpleName) to COLOR_ERR
            }
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                result.setTextColor(color)
                result.text = message
            }
        }.start()
    }

    private fun save() {
        val base = normalizedServerOrError() ?: return
        prefs.save(base, selectedPath())
        prefs.backgroundNotifications = bgNotifications.isChecked
        // Avvio/arresto qui (siamo in primo piano). MainActivity lo riavvia comunque in onResume.
        if (bgNotifications.isChecked) KeepAliveService.start(this) else KeepAliveService.stop(this)
        askBatteryExemptionOnce()
        finish()
    }

    /**
     * Dopo il primo salvataggio riuscito chiede una volta l'esclusione dall'ottimizzazione batteria:
     * su OnePlus/Xiaomi senza di essa il sistema chiude l'app in background anche col servizio attivo.
     */
    @SuppressLint("BatteryLife")
    private fun askBatteryExemptionOnce() {
        if (prefs.batteryPromptShown) return
        prefs.batteryPromptShown = true
        val pm = getSystemService(PowerManager::class.java)
        if (pm.isIgnoringBatteryOptimizations(packageName)) return
        try {
            startActivity(
                Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")),
            )
        } catch (e: Exception) {
            // Nessuna schermata di sistema (o bloccata in kiosk): istruzioni manuali in docs/android.md.
        }
    }

    private fun webViewMajor(versionName: String?): Int? =
        versionName?.substringBefore('.')?.trim()?.toIntOrNull()

    private fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
    } catch (e: Exception) {
        "?"
    }

    companion object {
        /** Sotto questa versione (Chrome 108) la webapp usa il CSS di ripiego e può rendere male. */
        private const val MIN_WEBVIEW_MAJOR = 108
        private const val TIMEOUT_MS = 3_000
        private const val COLOR_OK = 0xFF4ADE80.toInt()
        private const val COLOR_ERR = 0xFFF87171.toInt()
        private const val COLOR_MUTED = 0xFFA1A1AA.toInt()
    }
}
