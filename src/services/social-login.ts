import { appleAuth } from '@invertase/react-native-apple-authentication';
import { AppleAuthProvider, GoogleAuthProvider, signInWithCredential } from '@react-native-firebase/auth';
import { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { APPLE_SIGN_IN_ENABLED, GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '@/config/env';

import { completeLogin } from './account';
import { auth, isBackendConfigured } from './firebase';
import { newId } from './sync';

/**
 * "Continue with Google / Apple". The native sheet returns an ID token, which Firebase
 * verifies and turns into a login. No emails are sent, so these logins cost nothing.
 * Each resolves to false when the person closes the sheet.
 */

export const googleAvailable = isBackendConfigured && GOOGLE_WEB_CLIENT_ID !== '' && (Platform.OS !== 'ios' || GOOGLE_IOS_CLIENT_ID !== '');

export const appleAvailable = isBackendConfigured && APPLE_SIGN_IN_ENABLED && Platform.OS === 'ios' && appleAuth.isSupported;

let googleConfigured = false;

function configureGoogle() {
  if (googleConfigured) return;
  // The web client ID (from google-services.json, client_type 3) is the one Firebase checks the token against.
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined });
  googleConfigured = true;
}

export async function continueWithGoogle(): Promise<boolean> {
  configureGoogle();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return false;
    const token = response.data.idToken;
    if (!token) throw new Error('Google didn’t return a sign-in token. Please try again.');
    await completeLogin(() => signInWithCredential(auth(), GoogleAuthProvider.credential(token)));
    return true;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return false;
    throw e;
  }
}

export async function continueWithApple(): Promise<boolean> {
  // Apple receives a hash of this; Firebase gets the original to check the token wasn't replayed.
  const nonce = newId();
  try {
    const response = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.EMAIL, appleAuth.Scope.FULL_NAME],
      nonce,
    });
    if (!response.identityToken) throw new Error('Apple didn’t return a sign-in token. Please try again.');
    const token = response.identityToken;
    await completeLogin(() => signInWithCredential(auth(), AppleAuthProvider.credential(token, nonce)));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === appleAuth.Error.CANCELED) return false;
    throw e;
  }
}

/** After logging out, let the next Google login offer the account picker again. */
export async function forgetGoogleAccount(): Promise<void> {
  if (!googleAvailable) return;
  configureGoogle();
  await GoogleSignin.signOut().catch(() => {});
}
