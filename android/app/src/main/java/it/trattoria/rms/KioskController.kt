package it.trattoria.rms

import android.app.Activity
import android.content.Intent

/**
 * STUB (scaffold). Sessione B: lock task / launcher HOME / policy quando l'app è Device Owner.
 * Senza Device Owner deve restare tutto no-op.
 */
object KioskController {
    /** Chiamato da MainActivity.onCreate. */
    fun onAppStart(activity: Activity) {
        // no-op finché la sessione B non lo implementa
    }

    /** Chiamato dal gesto nascosto (pressione lunga 3 s angolo in alto a sinistra). */
    fun onMaintenanceGesture(activity: Activity) {
        activity.startActivity(Intent(activity, SetupActivity::class.java))
    }
}
