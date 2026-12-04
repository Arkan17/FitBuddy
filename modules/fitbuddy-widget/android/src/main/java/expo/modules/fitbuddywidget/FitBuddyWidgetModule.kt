package expo.modules.fitbuddywidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Receives today's numbers from JS (src/services/widget.ts) and refreshes the home-screen widget. */
class FitBuddyWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FitBuddyWidget")

    Function("update") { json: String ->
      val context = appContext.reactContext ?: return@Function
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, TodayWidgetProvider::class.java))
      if (ids.isNotEmpty()) TodayWidgetProvider.render(context, manager, ids)
    }
  }

  companion object {
    const val PREFS = "fitbuddy_widget"
    const val KEY = "snapshot"
  }
}
