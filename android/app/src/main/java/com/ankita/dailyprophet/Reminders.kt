package com.ankita.dailyprophet

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Habit and task reminders as real Android notifications.
 * The web app sends the next 7 days of reminders (each fires once); Done is queued for the web
 * app to apply, Snooze re-posts the same reminder once, after 15 minutes or 1 hour.
 */
object Reminders {
    const val CHANNEL = "reminders"
    private const val PREFS = "dp_reminders"
    private const val ACTION_DONE = "com.ankita.dailyprophet.DONE"
    private const val ACTION_SNOOZE = "com.ankita.dailyprophet.SNOOZE"

    fun ensureChannel(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 26) {
            val ch = NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH)
            ch.description = "Habit and task reminders from Daily Prophet"
            ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
    }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Replace every scheduled alarm with this list: [{id, at (epoch ms), title, body, habitId?, date?, itemId?, kind?}]. */
    @Synchronized
    fun schedule(ctx: Context, json: String) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        val old = runCatching { JSONArray(prefs(ctx).getString("scheduled", "[]")) }.getOrDefault(JSONArray())
        for (i in 0 until old.length()) am.cancel(alarmIntent(ctx, old.getJSONObject(i)))
        val list = runCatching { JSONArray(json) }.getOrDefault(JSONArray())
        val fired = prefs(ctx).getStringSet("fired", emptySet())!!
        val now = System.currentTimeMillis()
        for (i in 0 until list.length()) {
            val r = list.getJSONObject(i)
            val at = r.optLong("at")
            if (r.getString("id") in fired || at < now - 60_000) continue
            setAlarm(ctx, am, maxOf(at, now + 1000), alarmIntent(ctx, r))
        }
        prefs(ctx).edit().putString("scheduled", list.toString()).apply()
    }

    fun reschedule(ctx: Context) = schedule(ctx, prefs(ctx).getString("scheduled", "[]")!!)

    private fun setAlarm(ctx: Context, am: AlarmManager, at: Long, pi: PendingIntent) {
        val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    private fun alarmIntent(ctx: Context, r: JSONObject): PendingIntent {
        val i = Intent(ctx, ReminderReceiver::class.java)
            .setAction("dp.remind." + r.getString("id"))
            .putExtra("json", r.toString())
        return PendingIntent.getBroadcast(ctx, r.getString("id").hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /** Post the notification (once per reminder id). */
    fun show(ctx: Context, r: JSONObject) {
        val id = r.getString("id")
        val p = prefs(ctx)
        val fired = (p.getStringSet("fired", emptySet())!! + id).toList().takeLast(300).toSet()
        p.edit().putStringSet("fired", fired).apply()

        val notifId = id.hashCode()
        val open = PendingIntent.getActivity(
            ctx, notifId, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val b = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("⏰ " + r.optString("title"))
            .setContentText(r.optString("body"))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open)

        val isNumberHabit = r.has("habitId") && r.optString("kind", "check") != "check"
        if (isNumberHabit) {
            // Water, protein… need a number: open the Habits page instead of a blind “Done”.
            val log = PendingIntent.getActivity(
                ctx, notifId + 1, Intent(ctx, MainActivity::class.java).putExtra(MainActivity.EXTRA_ROUTE, "habits").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            b.addAction(0, "Log it", log)
        } else b.addAction(0, "✓ Done", actionIntent(ctx, ACTION_DONE, r, notifId, 0))
        b.addAction(0, "Snooze 15m", actionIntent(ctx, ACTION_SNOOZE, r, notifId, 15))
        b.addAction(0, "1h", actionIntent(ctx, ACTION_SNOOZE, r, notifId, 60))

        if (Build.VERSION.SDK_INT < 33 || ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            NotificationManagerCompat.from(ctx).notify(notifId, b.build())
        }
    }

    private fun actionIntent(ctx: Context, action: String, r: JSONObject, notifId: Int, minutes: Int): PendingIntent {
        val i = Intent(ctx, ReminderActionReceiver::class.java).setAction(action)
            .putExtra("json", r.toString()).putExtra("notifId", notifId).putExtra("minutes", minutes)
        return PendingIntent.getBroadcast(ctx, notifId * 31 + minutes + action.length, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun handleAction(ctx: Context, intent: Intent) {
        val r = JSONObject(intent.getStringExtra("json") ?: return)
        NotificationManagerCompat.from(ctx).cancel(intent.getIntExtra("notifId", 0))
        when (intent.action) {
            ACTION_DONE -> queueAction(ctx, JSONObject().put("action", "done").put("id", r.getString("id"))
                .put("habitId", r.optString("habitId", "")).put("date", r.optString("date", "")).put("itemId", r.optString("itemId", "")))
            ACTION_SNOOZE -> {
                val minutes = intent.getIntExtra("minutes", 15)
                val snoozed = JSONObject(r.toString())
                    .put("id", r.getString("id").removeSuffix(".snz") + ".snz" + System.currentTimeMillis())
                    .put("at", System.currentTimeMillis() + minutes * 60_000L)
                setAlarm(ctx, ctx.getSystemService(AlarmManager::class.java), snoozed.getLong("at"), alarmIntent(ctx, snoozed))
            }
        }
    }

    @Synchronized
    private fun queueAction(ctx: Context, a: JSONObject) {
        val arr = runCatching { JSONArray(prefs(ctx).getString("actions", "[]")) }.getOrDefault(JSONArray())
        arr.put(a.apply { if (optString("habitId").isEmpty()) remove("habitId"); if (optString("itemId").isEmpty()) remove("itemId") })
        prefs(ctx).edit().putString("actions", arr.toString()).apply()
    }

    /** Done taps waiting for the web app to apply (called on resume and every 20 s while open). */
    @Synchronized
    fun takeActions(ctx: Context): String {
        val a = prefs(ctx).getString("actions", "[]")!!
        prefs(ctx).edit().putString("actions", "[]").apply()
        return a
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        intent.getStringExtra("json")?.let { Reminders.show(ctx, JSONObject(it)) }
    }
}

class ReminderActionReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) = Reminders.handleAction(ctx, intent)
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) = Reminders.reschedule(ctx)
}
