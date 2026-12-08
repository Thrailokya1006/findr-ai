import { useCallback, useEffect, useState } from 'react';
import { isFirebaseConfigured } from '../config/firebase';
import {
  formatAuthError,
  signInAsGuest,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
  type AuthUserSummary,
} from '../services/authService';

export interface UseAuthResult {
  user: AuthUserSummary | null;
  authLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  firebaseReady: boolean;
  loginWithGoogle: () => Promise<void>;
  loginAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

export function useAuth(): UseAuthResult {
  const firebaseReady = isFirebaseConfigured();
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(firebaseReady);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseReady) {
      setAuthLoading(false);
      return;
    }

    const unsubscribe = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });

    return unsubscribe;
  }, [firebaseReady]);

  const loginWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const loginAsGuest = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInAsGuest();
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  return {
    user,
    authLoading,
    authBusy,
    authError,
    firebaseReady,
    loginWithGoogle,
    loginAsGuest,
    logout,
    clearAuthError,
  };
}
