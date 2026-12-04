package com.fitbuddy.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Receives today's numbers from JS (services/widget.ts) and refreshes the home-screen widget. */
class WidgetModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "FitBuddyWidget"

  @ReactMethod
  fun update(json: String) {
    val context = reactApplicationContext
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
    val manager = AppWidgetManager.getInstance(context)
    val ids = manager.getAppWidgetIds(ComponentName(context, TodayWidgetProvider::class.java))
    if (ids.isNotEmpty()) TodayWidgetProvider.render(context, manager, ids)
  }

  companion object {
    const val PREFS = "fitbuddy_widget"
    const val KEY = "snapshot"
  }
}
