package it.trattoria.rms

import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import java.net.HttpURLConnection
import java.net.URL

/** Indirizzo server + pagina iniziale, salvati in Prefs. MainActivity ricarica in onResume se cambiano. */
class SetupActivity : AppCompatActivity() {

    private lateinit var prefs: Prefs
    private lateinit var server: EditText
    private lateinit var group: RadioGroup
    private lateinit var customPath: EditText
    private lateinit var result: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_setup)
        prefs = Prefs(this)

        server = findViewById(R.id.server)
        group = findViewById(R.id.start_group)
        customPath = findViewById(R.id.custom_path)
        result = findViewById(R.id.test_result)

        findViewById<TextView>(R.id.version).text = getString(R.string.setup_version, versionName())

        if (savedInstanceState == null) {
            server.setText(prefs.serverUrl.removePrefix("http://"))
            val path = prefs.startPath
            when (path) {
                PATH_FLOOR -> group.check(R.id.start_floor)
                PATH_KITCHEN -> group.check(R.id.start_kitchen)
                PATH_POS -> group.check(R.id.start_pos)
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
        R.id.start_kitchen -> PATH_KITCHEN
        R.id.start_pos -> PATH_POS
        R.id.start_custom -> Prefs.normalizePath(customPath.text.toString())
        else -> PATH_FLOOR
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
        finish()
    }

    private fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
    } catch (e: Exception) {
        "?"
    }

    companion object {
        const val PATH_FLOOR = "/floor-plan"
        const val PATH_KITCHEN = "/kitchen"
        const val PATH_POS = "/pos"
        private const val TIMEOUT_MS = 3_000
        private const val COLOR_OK = 0xFF4ADE80.toInt()
        private const val COLOR_ERR = 0xFFF87171.toInt()
        private const val COLOR_MUTED = 0xFFA1A1AA.toInt()
    }
}
