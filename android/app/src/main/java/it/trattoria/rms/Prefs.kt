package it.trattoria.rms

import android.content.Context
import android.net.Uri

/**
 * Impostazioni del guscio: indirizzo del server in LAN e pagina iniziale.
 * Letto sempre "fresco" (nessuna cache), così MainActivity vede subito le modifiche di SetupActivity.
 */
class Prefs(context: Context) {
    private val sp = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** Es. `http://192.168.1.20:3000` (senza slash finale). Vuoto se non configurato. */
    var serverUrl: String
        get() = sp.getString(KEY_SERVER, "") ?: ""
        set(value) = sp.edit().putString(KEY_SERVER, value).apply()

    /** Es. `/floor-plan`. Sempre con lo slash iniziale. */
    var startPath: String
        get() = sp.getString(KEY_PATH, DEFAULT_PATH) ?: DEFAULT_PATH
        set(value) = sp.edit().putString(KEY_PATH, normalizePath(value)).apply()

    val isConfigured: Boolean get() = serverUrl.isNotBlank()

    /** URL completo della pagina iniziale, o null se manca il server. */
    val homeUrl: String? get() = if (isConfigured) serverUrl + startPath else null

    /** Salva tutto in un colpo solo (commit sincrono: MainActivity lo rilegge subito dopo). */
    fun save(server: String, path: String) {
        sp.edit()
            .putString(KEY_SERVER, server)
            .putString(KEY_PATH, normalizePath(path))
            .commit()
    }

    companion object {
        private const val FILE = "rms_shell"
        private const val KEY_SERVER = "server_url"
        private const val KEY_PATH = "start_path"
        const val DEFAULT_PATH = "/floor-plan"
        const val DEFAULT_PORT = 3000

        /**
         * `192.168.1.20` → `http://192.168.1.20:3000`
         * `http://192.168.1.20:8080/qualcosa` → `http://192.168.1.20:8080`
         * Restituisce null se l'indirizzo non è valido.
         */
        fun normalizeServer(input: String): String? {
            var s = input.trim().trimEnd('/')
            if (s.isEmpty()) return null
            if (!s.contains("://")) s = "http://$s"
            val uri = Uri.parse(s)
            val scheme = uri.scheme?.lowercase()
            if (scheme != "http" && scheme != "https") return null
            val host = uri.host?.takeIf { it.isNotBlank() } ?: return null
            if (host.any { it.isWhitespace() }) return null
            val port = when {
                uri.port in 1..65535 -> uri.port
                scheme == "https" -> -1
                else -> DEFAULT_PORT
            }
            val hostPart = if (host.contains(':')) "[$host]" else host // IPv6
            return if (port > 0) "$scheme://$hostPart:$port" else "$scheme://$hostPart"
        }

        fun normalizePath(input: String): String {
            val s = input.trim()
            if (s.isEmpty()) return "/"
            return if (s.startsWith("/")) s else "/$s"
        }
    }
}
