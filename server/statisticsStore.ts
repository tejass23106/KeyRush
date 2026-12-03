import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Room, WpmSample } from '../src/types/game.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'statistics.json');

const MAX_RECORDS = 10000;

export interface MultiplayerRaceRecord {
  id: string;
  raceId: string;
  playerId: string;
  playerName: string;
  roomCode: string;
  playedAt: string;
  passageId: string;
  passageTitle: string;
  rank: number;
  wpm: number;
  accuracy: number;
  progressRatio: number;
  isFinished: boolean;
  finishTimeSeconds?: number;
  wpmHistory: WpmSample[];
}

export class StatisticsStore {
  private read(): { records: MultiplayerRaceRecord[]; usable: boolean } {
    try {
      if (!fs.existsSync(DATA_FILE)) return { records: [], usable: true };

      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      if (!raw.trim()) return { records: [], usable: false };
      const data: unknown = JSON.parse(raw);

      if (!Array.isArray(data)) return { records: [], usable: false };
      const records = data.filter((record): record is MultiplayerRaceRecord =>
        record !== null &&
        typeof record === 'object' &&
        typeof (record as MultiplayerRaceRecord).id === 'string' &&
        typeof (record as MultiplayerRaceRecord).raceId === 'string' &&
        typeof (record as MultiplayerRaceRecord).playerName === 'string' &&
        typeof (record as MultiplayerRaceRecord).playedAt === 'string' &&
        !Number.isNaN(Date.parse((record as MultiplayerRaceRecord).playedAt)) &&
        Number.isFinite((record as MultiplayerRaceRecord).wpm) &&
        Number.isFinite((record as MultiplayerRaceRecord).accuracy)
      ).map((record) => ({
        ...record,
        wpm: Math.max(0, record.wpm),
        accuracy: Math.min(100, Math.max(0, record.accuracy)),
        progressRatio: Number.isFinite(record.progressRatio)
          ? Math.min(1, Math.max(0, record.progressRatio))
          : 0,
        wpmHistory: Array.isArray(record.wpmHistory)
          ? record.wpmHistory.filter((sample) =>
              sample &&
              Number.isFinite(sample.timeSeconds) &&
              Number.isFinite(sample.wpm)
            ).map((sample) => ({
              timeSeconds: Math.max(0, sample.timeSeconds),
              wpm: Math.max(0, sample.wpm),
            }))
          : [],
      }));
      return { records, usable: true };
    } catch {
      console.error('Could not read multiplayer statistics.');
      return { records: [], usable: false };
    }
  }

  private write(records: MultiplayerRaceRecord[]): void {
    const tempFile = `${DATA_FILE}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tempFile, JSON.stringify(records, null, 2), 'utf8');
      fs.renameSync(tempFile, DATA_FILE);
    } catch (error) {
      console.error('Could not write multiplayer statistics.', error);
      try {
        if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      } catch (cleanupError) {
        console.error('Could not clean temporary statistics file.', cleanupError);
      }
    }
  }

  public recordRace(room: Room): void {
    const read = this.read();
    if (!read.usable) return;
    const records = read.records;

    const playedAt = new Date().toISOString();
    const raceId = room.raceId ?? `${room.code}-${Date.now()}`;
    if (records.some((record) => record.raceId === raceId)) return;

    for (const player of room.players) {
      const playerName = player.name.trim().slice(0, 30);

      if (!playerName) continue;

      const record: MultiplayerRaceRecord = {
        id: `${raceId}-${player.id}`,
        raceId,
        playerId: player.id,
        playerName,
        roomCode: room.code,
        playedAt,
        passageId: room.passage.id,
        passageTitle: room.passage.title,
        rank: player.finishRank ?? 0,
        wpm: Math.max(0, Number(player.wpm) || 0),
        accuracy: Math.min(
          100,
          Math.max(0, Number(player.accuracy) || 0)
        ),
        progressRatio: Math.min(
          1,
          Math.max(0, Number(player.progressRatio) || 0)
        ),
        isFinished: player.isFinished,
        finishTimeSeconds: player.finishTimeSeconds,
        wpmHistory: (player.wpmHistory ?? []).map((sample: WpmSample) => ({
          timeSeconds: sample.timeSeconds,
          wpm: sample.wpm,
        })),
      };

      records.push(record);
    }

    // Keep the most recent records.
    records.sort(
      (a, b) =>
        new Date(b.playedAt).getTime() -
        new Date(a.playedAt).getTime()
    );

    this.write(records.slice(0, MAX_RECORDS));
  }

  public getPlayerHistory(playerName: string): MultiplayerRaceRecord[] {
    const key = playerName.trim().toLowerCase();

    if (!key) return [];

    return this.read().records
      .filter(
        (record) => record.playerName.trim().toLowerCase() === key
      )
      .sort(
        (a, b) =>
          new Date(b.playedAt).getTime() -
          new Date(a.playedAt).getTime()
      );
  }

  public getAllRecords(): MultiplayerRaceRecord[] {
    return this.read().records;
  }
}