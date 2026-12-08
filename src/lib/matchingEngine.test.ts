import { describe, expect, it } from 'vitest';
import { SCORE_THRESHOLDS, SCORING_WEIGHTS } from '../config/scoring';
import type { ItemReport } from '../types';
import {
  buildCanonicalMatchKey,
  filterMatchCandidates,
  findRankedMatches,
  scoreMatchCandidate,
} from './matchingEngine';

function makeReport(overrides: Partial<ItemReport>): ItemReport {
  return {
    id: 'rep-default',
    type: 'lost',
    status: 'open',
    title: 'Sony WH-1000XM5 Headphones',
    description: 'Matte black wireless headphones inside grey zippered travel case.',
    category: 'electronics',
    locationText: 'Central Library 2nd Floor',
    eventDate: '2026-12-05',
    colors: ['black', 'grey'],
    brand: 'Sony',
    tags: ['headphones', 'case', 'sticker'],
    imageUrl: null,
    imageStoragePath: null,
    imageHash: null,
    aiCharacteristics: {
      likelyCategory: 'electronics',
      colors: ['black', 'grey'],
      brandOrText: 'Sony',
      shape: 'Over-ear wireless headphones',
      material: 'Matte plastic',
      distinctiveMarks: ['Silver lightning sticker on hinge'],
      accessories: ['Grey travel case'],
      imageOrigin: 'photograph',
      imageOriginNote: 'Visual assessment only.',
      confidenceNote: 'Clear image.',
      summary: 'Black Sony over-ear headphones in grey case.',
      tags: ['sony', 'headphones', 'case'],
      analysisConfidence: 'high',
    },
    reporterId: 'u1',
    reporterDisplayName: 'Alex',
    hasVerificationQuestions: false,
    verificationPrompts: [],
    activeClaimId: null,
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

describe('SCORING_WEIGHTS configuration', () => {
  it('sums exactly to 100 across the six heuristic dimensions', () => {
    const total =
      SCORING_WEIGHTS.visualCharacteristics +
      SCORING_WEIGHTS.descriptionSimilarity +
      SCORING_WEIGHTS.category +
      SCORING_WEIGHTS.locationProximity +
      SCORING_WEIGHTS.timeProximity +
      SCORING_WEIGHTS.colorAndBrand;

    expect(total).toBe(100);
  });
});

describe('Stage 1: filterMatchCandidates', () => {
  it('filters to opposite-type, active/eligible reports within date spread and caps pool size', () => {
    const source = makeReport({ id: 'lost-1', type: 'lost', eventDate: '2026-12-05' });

    const eligibleOpen = makeReport({ id: 'found-1', type: 'found', status: 'open' });
    const eligiblePending = makeReport({
      id: 'found-2',
      type: 'found',
      status: 'claim_pending',
    });
    const sameType = makeReport({ id: 'lost-2', type: 'lost', status: 'open' });
    const returned = makeReport({ id: 'found-ret', type: 'found', status: 'returned' });
    const archived = makeReport({ id: 'found-arch', type: 'found', status: 'archived' });
    const tooOld = makeReport({
      id: 'found-old',
      type: 'found',
      status: 'open',
      eventDate: '2026-01-01',
    });

    const filtered = filterMatchCandidates(source, [
      eligibleOpen,
      eligiblePending,
      sameType,
      returned,
      archived,
      tooOld,
    ]);

    expect(filtered.map((r) => r.id)).toEqual(['found-1', 'found-2']);

    const capped = filterMatchCandidates(source, [eligibleOpen, eligiblePending], {
      limit: 1,
    });
    expect(capped).toHaveLength(1);
  });

  it('prevents duplicate Lost/Found pairs in Stage 1 and Stage 2', () => {
    const source = makeReport({ id: 'lost-a', type: 'lost' });
    const found = makeReport({ id: 'found-b', type: 'found' });

    expect(buildCanonicalMatchKey('lost-a', 'found-b')).toBe('found-b::lost-a');
    expect(buildCanonicalMatchKey('found-b', 'lost-a')).toBe('found-b::lost-a');

    const matches = findRankedMatches(source, [found, { ...found }]);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.matchKey).toBe('found-b::lost-a');
  });
});

describe('Stage 2: scoreMatchCandidate & findRankedMatches', () => {
  it('scores exact matches as Strong Potential Match and partial matches lower', () => {
    const lost = makeReport({ id: 'lost-1', type: 'lost' });
    const exactFound = makeReport({ id: 'found-exact', type: 'found', reporterId: 'u2' });
    const partialFound = makeReport({
      id: 'found-partial',
      type: 'found',
      reporterId: 'u3',
      title: 'Wireless Headphones',
      description: 'Found black headphones near campus entrance.',
      locationText: 'North Campus Gate',
      eventDate: '2026-12-11',
      colors: ['black'],
      brand: null,
      aiCharacteristics: null,
    });

    const matches = findRankedMatches(lost, [partialFound, exactFound]);
    expect(matches.map((m) => m.candidateReport.id)).toEqual([
      'found-exact',
      'found-partial',
    ]);

    expect(matches[0]?.confidenceLabel).toBe('Strong Potential Match');
    expect(matches[0]?.score).toBeGreaterThanOrEqual(
      SCORE_THRESHOLDS.strongPotentialMatchMin,
    );
    expect(matches[0]?.matchingHighlights.length).toBeGreaterThan(0);

    expect(matches[1]?.score).toBeLessThan(matches[0]?.score ?? 100);
  });

  it('penalizes different categories cleanly', () => {
    const lost = makeReport({ id: 'lost-elec', type: 'lost', category: 'electronics' });
    const foundWallet = makeReport({
      id: 'found-wallet',
      type: 'found',
      category: 'wallet_id',
    });

    const scored = scoreMatchCandidate(lost, foundWallet);
    const catReason = scored.reasons.find((r) => r.attribute === 'category');
    expect(catReason?.status).toBe('mismatch');
    expect(catReason?.points).toBe(0);
  });

  it('identifies conflicting colours and conflicting brands explicitly', () => {
    const lost = makeReport({
      id: 'lost-sony-black',
      type: 'lost',
      colors: ['black'],
      brand: 'Sony',
      aiCharacteristics: null,
    });
    const foundAppleRed = makeReport({
      id: 'found-apple-red',
      type: 'found',
      colors: ['red'],
      brand: 'Apple',
      aiCharacteristics: null,
    });

    const scored = scoreMatchCandidate(lost, foundAppleRed);
    const colorBrandReason = scored.reasons.find(
      (r) => r.attribute === 'color_and_brand',
    );

    expect(colorBrandReason?.status).toBe('mismatch');
    expect(colorBrandReason?.points).toBe(0);
    expect(colorBrandReason?.explanation).toMatch(/conflicting colors/i);
    expect(colorBrandReason?.explanation).toMatch(/conflicting brands/i);
  });

  it('treats missing attributes and "unknown" placeholder values as neutral, not mismatches', () => {
    const lost = makeReport({
      id: 'lost-missing',
      type: 'lost',
      colors: [],
      brand: null,
      locationText: '',
      eventDate: '',
      tags: [],
      aiCharacteristics: null,
    });
    const foundUnknowns = makeReport({
      id: 'found-unknowns',
      type: 'found',
      colors: ['unknown'],
      brand: 'N/A',
      locationText: 'Unknown',
      eventDate: 'not-a-date',
      tags: ['none'],
      aiCharacteristics: null,
    });

    const scored = scoreMatchCandidate(lost, foundUnknowns);

    for (const attr of [
      'visual_characteristics',
      'location_proximity',
      'time_proximity',
      'color_and_brand',
    ] as const) {
      const reason = scored.reasons.find((r) => r.attribute === attr);
      expect(reason?.status).toBe('unknown');
      expect(reason?.points).toBeGreaterThan(0);
    }
    expect(scored.differencesAndUncertainty.length).toBeGreaterThan(0);
  });

  it('scores location and time differences proportionally across tiers', () => {
    const lost = makeReport({
      id: 'lost-base',
      type: 'lost',
      locationText: 'Central Library Floor 2',
      eventDate: '2026-12-05',
    });

    const nearbySameDay = makeReport({
      id: 'found-near',
      type: 'found',
      locationText: 'Central Library Floor 2',
      eventDate: '2026-12-06',
    });

    const moderateGap = makeReport({
      id: 'found-mid',
      type: 'found',
      locationText: 'Library Annex',
      eventDate: '2026-12-11',
    });

    const farLocationAndTime = makeReport({
      id: 'found-far',
      type: 'found',
      locationText: 'Athletic Stadium South',
      eventDate: '2026-10-15',
    });

    const sNear = scoreMatchCandidate(lost, nearbySameDay);
    const sMid = scoreMatchCandidate(lost, moderateGap);
    const sFar = scoreMatchCandidate(lost, farLocationAndTime);

    const locNear = sNear.reasons.find((r) => r.attribute === 'location_proximity');
    const locFar = sFar.reasons.find((r) => r.attribute === 'location_proximity');
    const timeNear = sNear.reasons.find((r) => r.attribute === 'time_proximity');
    const timeMid = sMid.reasons.find((r) => r.attribute === 'time_proximity');
    const timeFar = sFar.reasons.find((r) => r.attribute === 'time_proximity');

    expect(locNear?.points).toBe(SCORING_WEIGHTS.locationProximity);
    expect(locFar?.status).toBe('mismatch');
    expect(timeNear?.points).toBe(SCORING_WEIGHTS.timeProximity);
    expect(timeMid?.status).toBe('partial');
    expect(timeFar?.points).toBe(0);
  });

  it('enforces broad-category-only cap and boundary strength labels', () => {
    const lostPhone = makeReport({
      id: 'lost-phone',
      type: 'lost',
      title: 'iPhone 15',
      description: 'Cracked screen protector with blue magsafe ring.',
      category: 'electronics',
      locationText: 'Central Library',
      eventDate: '2026-12-05',
      colors: ['blue'],
      brand: 'Apple',
      tags: ['iphone'],
      aiCharacteristics: {
        likelyCategory: 'electronics',
        colors: ['blue'],
        brandOrText: 'Apple',
        shape: 'Smartphone',
        material: 'Glass and aluminum',
        distinctiveMarks: ['Cracked screen protector'],
        accessories: ['Magsafe ring'],
        imageOrigin: 'photograph',
        imageOriginNote: 'Visual assessment only.',
        confidenceNote: 'Clear.',
        summary: 'Blue Apple iPhone.',
        tags: ['iphone'],
        analysisConfidence: 'high',
      },
    });

    // Shares ONLY broad category + same building + same day, but zero visual/description/brand/color match
    const foundToaster = makeReport({
      id: 'found-charger',
      type: 'found',
      title: 'Silver Dell Laptop Charger',
      description: 'Barrel-pin brick adapter with velcro strap.',
      category: 'electronics',
      locationText: 'Central Library',
      eventDate: '2026-12-05',
      colors: ['silver'],
      brand: 'Dell',
      tags: ['charger'],
      aiCharacteristics: {
        likelyCategory: 'electronics',
        colors: ['silver'],
        brandOrText: 'Dell',
        shape: 'Power brick',
        material: 'Plastic',
        distinctiveMarks: ['Velcro cable tie'],
        accessories: [],
        imageOrigin: 'photograph',
        imageOriginNote: 'Visual assessment only.',
        confidenceNote: 'Clear.',
        summary: 'Silver Dell charger brick.',
        tags: ['charger'],
        analysisConfidence: 'high',
      },
    });

    const broadOnlyScore = scoreMatchCandidate(lostPhone, foundToaster);
    expect(broadOnlyScore.score).toBeLessThanOrEqual(
      SCORE_THRESHOLDS.broadCategoryOnlyCap,
    );
    expect(broadOnlyScore.confidenceLabel).toBe('Low Confidence');
    expect(broadOnlyScore.score).toBeGreaterThanOrEqual(0);
    expect(broadOnlyScore.score).toBeLessThanOrEqual(100);
  });
});
