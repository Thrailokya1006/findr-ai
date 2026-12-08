import { describe, expect, it } from 'vitest';
import { parseLocalSearchIntent, runLocalDiscoverySearch } from './localDiscovery';
import { SAMPLE_REPORTS } from './sampleData';

describe('parseLocalSearchIntent', () => {
  it('parses natural-language lost query with color, category, location, and relative date', () => {
    const intent = parseLocalSearchIntent(
      'I lost a black backpack near the library yesterday.',
      null,
      '2026-12-06',
    );

    expect(intent.inferredTargetType).toBe('found');
    expect(intent.characteristics.likelyCategory).toBe('bag_luggage');
    expect(intent.characteristics.colors).toEqual(['black']);
    expect(intent.inferredLocation).toBe('library');
    expect(intent.inferredDate).toBe('2026-12-05');
  });

  it('infers lost target when user reports finding an item', () => {
    const intent = parseLocalSearchIntent(
      'I found a navy Sony headphones case at Central Library today',
      null,
      '2026-12-06',
    );

    expect(intent.inferredTargetType).toBe('lost');
    expect(intent.characteristics.likelyCategory).toBe('electronics');
    expect(intent.characteristics.brandOrText).toBe('Sony');
    expect(intent.inferredDate).toBe('2026-12-06');
  });

  it('ranks opposite-type sample reports from natural-language clues', () => {
    const result = runLocalDiscoverySearch(
      'I lost black Sony headphones in a grey case near Central Library yesterday',
      null,
      'found',
      SAMPLE_REPORTS,
      '2026-12-06',
    );

    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches[0]?.candidateReport.id).toBe('sample-found-1');
  });
});
