package it.trattoria.rms

import android.app.Activity
import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.provider.Settings
import android.util.Log

/**
 * Modalità kiosk (sessione B): lock task, launcher HOME e policy, attivi SOLO quando l'app è
 * Device Owner. Su un telefono normale (non Device Owner) tutto è no-op e il gesto di
 * manutenzione apre direttamente SetupActivity.
 *
 * ## Note di provisioning (da copiare nella documentazione)
 *
 * ### Requisiti
 * - Dispositivo appena ripristinato ai dati di fabbrica (o comunque **senza alcun account**:
 *   niente account Google, Samsung, ecc. in Impostazioni → Account). Con un account presente
 *   `dpm set-device-owner` fallisce con "Not allowed to set the device owner because there are
 *   already some accounts on the device". Il modo più semplice: reset di fabbrica, saltare il
 *   login Google nella procedura guidata, attivare Opzioni sviluppatore → Debug USB.
 * - Non devono esserci altri Device Owner / profili di lavoro già configurati.
 * - Android 8.0+ (minSdk 26). Le restrizioni HOME/Recenti/notifiche in lock task richiedono 9+.
 *
 * ### 1. Installare l'APK
 * ```
 * adb install -r app-release.apk          # oppure app/build/outputs/apk/debug/app-debug.apk
 * ```
 *
 * ### 2. Rendere l'app Device Owner
 * ```
 * adb shell dpm set-device-owner it.trattoria.rms/.KioskAdminReceiver
 * ```
 * Risposta attesa: `Success: Device owner set to package it.trattoria.rms`.
 * Alla prossima apertura l'app entra in kiosk: lock task, si registra come launcher HOME,
 * disattiva barra di stato e schermata di blocco, schermo sempre acceso in carica.
 *
 * ### 3. Impostare il PIN admin (subito, prima di consegnare il dispositivo)
 * Aprire l'app (entra in kiosk), pressione lunga di 3 s nell'angolo in alto a sinistra:
 * al primo avvio la schermata chiede di creare il PIN (4–8 cifre, digitato due volte).
 * Il PIN è salvato come SHA-256 con sale nelle preferenze `kiosk` dell'app. Se non viene
 * impostato qui, chi fa per primo il gesto lo sceglie: va impostato al provisioning.
 * NB: `adb shell am start -n it.trattoria.rms/.AdminPinActivity` NON funziona finché
 * l'activity è `exported="false"` nel manifest (la shell riceve "Permission Denial").
 *
 * ### 4. Uscire dal kiosk (manutenzione)
 * Pressione lunga di 3 s nell'angolo in alto a sinistra → PIN admin → "Esci dal kiosk".
 * L'app resta Device Owner; alla prossima apertura dell'app (o riavvio) il kiosk riparte.
 * "Impostazioni server" apre la configurazione senza uscire dal kiosk.
 * Dopo 5 PIN sbagliati la schermata si blocca per 60 s.
 *
 * ### 5. Togliere il Device Owner (dismissione, senza reset di fabbrica)
 * Gesto → PIN → "Rimuovi Device Owner" → conferma. Esce dal kiosk e chiama
 * `clearDeviceOwnerApp`; poi l'app si può disinstallare normalmente:
 * ```
 * adb uninstall it.trattoria.rms
 * ```
 * Alternativa da adb, SOLO se l'APK installato è marcato `android:testOnly="true"` (non è il
 * caso di `assembleDebug`/`assembleRelease` di questo progetto):
 * ```
 * adb shell dpm remove-active-admin it.trattoria.rms/.KioskAdminReceiver
 * ```
 * Altrimenti: pulsante qui sopra, oppure reset di fabbrica.
 *
 * ### PIN dimenticato (non verificato su dispositivo)
 * Non c'è recupero: il pacchetto Device Owner è protetto, quindi `adb shell pm clear` e la
 * disinstallazione vengono rifiutati. Serve un reset di fabbrica (poi si rifà dal punto 1),
 * a meno che l'APK sia testOnly e `dpm remove-active-admin` (punto 5) funzioni prima.
 *
 * ### Verifiche utili
 * ```
 * adb shell dumpsys device_policy | grep -A3 "Device Owner"
 * adb shell dumpsys activity activities | grep -i locktask
 * ```
 */
object KioskController {
    private const val TAG = "Kiosk"

    private fun dpm(ctx: Context): DevicePolicyManager =
        ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    private fun admin(ctx: Context) = ComponentName(ctx, KioskAdminReceiver::class.java)

    private fun homeAlias(ctx: Context) = ComponentName(ctx.packageName, "${ctx.packageName}.HomeAlias")

    fun isDeviceOwner(ctx: Context): Boolean = try {
        dpm(ctx).isDeviceOwnerApp(ctx.packageName)
    } catch (e: Exception) {
        Log.w(TAG, "isDeviceOwner check failed", e)
        false
    }

    /** Chiamato da MainActivity.onCreate. No-op se l'app non è Device Owner. */
    fun onAppStart(activity: Activity) {
        if (!isDeviceOwner(activity)) return
        try {
            val dpm = dpm(activity)
            val admin = admin(activity)

            dpm.setLockTaskPackages(admin, arrayOf(activity.packageName))
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                // Solo menu di spegnimento; niente HOME, Recenti, notifiche, keyguard.
                dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS)
            }

            activity.packageManager.setComponentEnabledSetting(
                homeAlias(activity),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP,
            )
            val homeFilter = IntentFilter(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addCategory(Intent.CATEGORY_DEFAULT)
            }
            dpm.addPersistentPreferredActivity(admin, homeFilter, homeAlias(activity))

            dpm.setKeyguardDisabled(admin, true)
            dpm.setStatusBarDisabled(admin, true)

            val stayOn = BatteryManager.BATTERY_PLUGGED_AC or
                BatteryManager.BATTERY_PLUGGED_USB or
                BatteryManager.BATTERY_PLUGGED_WIRELESS
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, stayOn.toString())

            if (!isInLockTask(activity)) activity.startLockTask()
            Log.i(TAG, "kiosk attivo")
        } catch (e: Exception) {
            Log.e(TAG, "onAppStart: impossibile attivare il kiosk", e)
        }
    }

    /** Chiamato dal gesto nascosto (pressione lunga 3 s angolo in alto a sinistra). */
    fun onMaintenanceGesture(activity: Activity) {
        val target = if (isDeviceOwner(activity)) AdminPinActivity::class.java else SetupActivity::class.java
        activity.startActivity(Intent(activity, target))
    }

    /**
     * Esce dal kiosk per manutenzione. L'app resta Device Owner: al prossimo avvio
     * di MainActivity il kiosk riparte. Da chiamare da un'activity del task bloccato.
     */
    fun exitKiosk(activity: Activity) {
        if (!isDeviceOwner(activity)) return
        val dpm = dpm(activity)
        val admin = admin(activity)
        step("stopLockTask") { activity.stopLockTask() }
        // Togliere il pacchetto dalla allowlist forza l'uscita dal lock task anche se
        // stopLockTask non è stato accettato da questa activity.
        step("clear lock task packages") { dpm.setLockTaskPackages(admin, emptyArray()) }
        step("status bar") { dpm.setStatusBarDisabled(admin, false) }
        step("keyguard") { dpm.setKeyguardDisabled(admin, false) }
        step("preferred HOME") { dpm.clearPackagePersistentPreferredActivities(admin, activity.packageName) }
        step("HomeAlias off") {
            activity.packageManager.setComponentEnabledSetting(
                homeAlias(activity),
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP,
            )
        }
        Log.i(TAG, "kiosk disattivato (manutenzione)")
    }

    /**
     * Dismissione: esce dal kiosk e rinuncia al Device Owner, così il dispositivo torna
     * normale senza reset di fabbrica. Raggiungibile solo da AdminPinActivity, con conferma.
     */
    @Suppress("DEPRECATION")
    fun releaseDeviceOwner(activity: Activity): Boolean {
        if (!isDeviceOwner(activity)) return false
        exitKiosk(activity)
        return try {
            dpm(activity).clearDeviceOwnerApp(activity.packageName)
            Log.i(TAG, "Device Owner rimosso")
            true
        } catch (e: Exception) {
            Log.e(TAG, "clearDeviceOwnerApp fallito", e)
            false
        }
    }

    private fun isInLockTask(ctx: Context): Boolean {
        val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
    }

    private inline fun step(name: String, block: () -> Unit) {
        try {
            block()
        } catch (e: Exception) {
            Log.w(TAG, "exitKiosk: $name fallito", e)
        }
    }
}
