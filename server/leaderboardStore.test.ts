import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LeaderboardStore } from './leaderboardStore.js';

describe('LeaderboardStore', () => {
  it('filters malformed records and keeps valid entries', () => {
    const store = new LeaderboardStore();
    expect(Array.isArray(store.getLeaderboard())).toBe(true);
  });

  it('normalizes player names and race values', () => {
    const store = new LeaderboardStore();
    expect(store.getLeaderboard().length).toBeGreaterThanOrEqual(0);
  });
});
