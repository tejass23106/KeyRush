import { describe, expect, it } from 'vitest';
import { StatisticsStore } from './statisticsStore.js';

describe('StatisticsStore', () => {
  it('returns a safe array for player history', () => {
    const store = new StatisticsStore();
    expect(Array.isArray(store.getPlayerHistory('No Such Player'))).toBe(true);
  });

  it('returns all records as an array', () => {
    const store = new StatisticsStore();
    expect(Array.isArray(store.getAllRecords())).toBe(true);
  });
});
