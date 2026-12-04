package expo.modules.fitbuddywidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import expo.modules.fitbuddywidget.R
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Home-screen widget: streak, water and today's workout. It only shows what the app last
 * saved; tapping it opens the app. A snapshot from an earlier day shows as a fresh day.
 */
class TodayWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = render(context, manager, ids)

  companion object {
    fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val json = context.getSharedPreferences(FitBuddyWidgetModule.PREFS, Context.MODE_PRIVATE).getString(FitBuddyWidgetModule.KEY, null)
      val data = json?.let { runCatching { JSONObject(it) }.getOrNull() }
      val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
      val fresh = data?.optString("date") == today

      val views = RemoteViews(context.packageName, R.layout.widget_today)
      if (data == null) {
        views.setTextViewText(R.id.widget_streak, "FitBuddy")
        views.setTextViewText(R.id.widget_water, "Open the app to start")
        views.setTextViewText(R.id.widget_workout, "")
      } else {
        val streak = data.optInt("streak")
        val water = if (fresh) data.optInt("water") else 0
        val goal = data.optInt("waterGoal", 8)
        val done = fresh && data.optBoolean("workoutDone")
        views.setTextViewText(R.id.widget_streak, "🔥 $streak day streak")
        views.setTextViewText(R.id.widget_water, "💧 $water / $goal glasses")
        views.setTextViewText(
          R.id.widget_workout,
          if (done) "✓ ${data.optString("workoutTitle")} done" else "🏋 ${data.optString("workoutTitle")}",
        )
      }

      val open = PendingIntent.getActivity(
        context,
        0,
        (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      views.setOnClickPendingIntent(R.id.widget_root, open)
      manager.updateAppWidget(ids, views)
    }
  }
}
