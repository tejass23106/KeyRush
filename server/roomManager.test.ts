import { describe, expect, it } from 'vitest';
import { RoomManager } from './roomManager.js';

describe('RoomManager', () => {
  it('creates a room and rejects an uncredentialed reconnection', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', ' Host ');

    expect(host.room.players).toHaveLength(1);
    expect(host.reconnectCredential).toBeTruthy();
    expect(manager.joinRoom(
      'socket-b',
      host.room.code,
      'Attacker',
      'not-the-secret',
      host.player.id
    ).ok).toBe(false);
  });

  it('allows credentialed reconnection to restore typing text', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', 'Host');
    const player = host.player;

    const reconnected = manager.joinRoom(
      'socket-reconnected',
      host.room.code,
      'Host',
      host.reconnectCredential,
      player.id
    );

    expect(reconnected.ok).toBe(true);
    expect(reconnected.player?.id).toBe(player.id);
    expect(reconnected.typingText).toBe('');
  });

  it('requires a host and two ready players to start a race', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', 'Host');
    manager.joinRoom('socket-b', host.room.code, 'Guest');

    expect(manager.startRacePrecheck('socket-b').ok).toBe(false);

    const hostStart = manager.startRacePrecheck('socket-a');
    expect(hostStart.ok).toBe(false);
  });

  it('enforces room capacity', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', 'A');

    manager.joinRoom('socket-b', host.room.code, 'B');
    manager.joinRoom('socket-c', host.room.code, 'C');
    manager.joinRoom('socket-d', host.room.code, 'D');
    const fifth = manager.joinRoom('socket-e', host.room.code, 'E');

    expect(fifth.ok).toBe(false);
  });
});
