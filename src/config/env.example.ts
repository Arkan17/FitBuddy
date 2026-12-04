// Copy to env.ts. The Firebase project itself is set by android/app/google-services.json and
// ios/FitBuddy/GoogleService-Info.plist (Firebase console → Project settings → Your apps).

// Google sign-in. Web client ID: google-services.json → oauth_client with "client_type": 3.
// iOS client ID: GoogleService-Info.plist → CLIENT_ID. Leave as '' to hide the Google button.
// Client IDs are not secrets.
export const GOOGLE_WEB_CLIENT_ID: string = '';
export const GOOGLE_IOS_CLIENT_ID: string = '';

// Sign in with Apple needs a paid Apple Developer account, the "Sign in with Apple" capability
// in Xcode and the Apple provider turned on in Firebase Authentication. Turn on once all are in place.
export const APPLE_SIGN_IN_ENABLED: boolean = false;
