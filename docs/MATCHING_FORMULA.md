# FINDR.AI — Two-Stage Deterministic Matching Formula

FINDR.AI separates **candidate retrieval** from **explainable similarity scoring** so matching remains transparent, fast, and free from hidden black-box ownership claims.

> **Important:** Match scores (`0–100`) are **heuristic similarity rankings**, never probabilities or proof of ownership. Only the human finder (through private verification answers) confirms ownership.

---

## Stage 1: Candidate Filtering (`filterMatchCandidates`)

Before scoring, candidates are filtered to keep Firestore reads bounded (`QUERY_LIMITS.maxCandidatePoolSize = 50`):

1. **Opposite type only:** Lost reports compare only against Found reports, and vice versa.
2. **Eligible status only:** Only `'open'` and `'claim_pending'` reports are eligible (`'returned'` and `'archived'` are excluded).
3. **Time spread cap:** Excludes reports separated by more than `SCORE_THRESHOLDS.stage1MaxDateSpreadDays` (`90` days by default) when both have valid dates.
4. **Optional filters:** Category compatibility and location hint constraints when specified.
5. **Duplicate pair prevention:** Uses canonical `matchKey = idA < idB ? idA::idB : idB::idA` so the same Lost/Found pair is never scored or displayed twice.

---

## Stage 2: Explainable Heuristic Scoring (`scoreMatchCandidate`)

Centralized in `src/config/scoring.ts` (`SCORING_WEIGHTS`, total = `100`):

| Dimension               | Max Points | Behaviour                                                                                                                         |
| ----------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `visualCharacteristics` | `30`       | Compares AI/extracted shape, material, distinctive marks, accessories, and tags. Contradictory materials apply a partial penalty. |
| `descriptionSimilarity` | `20`       | Stop-word-filtered token overlap across title, description, and AI summary.                                                       |
| `category`              | `15`       | Exact specific category = `15`; both `'other'` = `7` (limited specificity); different = `0`.                                      |
| `locationProximity`     | `15`       | Exact/substring location = `15`; shared area tokens = proportional partial credit.                                                |
| `timeProximity`         | `10`       | `<= 2` days = `10`; `<= 7` days = `7`; `<= 21` days = `4`; `> 21` days = `0`.                                                     |
| `colorAndBrand`         | `10`       | `5` pts color overlap + `5` pts brand match. Conflicting colors or brands explicitly yield `0` with mismatch explanation.         |

### Safeguards & Thresholds

- **Neutral Unknowns:** Missing values or placeholders (`"unknown"`, `"N/A"`, `"none"`) receive neutral partial credit (`~40%` of the dimension weight) and are reported under **Differences or uncertainty**, never penalized as mismatches.
- **Broad-Category Guard:** If two items share a category (or location/date) with **zero** positive overlap on visual characteristics, description similarity, or colour/brand, the total score is capped at `SCORE_THRESHOLDS.broadCategoryOnlyCap` (`32`).
- **Strength Labels (`SCORE_THRESHOLDS`):**
  - `70–100`: **Strong Potential Match**
  - `45–69`: **Possible Match**
  - `20–44`: **Low Confidence**
  - `< 20`: Filtered below `minimumDisplayScore`.
