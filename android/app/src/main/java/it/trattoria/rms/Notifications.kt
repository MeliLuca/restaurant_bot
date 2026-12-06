package it.trattoria.rms

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.concurrent.atomic.AtomicInteger

/** Canali e notifiche native: messaggi chat (alta priorità) e servizio "Trattoria attiva" (bassa). */
object Notifications {
    const val CHANNEL_CHAT = "chat_messages"
    const val CHANNEL_KEEPALIVE = "keepalive"
    const val KEEPALIVE_ID = 1
    const val EXTRA_PATH = "it.trattoria.rms.extra.PATH"

    private const val GROUP_CHAT = "it.trattoria.rms.CHAT"
    private const val MAX_TEXT = 500

    /** Id distinti per ogni messaggio (1 è riservato al servizio). */
    private val nextId = AtomicInteger(1000)

    fun ensureChannels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val chat = NotificationChannel(
            CHANNEL_CHAT,
            ctx.getString(R.string.channel_chat),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 250, 150, 250)
            // Suono predefinito delle notifiche: lo imposta già IMPORTANCE_HIGH.
        }
        val keepAlive = NotificationChannel(
            CHANNEL_KEEPALIVE,
            ctx.getString(R.string.channel_keepalive),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            setShowBadge(false)
        }
        nm.createNotificationChannels(listOf(chat, keepAlive))
    }

    /** Solo percorsi interni del server: "/qualcosa", mai "//host" (URL senza schema). */
    fun safePath(path: String?): String? =
        path?.trim()?.takeIf { it.startsWith("/") && !it.startsWith("//") && !it.startsWith("/\\") }

    /** Intent che porta MainActivity in primo piano (singleTask → onNewIntent) e apre [path]. */
    fun openAppIntent(ctx: Context, path: String?): Intent =
        Intent(ctx, MainActivity::class.java)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .apply { safePath(path)?.let { putExtra(EXTRA_PATH, it) } }

    fun showChat(ctx: Context, title: String, body: String, path: String?) {
        ensureChannels(ctx)
        val id = nextId.getAndIncrement()
        val intent = openAppIntent(ctx, path)
            // Data unica: gli intent che differiscono solo negli extra sarebbero lo stesso PendingIntent.
            .setData(Uri.parse("trattoria://notification/$id"))
        val pi = PendingIntent.getActivity(
            ctx, id, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val text = body.take(MAX_TEXT)
        val n = NotificationCompat.Builder(ctx, CHANNEL_CHAT)
            .setSmallIcon(R.drawable.ic_stat_chat)
            .setContentTitle(title.take(MAX_TEXT).ifBlank { ctx.getString(R.string.app_name) })
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setGroup(GROUP_CHAT)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        try {
            NotificationManagerCompat.from(ctx).notify(id, n)
        } catch (e: SecurityException) {
            // API 33+ senza POST_NOTIFICATIONS: niente notifica, la webapp funziona lo stesso.
        }
    }
}
