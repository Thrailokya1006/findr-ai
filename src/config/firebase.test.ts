import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMissingFirebaseEnvKeys, isFirebaseConfigured } from './firebase';

describe('firebase env configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv('VITE_FIREBASE_API_KEY', '');
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', '');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', '');
    vi.stubEnv('VITE_FIREBASE_APP_ID', '');
  });

  it('reports all missing required VITE_FIREBASE_* keys when unconfigured', () => {
    expect(isFirebaseConfigured()).toBe(false);
    expect(getMissingFirebaseEnvKeys()).toEqual([
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_APP_ID',
    ]);
  });

  it('accepts configured VITE_FIREBASE_* keys even when storageBucket is omitted', () => {
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'AIzaTestKey12345678901234567890123456');
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'findr-ai-app.firebaseapp.com');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'findr-ai-app');
    vi.stubEnv('VITE_FIREBASE_APP_ID', '1:123456789012:web:abcdef123456');

    expect(getMissingFirebaseEnvKeys()).toEqual([]);
    expect(isFirebaseConfigured()).toBe(true);
  });
});
