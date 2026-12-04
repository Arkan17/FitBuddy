/**
 * App settings from environment variables: `.env` locally (see .env.example), EAS environment
 * variables in cloud builds. Nothing here is a secret, but the values stay out of git.
 * The Firebase project itself comes from google-services.json / GoogleService-Info.plist.
 */
export const GOOGLE_WEB_CLIENT_ID: string = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
export const GOOGLE_IOS_CLIENT_ID: string = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
export const APPLE_SIGN_IN_ENABLED: boolean = process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === 'true';
/** The FitBuddy Pro payments Worker (cloudflare/payments). Empty: buying is hidden, codes too. */
export const PAYMENTS_URL: string = (process.env.EXPO_PUBLIC_PAYMENTS_URL ?? '').replace(/\/+$/, '');
