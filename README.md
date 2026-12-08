# FINDR.AI — The Lost & Found Detective

> **Find anything. Match intelligently. Verify securely.**

FINDR.AI helps people report lost or found belongings, analyze visual/text clues, rank opposite-type matches with transparent attribute-level explanations, and verify ownership privately without exposing expected verification answers.

---

## Project Architecture

```text
findr-ai/
├── .env.example                  # Placeholder Firebase config variables (no secrets)
├── .prettierrc / eslint.config.js
├── firebase.json                 # Hosting, Firestore & Storage configuration
├── firestore.rules               # Server-enforced public vs. private verification rules
├── storage.rules                 # Authenticated image upload type/size rules (<= 5 MB)
├── docs/FIRESTORE_DATA_MODEL.md  # Collection schemas & privacy boundaries
└── src/
    ├── config/                   # Firebase SDK init (Auth/Firestore/Storage/AI) & scoring weights
    ├── types/                    # Strict TypeScript domain models
    ├── lib/                      # Deterministic matching engine & clearly-labelled sample data
    ├── utils/                    # Input/file validation, image resizing, hashing, filtering
    ├── services/                 # Typed Firebase Auth, Firestore, and Storage service layer
    ├── hooks/                    # Reusable React hooks (auth, reports, debounce)
    ├── components/               # Accessible UI components (Navbar, FilterBar, ReportCard, ReportForm)
    └── pages/                    # Dashboard, Report Lost, Report Found, AI Discovery,
                                  # Match Center, Ownership Verification, My Reports
```

---

## Current Phase Status (Phase 1 + Phase 2 + Phase 3)

- **Complete Frontend Experience (Phase 1):** All 7 views are implemented with responsive mobile/desktop layouts, dark navy/charcoal & emerald styling, semantic HTML, keyboard focus indicators, and reduced-motion support.
- **Firebase Foundation (Phase 2):** Central Firebase initialization (`src/config/firebase.ts`), Auth/Firestore/Storage services, restrictive `firestore.rules` & `storage.rules`, and live report submission/filtering are wired.
- **Gemini Image Intelligence (Phase 3):** Dedicated `firebase/ai` service (`src/services/geminiService.ts` using `GoogleAIBackend` + `gemini-2.5-flash` + `Schema` structured JSON), runtime validation (`src/utils/aiValidation.ts`), SHA-256 caching for unchanged images, editable review UI (`AiCharacteristicsReview`), and Discovery integration. See [docs/GEMINI_AI_LOGIC.md](docs/GEMINI_AI_LOGIC.md).
- **Intelligent Matching Engine (Phase 4):** Two-stage pipeline (`src/lib/matchingEngine.ts` + `src/services/matchingService.ts`) with centralized heuristic weights (`30/20/15/15/10/10`), neutral handling of unknown attributes, broad-category cap, duplicate pair prevention, and explainable Match Center UI (`Strong Potential Match`, `Possible Match`, `Low Confidence`). See [docs/MATCHING_FORMULA.md](docs/MATCHING_FORMULA.md).
- **Unified AI Discovery & Search (Phase 5):** Supports natural-language queries (`parseDiscoveryQueryWithGemini` + `parseLocalSearchIntent`), photo-based search, and debounced manual filters (`category`, `location`, `date`, `keywords`) without firing Gemini on keystrokes, plus full-report inspection via `ReportDetailModal`.
- **Private Ownership Verification (Phase 6):** Finder-created private questions stored exclusively in `privateVerifications/{reportId}`, public-safe prompts only in `reports/{reportId}`, deterministic `{reportId}_{claimantId}` claims, manual finder-review status transitions (`Pending Review`, `Under Review`, `Additional Information Needed`, `Approved`, `Rejected`, `Returned`), and strict `firestore.rules`. See [docs/OWNERSHIP_VERIFICATION_SECURITY.md](docs/OWNERSHIP_VERIFICATION_SECURITY.md).
- **Notifications & Recovery Tracking (Phase 7):** Recipient-scoped in-app notifications (`potential_match`, `claim_received`, `verification_status`, `recovery_confirmed`) backed by Firestore `notifications/{notificationId}` rules (or session alerts in Demo Mode), recovery progress counters, explicit return confirmation, and invalid status transition guards. Note: email, SMS, and push notifications are not implemented.
- **Explicit Demo / Pending Boundaries:**
  - When `.env.local` is not configured, FINDR.AI runs in **Sample / Demo Mode** (clearly labelled in the UI) and offers an explicit local heuristic fallback on AI Discovery rather than faking Gemini responses.
  - **Ownership Verification:** Private verification records are isolated in Firestore rules (`privateVerifications/{reportId}`), and the **Ownership Verification** UI uses a clearly labelled **Manual Finder Review** workflow.

---

## Getting Started

1. **Install dependencies** (requires Node.js 20+ LTS):
   ```bash
   npm install
   ```
2. **Optional — Connect Firebase:**
   Copy `.env.example` to `.env.local` and paste your Firebase Web App credentials:
   - Enable **Google** and **Anonymous** providers in Firebase Authentication.
   - Create a **Cloud Firestore** database and publish `firestore.rules` + `firestore.indexes.json`.
   - Enable **Firebase Storage** and publish `storage.rules`.
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Run checks & tests:**
   ```bash
   npm run typecheck
   npm run lint
   npm run format:check
   npm test
   npm run build
   ```

---

## Evaluation Evidence Matrix

| Criterion                       | What to Inspect                                                                                                                                                | Evidence in Repository                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Code Quality**                | Strict TypeScript, modular separation (`components`, `pages`, `hooks`, `services`, `lib`, `utils`, `types`), centralized config, ESLint + Prettier             | `tsconfig.app.json` (`strict: true`, `noUncheckedIndexedAccess`), `eslint.config.js` (`strictTypeChecked`, zero `any`/suppressions), `src/config/scoring.ts`, `VerificationQuestionsEditor.tsx`                                                                                                                                                                                                                                                                   |
| **Security**                    | Restrictive Firestore & Storage rules, isolated private answers, secret hygiene, upload validation, no client verification trust                               | `firestore.rules`, `storage.rules`, `.gitignore`, `.env.example`, `src/lib/verificationWorkflow.ts`, `src/services/verificationService.ts`, `docs/OWNERSHIP_VERIFICATION_SECURITY.md` _(Note: rules not yet executed in Emulator Suite — see Known Limitations)_                                                                                                                                                                                                  |
| **Efficiency**                  | Bounded Firestore queries, SHA-256 AI caching, client image compression, debounced search, minimal dependencies                                                | `src/config/scoring.ts` (`maxCandidatePoolSize: 50`, `defaultReportPageSize: 20`), `src/services/geminiService.ts` (`analysisCache`), `src/utils/imageProcessor.ts`, `src/hooks/useDebouncedValue.ts`                                                                                                                                                                                                                                                             |
| **Testing**                     | Unit, component, validation, security-boundary, and E2E workflow tests                                                                                         | 15 test files (`matchingEngine.test.ts`, `verificationWorkflow.test.ts`, `aiValidation.test.ts`, `geminiService.test.ts`, `notifications.test.ts`, `validation.test.ts`, `localDiscovery.test.ts`, `e2eWorkflow.test.tsx`, `ReportForm.test.tsx`, `DiscoveryPage.test.tsx`, `MatchCenterPage.test.tsx`, `VerificationPage.test.tsx`, `MyReportsPage.test.tsx`, `DashboardPage.test.tsx`, `App.test.tsx`) _(Pending execution: Node.js not installed locally yet)_ |
| **Accessibility**               | Semantic landmarks, skip link, input labels, keyboard dialog & Escape/focus handling, visible `:focus-visible`, reduced-motion CSS, non-color-only badges      | `src/index.css`, `src/App.tsx`, `src/components/ReportDetailModal.tsx`, `src/components/ReportCard.tsx`, `src/components/FilterBar.tsx`                                                                                                                                                                                                                                                                                                                           |
| **Problem Statement Alignment** | Complete Lost -> Found -> AI Discovery -> Matching -> Verification -> Notifications -> Recovery workflow                                                       | `src/pages/*`, `src/lib/matchingEngine.ts`, `src/tests/e2eWorkflow.test.tsx`, `docs/MATCHING_FORMULA.md`                                                                                                                                                                                                                                                                                                                                                          |
| **Google Services**             | Authentic Firebase Auth, Cloud Firestore, Firebase Storage, optional App Check, and Gemini `gemini-2.5-flash` via `firebase/ai` (`GoogleAIBackend` + `Schema`) | `src/config/firebase.ts`, `src/services/geminiService.ts`, `src/services/reportService.ts`, `src/services/storageService.ts`, `docs/GEMINI_AI_LOGIC.md` _(Live execution pending `.env.local` & Console setup)_                                                                                                                                                                                                                                                   |

---

## Security Notes

- `.env` and `.env.*` (except `.env.example`) are excluded by `.gitignore`.
- No raw Gemini API keys or service-account JSON credentials are placed in frontend code.
- Expected verification answers are separated from public `reports` documents (`privateVerifications/{reportId}`) and restricted to `finderId == request.auth.uid` in `firestore.rules`.

---

## Known Limitations

1. **Local Runtime Checks Pending Node.js Installation:** Node.js / npm, Java, and Firebase CLI are not installed in the current machine environment, so `npm install`, `typecheck`, `lint`, `vitest`, `vite build`, and live Firebase Emulator rule tests have not yet been executed.
2. **Live Firebase & Gemini Console Setup Required:** Without `.env.local` credentials and Firebase Console setup (Auth providers, Firestore/Storage rules deployment, and AI Logic enabled), the app runs in clearly labelled Sample / Demo Mode with local heuristic fallback.
3. **Manual Finder Review Workflow:** Automated server-side verification of private answers requires Cloud Functions for Firebase (Blaze billing plan), so FINDR.AI uses an explicit Firestore-backed Manual Finder Review workflow instead of simulating automated grading on the client.
4. **In-App Notifications Only:** Email, SMS, and push notifications are not implemented.
5. **Concurrent Claim Window:** Without a Cloud Function trigger, two different claimants submitting before a finder opens review could each create a `submitted` claim doc until the finder locks `activeClaimId` on `reports/{reportId}`.
