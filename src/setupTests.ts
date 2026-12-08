import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Isolate unit and component tests from local developer .env/.env.local files
// so Demo Mode and mock boundaries remain deterministic across environments.
vi.stubEnv('VITE_FIREBASE_API_KEY', '');
vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', '');
vi.stubEnv('VITE_FIREBASE_PROJECT_ID', '');
vi.stubEnv('VITE_FIREBASE_STORAGE_BUCKET', '');
vi.stubEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', '');
vi.stubEnv('VITE_FIREBASE_APP_ID', '');
vi.stubEnv('VITE_FIREBASE_APPCHECK_SITE_KEY', '');
