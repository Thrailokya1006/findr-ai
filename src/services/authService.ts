import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { getFirebaseServices, requireFirebaseServices } from '../config/firebase';

export interface AuthUserSummary {
  uid: string;
  displayName: string;
  isAnonymous: boolean;
}

export function toAuthUserSummary(user: User): AuthUserSummary {
  const safeName =
    user.displayName?.trim() ||
    (user.isAnonymous ? 'Guest Detective' : 'Community Member');

  return {
    uid: user.uid,
    displayName: safeName,
    isAnonymous: user.isAnonymous,
  };
}

export function subscribeAuthState(
  onChange: (user: AuthUserSummary | null) => void,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) {
    onChange(null);
    return () => {};
  }

  return onAuthStateChanged(services.auth, (user) => {
    onChange(user ? toAuthUserSummary(user) : null);
  });
}

export async function signInWithGoogle(): Promise<AuthUserSummary> {
  const { auth } = requireFirebaseServices();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  return toAuthUserSummary(credential.user);
}

export async function signInAsGuest(): Promise<AuthUserSummary> {
  const { auth } = requireFirebaseServices();
  const credential = await signInAnonymously(auth);
  return toAuthUserSummary(credential.user);
}

export async function signOutUser(): Promise<void> {
  const services = getFirebaseServices();
  if (!services) {
    return;
  }
  await signOut(services.auth);
}

export function formatAuthError(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    switch (error.code) {
      case 'auth/popup-closed-by-user':
        return 'Sign-in window was closed before completing authentication.';
      case 'auth/popup-blocked':
        return 'Pop-up was blocked by your browser. Please allow pop-ups or use Guest Session.';
      case 'auth/operation-not-allowed':
      case 'auth/admin-restricted-operation':
        return 'This sign-in method (such as Anonymous Guest Session) is not enabled in Firebase Authentication Console yet.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase Auth. Check your connection.';
      default:
        return `Authentication failed (${error.code}).`;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Unable to authenticate with Firebase.';
}
