import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  type Firestore,
} from 'firebase/firestore';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseServices {
  app: FirebaseApp;
  appCheck: AppCheck | null;
  auth: Auth;
  db: Firestore;
  ai: AI;
}

function readFirebaseEnv(): FirebaseEnvConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '';
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '';
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '';
  const messagingSenderId =
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '';
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '';

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  if (apiKey.startsWith('your-') || projectId.startsWith('your-')) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    ...(storageBucket ? { storageBucket } : {}),
    messagingSenderId,
    appId,
  };
}

let cachedServices: FirebaseServices | null = null;
let emulatorsConnected = false;

export function isFirebaseConfigured(): boolean {
  return readFirebaseEnv() !== null;
}

/**
 * Returns the names of required Firebase environment variables that are empty
 * or still using placeholder values in the current build (exposes key names only).
 */
export function getMissingFirebaseEnvKeys(): string[] {
  const missing: string[] = [];
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '';
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '';
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '';

  if (!apiKey || apiKey.startsWith('your-')) {
    missing.push('VITE_FIREBASE_API_KEY');
  }
  if (!authDomain) {
    missing.push('VITE_FIREBASE_AUTH_DOMAIN');
  }
  if (!projectId || projectId.startsWith('your-')) {
    missing.push('VITE_FIREBASE_PROJECT_ID');
  }
  if (!appId) {
    missing.push('VITE_FIREBASE_APP_ID');
  }

  return missing;
}

export function isEmulatorMode(): boolean {
  return import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true' && import.meta.env.DEV;
}

export function getFirebaseServices(): FirebaseServices | null {
  if (cachedServices) {
    return cachedServices;
  }

  const config = readFirebaseEnv();
  if (!config) {
    return null;
  }

  const existingApp = getApps()[0];
  const app = existingApp ?? initializeApp(config);

  let appCheck: AppCheck | null = null;
  const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim() ?? '';
  if (appCheckSiteKey && !isEmulatorMode() && typeof window !== 'undefined') {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }

  const auth = getAuth(app);
  const db = getFirestore(app);
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  if (isEmulatorMode() && !emulatorsConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    emulatorsConnected = true;
  }

  cachedServices = { app, appCheck, auth, db, ai };
  return cachedServices;
}

export function requireFirebaseServices(): FirebaseServices {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Firebase is not configured. Copy .env.example to .env.local and provide your Firebase Web App credentials.',
    );
  }
  return services;
}
