import { describe, expect, it } from 'vitest';
import type { ItemReport, SearchFilters } from '../types';
import {
  filterReports,
  isValidIsoDate,
  mapFirestoreReportDoc,
  normalizeCsvTokens,
  sanitizeFileName,
  validateImageFile,
  validateReportForm,
  type ReportFormValues,
} from './validation';

const BASE_VALID_FORM: ReportFormValues = {
  type: 'lost',
  title: 'Matte Black Headphones',
  description: 'Left on the second floor study table near the window.',
  category: 'electronics',
  locationText: 'Central Library',
  eventDate: '2026-12-01',
  colorsText: 'Black, Silver, black',
  brand: 'Sony',
  tagsText: 'case, usb-c, sticker',
};

describe('normalizeCsvTokens', () => {
  it('lowercases, trims, deduplicates, and enforces max count', () => {
    expect(normalizeCsvTokens(' Black , silver , black , Navy ', 2)).toEqual([
      'black',
      'silver',
    ]);
  });
});

describe('isValidIsoDate', () => {
  it('accepts valid YYYY-MM-DD dates and rejects invalid calendar dates', () => {
    expect(isValidIsoDate('2026-12-01')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('12/01/2026')).toBe(false);
  });
});

describe('validateImageFile', () => {
  it('accepts valid JPEG/PNG/WebP images within size limit', () => {
    const validFile = new File(['abc'], 'photo.jpg', { type: 'image/jpeg' });
    expect(validateImageFile(validFile)).toBeNull();
  });

  it('rejects unsupported MIME types and oversized files', () => {
    const pdf = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' });
    expect(validateImageFile(pdf)).toMatch(/jpeg, png, or webp/i);

    const empty = new File([], 'empty.png', { type: 'image/png' });
    expect(validateImageFile(empty)).toMatch(/empty/i);

    const oversized = new File([new Uint8Array(6 * 1024 * 1024)], 'huge.webp', {
      type: 'image/webp',
    });
    expect(validateImageFile(oversized)).toMatch(/5 MB/i);
  });
});

describe('validateReportForm', () => {
  it('returns normalized payload when valid', () => {
    const result = validateReportForm(BASE_VALID_FORM, null, '2026-12-08');
    expect(result.valid).toBe(true);
    expect(result.payload).toEqual({
      type: 'lost',
      title: 'Matte Black Headphones',
      description: 'Left on the second floor study table near the window.',
      category: 'electronics',
      locationText: 'Central Library',
      eventDate: '2026-12-01',
      colors: ['black', 'silver'],
      brand: 'Sony',
      tags: ['case', 'usb-c', 'sticker'],
      aiCharacteristics: null,
    });
  });

  it('rejects short fields and future dates', () => {
    const result = validateReportForm(
      {
        ...BASE_VALID_FORM,
        title: 'Hi',
        description: 'Too short',
        locationText: 'A',
        eventDate: '2026-12-20',
      },
      null,
      '2026-12-08',
    );

    expect(result.valid).toBe(false);
    expect(result.errors.title).toBeDefined();
    expect(result.errors.description).toBeDefined();
    expect(result.errors.locationText).toBeDefined();
    expect(result.errors.eventDate).toMatch(/future/i);
  });
});

describe('sanitizeFileName', () => {
  it('strips directory paths and unsafe characters for Storage paths', () => {
    expect(sanitizeFileName('../../My Photo (1).JPG')).toBe('my-photo-1-.jpg');
  });
});

describe('mapFirestoreReportDoc', () => {
  it('maps valid Firestore data and strips unexpected private fields', () => {
    const mapped = mapFirestoreReportDoc('rep-1', {
      type: 'found',
      status: 'open',
      title: 'Leather Wallet',
      description: 'Found near main gate with bus pass inside.',
      category: 'wallet_id',
      locationText: 'North Gate',
      eventDate: '2026-12-02',
      colors: ['brown'],
      brand: 'Fossil',
      tags: ['leather'],
      imageUrl: 'https://example.com/wallet.jpg',
      imageStoragePath: 'reports/u1/rep-1/wallet.jpg',
      imageHash: 'abc123',
      reporterId: 'u1',
      reporterDisplayName: 'Alex',
      hasVerificationQuestions: true,
      verificationPrompts: [{ id: 'q1', prompt: 'What card is inside?' }],
      expectedAnswer: 'SHOULD_NOT_APPEAR',
      activeClaimId: null,
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
    });

    expect(mapped).not.toBeNull();
    expect(mapped?.id).toBe('rep-1');
    expect(mapped?.category).toBe('wallet_id');
    expect(mapped && 'expectedAnswer' in mapped).toBe(false);
  });

  it('returns null for malformed documents missing valid report type', () => {
    expect(mapFirestoreReportDoc('bad-1', { title: 'Broken' })).toBeNull();
  });

  it('preserves Firestore image Data URLs and strips unsafe imageUrl schemes', () => {
    const safeDoc = mapFirestoreReportDoc('rep-img-1', {
      type: 'lost',
      status: 'open',
      title: 'Blue Bottle',
      description: 'Insulated steel bottle with dent near the bottom rim.',
      category: 'other',
      locationText: 'Gym Lobby',
      eventDate: '2026-12-03',
      colors: ['blue'],
      tags: [],
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      reporterId: 'u1',
      reporterDisplayName: 'Alex',
      hasVerificationQuestions: false,
      verificationPrompts: [],
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    });

    const unsafeDoc = mapFirestoreReportDoc('rep-img-2', {
      type: 'lost',
      status: 'open',
      title: 'Blue Bottle',
      description: 'Insulated steel bottle with dent near the bottom rim.',
      category: 'other',
      locationText: 'Gym Lobby',
      eventDate: '2026-12-03',
      colors: ['blue'],
      tags: [],
      imageUrl: 'javascript:alert(1)',
      reporterId: 'u1',
      reporterDisplayName: 'Alex',
      hasVerificationQuestions: false,
      verificationPrompts: [],
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    });

    expect(safeDoc?.imageUrl).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
    expect(unsafeDoc?.imageUrl).toBeNull();
  });
});

describe('filterReports', () => {
  const sampleReports: ItemReport[] = [
    {
      id: '1',
      type: 'lost',
      status: 'open',
      title: 'Sony Headphones',
      description: 'Black over-ear headphones in hard case.',
      category: 'electronics',
      locationText: 'Central Library',
      eventDate: '2026-12-03',
      colors: ['black'],
      brand: 'Sony',
      tags: ['audio'],
      imageUrl: null,
      imageStoragePath: null,
      imageHash: null,
      aiCharacteristics: null,
      reporterId: 'u1',
      reporterDisplayName: 'Alex',
      hasVerificationQuestions: false,
      verificationPrompts: [],
      activeClaimId: null,
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    },
    {
      id: '2',
      type: 'found',
      status: 'returned',
      title: 'Blue Umbrella',
      description: 'Compact folding umbrella found by café.',
      category: 'other',
      locationText: 'Student Union',
      eventDate: '2026-11-28',
      colors: ['blue'],
      brand: null,
      tags: ['rain'],
      imageUrl: null,
      imageStoragePath: null,
      imageHash: null,
      aiCharacteristics: null,
      reporterId: 'u2',
      reporterDisplayName: 'Sam',
      hasVerificationQuestions: false,
      verificationPrompts: [],
      activeClaimId: null,
      createdAt: '2026-11-28T10:00:00Z',
      updatedAt: '2026-11-29T10:00:00Z',
    },
  ];

  const baseFilters: SearchFilters = {
    query: '',
    type: 'all',
    category: 'all',
    location: '',
    dateFrom: '',
    dateTo: '',
    includeReturned: false,
  };

  it('excludes returned items by default and filters by keyword/category/location/date', () => {
    expect(filterReports(sampleReports, baseFilters).map((r) => r.id)).toEqual(['1']);

    expect(
      filterReports(sampleReports, {
        ...baseFilters,
        includeReturned: true,
        query: 'umbrella',
      }).map((r) => r.id),
    ).toEqual(['2']);

    expect(
      filterReports(sampleReports, {
        ...baseFilters,
        location: 'library',
        dateFrom: '2026-12-01',
        dateTo: '2026-12-05',
      }).map((r) => r.id),
    ).toEqual(['1']);
  });
});
