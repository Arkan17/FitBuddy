// Copy to env.ts and fill in from Supabase → Project Settings → API.
// The anon/publishable key is safe to ship in the app: Row Level Security protects the data.
// Never put the service-role key or a personal access token here.
export const SUPABASE_URL = 'https://YOUR-PROJECT-REF.supabase.co';
export const SUPABASE_ANON_KEY = 'YOUR-ANON-OR-PUBLISHABLE-KEY';

// Google sign-in (Google Cloud → APIs & Services → Credentials → OAuth client IDs).
// Leave as '' to hide the Google button. Client IDs are not secrets.
export const GOOGLE_WEB_CLIENT_ID: string = '';
export const GOOGLE_IOS_CLIENT_ID: string = '';

// Sign in with Apple needs a paid Apple Developer account and the "Sign in with Apple"
// capability in Xcode. Turn on once both are in place.
export const APPLE_SIGN_IN_ENABLED: boolean = false;
