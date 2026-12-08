# FINDR.AI — Firestore & Storage Data Model

## Design Principles

1. **Strict public/private separation:** Public item listings live in `reports/{reportId}` and **never** store expected ownership verification answers, personal email addresses, or phone numbers.
2. **Server-enforced ownership:** Both `firestore.rules` and `storage.rules` enforce `request.auth.uid` ownership, field allowlists (`.keys().hasOnly(...)`), immutable creator fields, and file size/MIME constraints.
3. **Minimal personal exposure:** Only `reporterId` (Firebase UID) and a user-chosen/display `reporterDisplayName` (defaulting to `"Community Member"` or Google display name) appear on public reports.

---

## Collections

### 1. `reports/{reportId}` (Public Item Reports)

| Field                      | Type                                                    | Constraints / Notes                                   |
| -------------------------- | ------------------------------------------------------- | ----------------------------------------------------- |
| `type`                     | `'lost' \| 'found'`                                     | Immutable after creation                              |
| `status`                   | `'open' \| 'claim_pending' \| 'returned' \| 'archived'` | Defaults to `'open'` on creation                      |
| `title`                    | `string`                                                | 3–100 chars                                           |
| `description`              | `string`                                                | 10–1500 chars                                         |
| `category`                 | `ItemCategory`                                          | Enum enforced in Firestore rules                      |
| `locationText`             | `string`                                                | 2–120 chars                                           |
| `eventDate`                | `string`                                                | ISO date `YYYY-MM-DD`                                 |
| `colors`                   | `string[]`                                              | Max 6 normalized lowercase color tokens               |
| `brand`                    | `string \| null`                                        | Optional brand/text                                   |
| `tags`                     | `string[]`                                              | Max 10 normalized tags                                |
| `imageUrl`                 | `string \| null`                                        | Firebase Storage download URL                         |
| `imageStoragePath`         | `string \| null`                                        | `reports/{userId}/{reportId}/{fileName}`              |
| `imageHash`                | `string \| null`                                        | SHA-256 hex digest of uploaded image                  |
| `aiCharacteristics`        | `ExtractedCharacteristics \| null`                      | Populated when Gemini analysis is attached            |
| `reporterId`               | `string`                                                | Must equal `request.auth.uid`                         |
| `reporterDisplayName`      | `string`                                                | Public display label only                             |
| `hasVerificationQuestions` | `boolean`                                               | Indicates whether private verification is configured  |
| `verificationPrompts`      | `Array<{ id, prompt, hint? }>`                          | Question prompts only — **no answers**                |
| `activeClaimId`            | `string \| null`                                        | Prevents conflicting claims from silently overwriting |
| `createdAt`                | `string`                                                | ISO-8601 timestamp                                    |
| `updatedAt`                | `string`                                                | ISO-8601 timestamp                                    |

### 2. `privateVerifications/{reportId}` (Finder-Only Secrets)

- **Read/Write:** Strictly `request.auth.uid == finderId` (and `finderId == reports/{reportId}.reporterId`).
- Stores `questions: Array<{ id, prompt, hint?, expectedAnswer }>`.
- Claimants and anonymous visitors can never query or read this collection.

### 3. `claims/{claimId}` (Claim Workflow & Audit Trail)

- **Read:** Strictly `claimantId == request.auth.uid` or `finderId == request.auth.uid`.
- **Create:** Only by authenticated claimant (`claimantId != finderId`, initial status `'submitted'`).
- **Update:** Only by `finderId` for manual review status transitions.

---

## Firebase Storage Layout

- Path: `reports/{userId}/{reportId}/{safeFileName}`
- Read: Publicly readable for item discovery listings.
- Write: Strictly `request.auth.uid == userId`, `size <= 5 MB`, `contentType in ['image/jpeg', 'image/png', 'image/webp']`.
