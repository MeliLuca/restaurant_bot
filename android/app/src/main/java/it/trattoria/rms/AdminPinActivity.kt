package it.trattoria.rms

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * PIN admin del kiosk (sessione B). Si apre dal gesto di manutenzione quando l'app è
 * Device Owner (non da adb: l'activity non è esportata).
 *
 * - Nessun PIN salvato → lo fa creare (4–8 cifre, due volte).
 * - Altrimenti chiede il PIN; 5 errori → blocco di 60 s.
 * - PIN corretto → Impostazioni server / Esci dal kiosk / Rimuovi Device Owner / Annulla.
 */
class AdminPinActivity : AppCompatActivity() {

    private enum class Mode { CREATE, CONFIRM, ENTER, ACTIONS }

    private lateinit var store: PinStore
    private lateinit var message: TextView
    private lateinit var pinDots: TextView
    private lateinit var keypad: LinearLayout
    private lateinit var cancelPin: Button
    private lateinit var actions: LinearLayout

    private var mode = Mode.ENTER
    private val typed = StringBuilder()
    private var firstPin: String? = null

    private val handler = Handler(Looper.getMainLooper())
    private val lockTicker = Runnable { refreshLock() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_admin_pin)
        store = PinStore(getSharedPreferences(PinStore.PREFS_NAME, Context.MODE_PRIVATE))

        message = findViewById(R.id.message)
        pinDots = findViewById(R.id.pinDots)
        keypad = findViewById(R.id.keypad)
        cancelPin = findViewById(R.id.cancelPin)
        actions = findViewById(R.id.actions)

        buildKeypad()
        cancelPin.setOnClickListener { finish() }
        findViewById<Button>(R.id.actionSettings).setOnClickListener {
            startActivity(Intent(this, SetupActivity::class.java))
            finish()
        }
        findViewById<Button>(R.id.actionExit).setOnClickListener {
            KioskController.exitKiosk(this)
            Toast.makeText(this, R.string.kiosk_exit_done, Toast.LENGTH_LONG).show()
            finish()
        }
        findViewById<Button>(R.id.actionRelease).setOnClickListener { confirmRelease() }
        findViewById<Button>(R.id.actionCancel).setOnClickListener { finish() }

        setMode(if (store.hasPin()) Mode.ENTER else Mode.CREATE)
    }

    override fun onResume() {
        super.onResume()
        if (mode == Mode.ENTER) refreshLock()
    }

    override fun onPause() {
        super.onPause()
        handler.removeCallbacks(lockTicker)
    }

    // ---- UI ----

    private fun buildKeypad() {
        val rows = listOf(
            listOf("1", "2", "3"),
            listOf("4", "5", "6"),
            listOf("7", "8", "9"),
            listOf(DEL, "0", OK),
        )
        val dp = resources.displayMetrics.density
        for (row in rows) {
            val line = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            for (key in row) {
                val btn = Button(this).apply {
                    text = when (key) {
                        DEL -> getString(R.string.kiosk_key_delete)
                        OK -> getString(R.string.kiosk_key_ok)
                        else -> key
                    }
                    isAllCaps = false
                    textSize = if (key.length == 1) 28f else 18f
                    setTextColor(0xFFFAFAFA.toInt())
                    backgroundTintList = android.content.res.ColorStateList.valueOf(
                        if (key == OK) 0xFF15803D.toInt() else 0xFF27272A.toInt(),
                    )
                    setOnClickListener { onKey(key) }
                }
                line.addView(btn, LinearLayout.LayoutParams(0, (76 * dp).toInt(), 1f).apply {
                    val m = (4 * dp).toInt()
                    setMargins(m, m, m, m)
                })
            }
            keypad.addView(line)
        }
    }

    private fun setMode(newMode: Mode, note: String? = null) {
        mode = newMode
        typed.clear()
        renderDots()
        val entering = newMode != Mode.ACTIONS
        keypad.visibility = if (entering) View.VISIBLE else View.GONE
        pinDots.visibility = if (entering) View.VISIBLE else View.GONE
        cancelPin.visibility = if (entering) View.VISIBLE else View.GONE
        actions.visibility = if (entering) View.GONE else View.VISIBLE
        // "Rimuovi Device Owner" ha senso solo se lo siamo davvero.
        findViewById<Button>(R.id.actionRelease).visibility =
            if (KioskController.isDeviceOwner(this)) View.VISIBLE else View.GONE

        val prompt = when (newMode) {
            Mode.CREATE -> getString(R.string.kiosk_pin_create)
            Mode.CONFIRM -> getString(R.string.kiosk_pin_confirm)
            Mode.ENTER -> getString(R.string.kiosk_pin_enter)
            Mode.ACTIONS -> getString(R.string.kiosk_actions_title)
        }
        message.text = if (note != null) "$note\n$prompt" else prompt
        if (newMode == Mode.ENTER) refreshLock()
    }

    private fun renderDots() {
        pinDots.text = "●".repeat(typed.length)
    }

    /**
     * Se è attivo il blocco mostra il conto alla rovescia (aggiornato ogni secondo),
     * disabilita il tastierino e ritorna true. Quando scade riabilita tutto.
     */
    private fun refreshLock(): Boolean {
        handler.removeCallbacks(lockTicker)
        val remaining = store.lockRemainingMs(SystemClock.elapsedRealtime())
        if (remaining > 0) {
            val secs = ((remaining + 999) / 1000).toInt()
            message.text = getString(R.string.kiosk_pin_locked, secs)
            setKeypadEnabled(false)
            handler.postDelayed(lockTicker, 1_000)
            return true
        }
        if (!keypadEnabled) {
            setKeypadEnabled(true)
            message.text = getString(R.string.kiosk_pin_enter)
        }
        return false
    }

    private var keypadEnabled = true

    private fun setKeypadEnabled(enabled: Boolean) {
        keypadEnabled = enabled
        for (i in 0 until keypad.childCount) {
            val row = keypad.getChildAt(i) as LinearLayout
            for (j in 0 until row.childCount) {
                row.getChildAt(j).isEnabled = enabled
                row.getChildAt(j).alpha = if (enabled) 1f else 0.4f
            }
        }
    }

    // ---- logica ----

    private fun onKey(key: String) {
        if (!keypadEnabled) return
        when (key) {
            DEL -> if (typed.isNotEmpty()) typed.deleteCharAt(typed.length - 1)
            OK -> {
                submit()
                return
            }
            else -> if (typed.length < PinCrypto.MAX_LEN) typed.append(key)
        }
        renderDots()
    }

    private fun submit() {
        val pin = typed.toString()
        when (mode) {
            Mode.CREATE -> {
                if (!PinCrypto.isValidFormat(pin)) {
                    setMode(Mode.CREATE, getString(R.string.kiosk_pin_too_short))
                } else {
                    firstPin = pin
                    setMode(Mode.CONFIRM)
                }
            }
            Mode.CONFIRM -> {
                if (pin == firstPin) {
                    store.setPin(pin)
                    firstPin = null
                    Toast.makeText(this, R.string.kiosk_pin_saved, Toast.LENGTH_SHORT).show()
                    setMode(Mode.ACTIONS)
                } else {
                    firstPin = null
                    setMode(Mode.CREATE, getString(R.string.kiosk_pin_mismatch))
                }
            }
            Mode.ENTER -> {
                if (pin.isEmpty()) return
                val now = SystemClock.elapsedRealtime()
                if (refreshLock()) return
                if (store.verify(pin)) {
                    store.recordSuccess()
                    setMode(Mode.ACTIONS)
                } else {
                    val left = store.recordFailure(now)
                    typed.clear()
                    renderDots()
                    if (left > 0) {
                        message.text = getString(R.string.kiosk_pin_wrong, left)
                    } else {
                        refreshLock()
                    }
                }
            }
            Mode.ACTIONS -> Unit
        }
    }

    private fun confirmRelease() {
        AlertDialog.Builder(this)
            .setTitle(R.string.kiosk_release_title)
            .setMessage(R.string.kiosk_release_message)
            .setNegativeButton(R.string.kiosk_action_cancel, null)
            .setPositiveButton(R.string.kiosk_release_confirm) { _, _ ->
                val ok = KioskController.releaseDeviceOwner(this)
                Toast.makeText(
                    this,
                    if (ok) R.string.kiosk_release_done else R.string.kiosk_release_failed,
                    Toast.LENGTH_LONG,
                ).show()
                if (ok) finish()
            }
            .show()
    }

    private companion object {
        const val DEL = "DEL"
        const val OK = "OK"
    }
}

/** Hash del PIN e regole di formato. Puro JVM (testabile senza Android). */
internal object PinCrypto {
    const val MIN_LEN = 4
    const val MAX_LEN = 8

    fun isValidFormat(pin: String): Boolean =
        pin.length in MIN_LEN..MAX_LEN && pin.all { it in '0'..'9' }

    fun newSalt(): ByteArray = ByteArray(16).also { SecureRandom().nextBytes(it) }

    fun hash(pin: String, salt: ByteArray): ByteArray =
        MessageDigest.getInstance("SHA-256").run {
            update(salt)
            update(pin.toByteArray(Charsets.UTF_8))
            digest()
        }

    /** Confronto a tempo costante. */
    fun matches(pin: String, salt: ByteArray, expected: ByteArray): Boolean =
        MessageDigest.isEqual(hash(pin, salt), expected)

    fun toHex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }

    fun fromHex(hex: String): ByteArray? {
        if (hex.length % 2 != 0) return null
        return try {
            ByteArray(hex.length / 2) { hex.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
        } catch (e: NumberFormatException) {
            null
        }
    }
}

/**
 * Regola dei tentativi: dopo [maxAttempts] errori consecutivi blocca per [lockMs].
 * Il tempo è `SystemClock.elapsedRealtime()`, che riparte da 0 al riavvio: [normalize]
 * riporta a [lockMs] un blocco salvato prima di un riavvio e cancella quelli scaduti.
 * Puro JVM (testabile senza Android).
 */
internal class PinLockout(val maxAttempts: Int = 5, val lockMs: Long = 60_000) {
    data class State(val failures: Int = 0, val lockedUntil: Long = 0)

    fun remainingMs(state: State, now: Long): Long =
        (normalize(state, now).lockedUntil - now).coerceAtLeast(0)

    /**
     * Blocco scaduto → azzerato. Blocco più lungo di [lockMs] (l'orologio è ripartito
     * dopo un riavvio) → riparte da adesso per [lockMs], così finisce davvero.
     */
    fun normalize(state: State, now: Long): State = when {
        state.lockedUntil == 0L -> state
        state.lockedUntil <= now -> state.copy(lockedUntil = 0)
        state.lockedUntil - now > lockMs -> state.copy(lockedUntil = now + lockMs)
        else -> state
    }

    /** Dopo il blocco si riparte da zero errori. */
    fun onFailure(state: State, now: Long): State {
        val failures = state.failures + 1
        return if (failures >= maxAttempts) State(0, now + lockMs) else State(failures, 0)
    }

    fun onSuccess(): State = State()

    fun attemptsLeft(state: State): Int = maxAttempts - state.failures
}

/** Persistenza nelle SharedPreferences `kiosk`. */
internal class PinStore(private val prefs: SharedPreferences) {
    private val lockout = PinLockout()

    fun hasPin(): Boolean = prefs.contains(KEY_HASH) && prefs.contains(KEY_SALT)

    fun setPin(pin: String) {
        val salt = PinCrypto.newSalt()
        prefs.edit()
            .putString(KEY_SALT, PinCrypto.toHex(salt))
            .putString(KEY_HASH, PinCrypto.toHex(PinCrypto.hash(pin, salt)))
            .putInt(KEY_FAILURES, 0)
            .putLong(KEY_LOCKED_UNTIL, 0)
            .apply()
    }

    fun verify(pin: String): Boolean {
        val salt = prefs.getString(KEY_SALT, null)?.let(PinCrypto::fromHex) ?: return false
        val hash = prefs.getString(KEY_HASH, null)?.let(PinCrypto::fromHex) ?: return false
        return PinCrypto.matches(pin, salt, hash)
    }

    fun lockRemainingMs(now: Long): Long {
        val current = state()
        val fixed = lockout.normalize(current, now)
        if (fixed != current) save(fixed)
        return lockout.remainingMs(fixed, now)
    }

    /** Ritorna i tentativi rimasti prima del blocco (0 = appena bloccato). */
    fun recordFailure(now: Long): Int {
        val next = lockout.onFailure(lockout.normalize(state(), now), now)
        save(next)
        return if (next.lockedUntil > 0) 0 else lockout.attemptsLeft(next)
    }

    fun recordSuccess() = save(lockout.onSuccess())

    private fun state() = PinLockout.State(
        prefs.getInt(KEY_FAILURES, 0),
        prefs.getLong(KEY_LOCKED_UNTIL, 0),
    )

    private fun save(s: PinLockout.State) {
        prefs.edit().putInt(KEY_FAILURES, s.failures).putLong(KEY_LOCKED_UNTIL, s.lockedUntil).apply()
    }

    companion object {
        const val PREFS_NAME = "kiosk"
        private const val KEY_SALT = "admin_pin_salt"
        private const val KEY_HASH = "admin_pin_hash"
        private const val KEY_FAILURES = "admin_pin_failures"
        private const val KEY_LOCKED_UNTIL = "admin_pin_locked_until"
    }
}
