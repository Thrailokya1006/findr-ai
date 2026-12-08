# FINDR.AI — Gemini Image Intelligence via Firebase AI Logic

## 1. How Firebase AI Logic Is Used

FINDR.AI integrates Google Gemini through the official **`firebase/ai`** subpath of the `firebase` Web SDK—never by embedding raw Gemini API keys or service-account credentials in frontend code.

1. **Initialization (`src/config/firebase.ts`):**
   - `getAI(app, { backend: new GoogleAIBackend() })` binds Gemini access to the authenticated Firebase project.
   - Optional **Firebase App Check** (`initializeAppCheck` + `ReCaptchaV3Provider`) protects AI Logic, Firestore, and Storage endpoints when `VITE_FIREBASE_APPCHECK_SITE_KEY` is configured.
2. **Structured Multimodal Extraction (`src/services/geminiService.ts`):**
   - Uses `getGenerativeModel(ai, { model: 'gemini-2.5-flash', ... })` with `generationConfig: { responseMimeType: 'application/json', responseSchema: ITEM_EXTRACTION_SCHEMA }`.
   - `ITEM_EXTRACTION_SCHEMA` is built with `Schema.object`, `Schema.enumString`, `Schema.string`, and `Schema.array` to request:
     - `likelyCategory`, `primaryColor`, `secondaryColors`, `brandOrText`, `shape`, `material`, `distinctiveMarks`, `accessories`, `tags`, `imageOrigin`, `imageOriginNote`, `confidenceNote`, `summary`, and `analysisConfidence`.
   - Images are compressed client-side (`prepareImageForUpload`) and sent as `inlineData` base64 parts.
3. **Runtime Validation & Safeguards (`src/utils/aiValidation.ts`):**
   - `parseAndValidateGeminiJson()` parses JSON (stripping accidental code fences), validates enum values, coerces placeholder strings (`"unknown"`, `"N/A"`, `"none"`) to `null`, and enforces the caveat that `imageOrigin` (`photograph | drawing_or_sketch | synthetic_looking | uncertain`) is an uncertain visual assessment and **never** proof of authenticity or AI generation.
   - `sanitizeDescriptionForAi()` redacts email addresses and phone-number patterns before optional text context is sent.
   - Results are cached by SHA-256 image hash + sanitized description (`analysisCache`) so repeated clicks on the same unchanged image do not trigger duplicate API calls.
4. **Human-in-the-Loop Workflow (`src/components/ReportForm.tsx`, `src/components/AiCharacteristicsReview.tsx`):**
   - Users upload an image, click **Analyze Image with Gemini**, inspect/edit every extracted field, optionally apply clues to form fields, and save the reviewed `aiCharacteristics` object with their Firestore report.
   - When Firebase AI Logic is not configured (`.env.local` missing), FINDR.AI displays an explicit setup message or local heuristic fallback—never a fake Gemini response.

---

## 2. Required Firebase Console Configuration

1. Open your project in the [Firebase Console](https://console.firebase.google.com/).
2. Navigate to **Build -> AI Logic** (formerly Vertex AI in Firebase / Gemini in Firebase) and click **Get started**.
3. Enable the **Gemini Developer API** provider (`GoogleAIBackend`).
4. Ensure your Web App's Firebase config values are placed in `.env.local` (copied from `.env.example`):
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.
5. **(Recommended for production)** Enable **Build -> App Check** with **reCAPTCHA v3** for your Web App and set `VITE_FIREBASE_APPCHECK_SITE_KEY` in `.env.local` to protect your Gemini quota from unauthorized callers.
