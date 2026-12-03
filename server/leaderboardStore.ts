import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Player } from '../src/types/game.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'leaderboard.json');

export interface LeaderboardEntry {
  name: string;
  bestWpm: number;
  bestAccuracy: number;
  racesPlayed: number;
  raceWins: number;
}

export class LeaderboardStore {
  private read(): { entries: LeaderboardEntry[]; usable: boolean } {
    try {
      if (!fs.existsSync(DATA_FILE)) return { entries: [], usable: true };

      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      if (!raw.trim()) return { entries: [], usable: false };
      const data: unknown = JSON.parse(raw);
      if (!Array.isArray(data)) return { entries: [], usable: false };
      const entries = data
        .filter((item): item is Record<string, unknown> =>
          item !== null &&
          typeof item === 'object' &&
          typeof (item as Record<string, unknown>).name === 'string' &&
          typeof (item as Record<string, unknown>).bestWpm === 'number' &&
          typeof (item as Record<string, unknown>).bestAccuracy === 'number' &&
          typeof (item as Record<string, unknown>).racesPlayed === 'number' &&
          typeof (item as Record<string, unknown>).raceWins === 'number'
        )
        .map((item) => ({
          name: (item.name as string).trim().slice(0, 30),
          bestWpm: Math.max(0, item.bestWpm as number),
          bestAccuracy: Math.min(100, Math.max(0, item.bestAccuracy as number)),
          racesPlayed: Math.max(0, Math.floor(item.racesPlayed as number)),
          raceWins: Math.max(0, Math.floor(item.raceWins as number)),
        }));
      return { entries, usable: true };
    } catch {
      console.error('Could not read leaderboard data.');
      return { entries: [], usable: false };
    }
  }

  private write(entries: LeaderboardEntry[]): void {
    const tempFile = `${DATA_FILE}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tempFile, JSON.stringify(entries, null, 2), 'utf8');
      fs.renameSync(tempFile, DATA_FILE);
    } catch (error) {
      console.error('Could not write leaderboard data.', error);
      try {
        if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      } catch (cleanupError) {
        console.error('Could not clean temporary leaderboard file.', cleanupError);
      }
    }
  }

  public getLeaderboard(): LeaderboardEntry[] {
    return this.read().entries
      .sort(
        (a, b) =>
          b.raceWins - a.raceWins ||
          b.bestWpm - a.bestWpm ||
          b.bestAccuracy - a.bestAccuracy
      )
      .slice(0, 100);
  }

  public recordRace(players: Player[]): void {
    const read = this.read();
    if (!read.usable) return;
    const entries = read.entries;

    for (const player of players) {
      const name = player.name.trim().slice(0, 30);
      if (!name) continue;

      const key = name.toLowerCase();
      let entry = entries.find((item) => item.name.toLowerCase() === key);

      if (!entry) {
        entry = {
          name,
          bestWpm: 0,
          bestAccuracy: 0,
          racesPlayed: 0,
          raceWins: 0,
        };
        entries.push(entry);
      }

      entry.racesPlayed += 1;
      entry.bestWpm = Math.max(
        entry.bestWpm,
        Math.max(0, Number(player.wpm) || 0)
      );
      entry.bestAccuracy = Math.max(
        entry.bestAccuracy,
        Math.min(100, Math.max(0, Number(player.accuracy) || 0))
      );

      if (player.finishRank === 1) {
        entry.raceWins += 1;
      }
    }

    this.write(entries);
  }
}