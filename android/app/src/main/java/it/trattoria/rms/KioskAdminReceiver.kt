package it.trattoria.rms

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Receiver Device Owner: `adb shell dpm set-device-owner it.trattoria.rms/.KioskAdminReceiver`. */
class KioskAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        Log.i(TAG, "device admin abilitato")
    }

    override fun onDisabled(context: Context, intent: Intent) {
        Log.i(TAG, "device admin disabilitato")
    }

    private companion object {
        const val TAG = "KioskAdmin"
    }
}
