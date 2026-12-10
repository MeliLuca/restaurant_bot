package it.trattoria.rms

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Foreground service senza lavoro proprio: tiene il processo (e quindi la WebView di MainActivity,
 * con la sua connessione realtime) a priorità "primo piano" mentre l'app è in background, così i
 * messaggi chat arrivano e diventano notifiche native.
 *
 * Senza WebView non serve a niente: START_NOT_STICKY (il sistema non lo riavvia da solo dopo aver
 * ucciso il processo) e si ferma quando l'attività viene distrutta o il task rimosso dai recenti,
 * così "ricezione messaggi" non resta mai visibile senza nessuno che riceva.
 */
class KeepAliveService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Notifications.ensureChannels(this)
        val open = PendingIntent.getActivity(
            this, 0, Notifications.openAppIntent(this, null),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val n = NotificationCompat.Builder(this, Notifications.CHANNEL_KEEPALIVE)
            .setSmallIcon(R.drawable.ic_stat_logo)
            .setContentTitle(getString(R.string.keepalive_title))
            .setOngoing(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(open)
            .build()
        // Il tipo specialUse esiste ed è obbligatorio solo da API 34; prima (es. Android 10) si ignora.
        val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
        ServiceCompat.startForeground(this, Notifications.KEEPALIVE_ID, n, type)
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    companion object {
        /** Da chiamare solo con un'attività in primo piano (limiti di avvio FGS da background). */
        fun start(ctx: Context) {
            try {
                ContextCompat.startForegroundService(ctx, Intent(ctx, KeepAliveService::class.java))
            } catch (e: Exception) {
                // Es. ForegroundServiceStartNotAllowedException: si riprova al prossimo onResume.
            }
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, KeepAliveService::class.java))
        }
    }
}
