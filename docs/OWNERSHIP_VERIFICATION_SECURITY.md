# FINDR.AI — Ownership Verification Security Architecture & Boundary

## 1. Core Security Guarantees

1. **Complete Separation of Public vs. Private Data:**
   - **Public (`reports/{reportId}`):** Stores only `hasVerificationQuestions: boolean` and `verificationPrompts: Array<{ id, prompt, hint? }>`. Expected answers (`expectedAnswer`, `expectedAnswers`) are explicitly rejected by `firestore.rules` (`!('expectedAnswer' in data)`).
   - **Private (`privateVerifications/{reportId}`):** Stores `{ reportId, finderId, questions: [{ id, prompt, hint?, expectedAnswer }] }`. Firestore rules enforce `request.auth != null && resource.data.finderId == request.auth.uid` on every read, update, and delete. No claimant or anonymous visitor can read or query this collection.
2. **Claim Isolation & Anti-Spam Rules (`claims/{claimId}`):**
   - **Deterministic ID (`{reportId}_{claimantId}`):** Enforced in `firestore.rules` (`claimId == request.resource.data.reportId + '_' + request.auth.uid`) and created inside a Firestore transaction, preventing repeated spam claims from the same user.
   - **Target Integrity:** Rules verify on the server that the target report exists, is `type == 'found'`, `status == 'open'`, `activeClaimId == null`, and `finderId` matches `reports/{reportId}.reporterId`.
   - **No Client-Calculated Scores:** Rules reject `verificationScore` and `clientScore` fields, and disallow claimant self-approval (`claimantId != finderId`, claimant updates restricted exclusively to responding to `additional_info_needed`).
   - **No Answer Disclosure:** Claimants only see their overall status (`Pending Review`, `Under Review`, `Additional Information Needed`, `Approved`, `Rejected`, `Returned`) and any finder note—never expected answers or per-question correctness feedback.
3. **AI Never Approves Ownership:**
   - Gemini is used strictly for visual attribute extraction and search intent parsing. It never accesses `privateVerifications`, never grades ownership answers, and never approves claims.

---

## 2. Why Manual Finder Review Is Used (Cloud Functions & Billing Prerequisite)

Automated server-side verification (comparing claimant answers against `expectedAnswer` without exposing expected answers to any browser) requires running trusted code in **Cloud Functions for Firebase** (or another privileged server).

- **Official Firebase Prerequisite:** Deploying Cloud Functions for Firebase requires upgrading the Firebase project from the free Spark plan to the pay-as-you-go **Blaze plan** (with a linked Google Cloud Billing account).
- **Safe Fallback Implemented:** Rather than simulating server verification on the client (which would require leaking expected answers or trusting client scores), FINDR.AI implements a genuine **Manual Finder-Review Workflow** backed by Cloud Firestore transactions (`reviewClaimDecision`) and restrictive Firestore security rules.

---

## 3. Honest Limitations & Unverified Checks

- **Concurrent Initial Claims Race Window:** Without a Cloud Function trigger, two different claimants submitting simultaneously while `reports/{reportId}.activeClaimId == null` could each create one `submitted` claim document before the finder selects one for review (which then locks `activeClaimId` on `reports/{reportId}`).
- **Rules Verification Status:** `firestore.rules` and `storage.rules` have been written and inspected statically, but have **not** yet been executed against the Firebase Emulator Suite or Firebase Rules Simulator because `node`, `firebase` CLI, and `java` are not installed in the current environment.
