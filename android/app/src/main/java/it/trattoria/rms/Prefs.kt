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

    /** Es. `/m/tables`. Sempre con lo slash iniziale. */
    var startPath: String
        get() = sp.getString(KEY_PATH, DEFAULT_PATH) ?: DEFAULT_PATH
        set(value) = sp.edit().putString(KEY_PATH, normalizePath(value)).apply()

    val isConfigured: Boolean get() = serverUrl.isNotBlank()

    /** Foreground service "Trattoria attiva" per ricevere i messaggi con l'app in background. */
    var backgroundNotifications: Boolean
        get() = sp.getBoolean(KEY_BG_NOTIF, true)
        set(value) = sp.edit().putBoolean(KEY_BG_NOTIF, value).apply()

    /** Richiesta di esenzione dall'ottimizzazione batteria già mostrata (una volta sola). */
    var batteryPromptShown: Boolean
        get() = sp.getBoolean(KEY_BATTERY_ASKED, false)
        set(value) = sp.edit().putBoolean(KEY_BATTERY_ASKED, value).apply()

    /** Permesso notifiche (API 33+) già chiesto una volta. */
    var notificationPermissionAsked: Boolean
        get() = sp.getBoolean(KEY_NOTIF_ASKED, false)
        set(value) = sp.edit().putBoolean(KEY_NOTIF_ASKED, value).apply()

    /**
     * Migrazione una tantum (v0.2.0): la vecchia pagina iniziale predefinita era `/floor-plan`
     * (interfaccia desktop). Sui telefoni (smallest width < 600dp) la si porta a `/m/tables`.
     * Il flag si imposta al primo avvio qualunque sia l'esito, così chi poi sceglie apposta
     * "Sala (desktop)" su un telefono non viene più cambiato.
     */
    fun migrateStartPath(smallestWidthDp: Int) {
        if (sp.getBoolean(KEY_MIGRATED_PHONE_PATH, false)) return
        val e = sp.edit().putBoolean(KEY_MIGRATED_PHONE_PATH, true)
        if (sp.getString(KEY_PATH, null) == PATH_FLOOR && smallestWidthDp < PHONE_MAX_DP) {
            e.putString(KEY_PATH, PATH_PHONE)
        }
        e.commit()
    }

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
        private const val KEY_BG_NOTIF = "bg_notifications"
        private const val KEY_BATTERY_ASKED = "battery_prompt_shown"
        private const val KEY_NOTIF_ASKED = "notif_permission_asked"
        private const val KEY_MIGRATED_PHONE_PATH = "migrated_phone_start_path"
        private const val PHONE_MAX_DP = 600

        const val PATH_PHONE = "/m/tables"
        const val PATH_KITCHEN = "/kitchen"
        const val PATH_POS = "/pos"
        const val PATH_FLOOR = "/floor-plan"
        const val DEFAULT_PATH = PATH_PHONE
        const val DEFAULT_PORT = 3000

        /**
         * Ambiente del server, dalla porta: sul Mac la produzione (./rms prod) è su 3000,
         * lo sviluppo (./rms dev) su 3001. Vuoto per qualsiasi altra porta.
         */
        fun environmentLabel(serverUrl: String): String = when (Uri.parse(serverUrl).port) {
            3000 -> "PROD"
            3001 -> "DEV"
            else -> ""
        }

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
