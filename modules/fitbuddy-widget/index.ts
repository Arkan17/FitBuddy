import { requireOptionalNativeModule } from 'expo-modules-core';

/** Null in Expo Go, tests and web, where the widget doesn't exist. */
export const FitBuddyWidget = requireOptionalNativeModule<{ update(json: string): void }>('FitBuddyWidget');
