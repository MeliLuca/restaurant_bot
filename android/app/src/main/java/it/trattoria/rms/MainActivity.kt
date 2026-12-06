package it.trattoria.rms

import android.os.Bundle
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/**
 * STUB (scaffold). Sessione A: WebView fullscreen immersive sul server in LAN.
 *
 * Contratto con la sessione B (kiosk):
 *  - in onCreate chiamare  KioskController.onAppStart(this)
 *  - sulla pressione lunga di 3 s nell'angolo in alto a sinistra chiamare
 *    KioskController.onMaintenanceGesture(this)
 */
class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply { text = getString(R.string.app_name) })
        KioskController.onAppStart(this)
    }
}
