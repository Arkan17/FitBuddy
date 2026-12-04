#import <React/RCTBridgeModule.h>

// Exposes WidgetBridge.swift to JS as NativeModules.FitBuddyWidget.
@interface RCT_EXTERN_MODULE(FitBuddyWidget, NSObject)
RCT_EXTERN_METHOD(update:(NSString *)json)
@end
