import SwiftUI
import WidgetKit

/// Home-screen widget: streak, water and today's workout, as the app last saved them.
/// Tapping it opens the app. A snapshot from an earlier day shows as a fresh day.

struct Snapshot: Decodable {
  var date: String
  var streak: Int
  var water: Int
  var waterGoal: Int
  var workoutTitle: String
  var workoutDone: Bool
}

struct Entry: TimelineEntry {
  let date: Date
  let snapshot: Snapshot?
}

private func todayString(_ date: Date = Date()) -> String {
  let f = DateFormatter()
  f.calendar = Calendar(identifier: .gregorian)
  f.locale = Locale(identifier: "en_US_POSIX")
  f.dateFormat = "yyyy-MM-dd"
  return f.string(from: date)
}

private func loadSnapshot() -> Snapshot? {
  guard let json = UserDefaults(suiteName: "group.com.fitbuddy")?.string(forKey: "snapshot"),
        let data = json.data(using: .utf8) else { return nil }
  return try? JSONDecoder().decode(Snapshot.self, from: data)
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> Entry {
    Entry(date: Date(), snapshot: Snapshot(date: todayString(), streak: 5, water: 4, waterGoal: 8, workoutTitle: "Full body A", workoutDone: false))
  }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(Entry(date: Date(), snapshot: loadSnapshot() ?? placeholder(in: context).snapshot))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    // Refresh just after midnight so yesterday's water and workout don't linger.
    let midnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(86_400)).addingTimeInterval(60)
    completion(Timeline(entries: [Entry(date: Date(), snapshot: loadSnapshot())], policy: .after(midnight)))
  }
}

struct TodayView: View {
  let entry: Entry

  var body: some View {
    let s = entry.snapshot
    let fresh = s?.date == todayString(entry.date)
    VStack(alignment: .leading, spacing: 6) {
      if let s = s {
        Text("🔥 \(s.streak) day streak").font(.headline)
        Text("💧 \(fresh ? s.water : 0) / \(s.waterGoal) glasses").font(.subheadline)
        Text(fresh && s.workoutDone ? "✓ \(s.workoutTitle) done" : "🏋️ \(s.workoutTitle)")
          .font(.subheadline)
          .lineLimit(1)
      } else {
        Text("FitBuddy").font(.headline)
        Text("Open the app to start").font(.subheadline)
      }
    }
    .foregroundColor(.white)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding()
    .widgetBackground(Color(red: 15 / 255, green: 107 / 255, blue: 95 / 255))
  }
}

extension View {
  /// iOS 17 wants the background declared for the widget container.
  @ViewBuilder func widgetBackground(_ color: Color) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(color, for: .widget)
    } else {
      background(color)
    }
  }
}

@main
struct FitBuddyWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "FitBuddyToday", provider: Provider()) { entry in
      TodayView(entry: entry)
    }
    .configurationDisplayName("Today")
    .description("Your streak, water and today’s workout.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
