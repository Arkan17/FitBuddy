import Foundation
import React
import WidgetKit

/// Receives today's numbers from JS (src/services/widget.ts) and refreshes the home-screen widget.
@objc(FitBuddyWidget)
class WidgetBridge: NSObject {
  static let appGroup = "group.com.fitbuddy"
  static let key = "snapshot"

  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func update(_ json: String) {
    UserDefaults(suiteName: WidgetBridge.appGroup)?.set(json, forKey: WidgetBridge.key)
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}
