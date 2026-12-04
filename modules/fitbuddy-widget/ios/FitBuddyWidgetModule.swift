import ExpoModulesCore
import WidgetKit

/// Receives today's numbers from JS (src/services/widget.ts) and refreshes the home-screen widget.
public class FitBuddyWidgetModule: Module {
  static let appGroup = "group.com.fitbuddy"
  static let key = "snapshot"

  public func definition() -> ModuleDefinition {
    Name("FitBuddyWidget")

    Function("update") { (json: String) in
      UserDefaults(suiteName: FitBuddyWidgetModule.appGroup)?.set(json, forKey: FitBuddyWidgetModule.key)
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}
