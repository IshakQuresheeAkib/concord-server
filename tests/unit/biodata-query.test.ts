import { describe, expect, it } from 'vitest';
import {
  buildBiodataMongoFilter,
  parseBiodataListFilters,
} from '../../src/modules/biodatas/biodatas.repository.js';

describe('biodata query parsing and Mongo filter builder', () => {
  it('marks matchNone when type is literal "undefined" from pre-load client queries', () => {
    const parsed = parseBiodataListFilters({ type: 'undefined' });

    expect(parsed.matchNone).toBe(true);
  });

  it('ignores empty string filters and parses inclusive integer age bounds', () => {
    const parsed = parseBiodataListFilters({
      type: '',
      location: '',
      minAge: '18',
      maxAge: '40',
    });

    expect(parsed).toEqual({
      matchNone: false,
      type: undefined,
      location: undefined,
      minAge: 18,
      maxAge: 40,
    });
  });

  it('builds inclusive $expr $convert age filter alongside type and location', () => {
    const filter = buildBiodataMongoFilter({
      matchNone: false,
      type: 'Female',
      location: 'Dhaka',
      minAge: 18,
      maxAge: 40,
    });

    expect(filter).toMatchObject({
      BiodataType: 'Female',
      PermanentDivision: 'Dhaka',
    });
    expect(filter.$expr).toBeDefined();
  });
});
