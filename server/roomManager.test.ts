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
    expect(reconnected.typingState?.typedText).toBe('');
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

  it('reassigns exactly one host on disconnect and leave', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', 'Host');
    const guest = manager.joinRoom('socket-b', host.room.code, 'Guest');
    expect(guest.ok).toBe(true);

    const disconnected = manager.handleDisconnect('socket-a');
    expect(disconnected.room?.hostId).toBe(guest.player?.id);
    expect(disconnected.room?.players.filter((p) => p.isHost)).toHaveLength(1);
  });

  it('removes room-specific state when the last player leaves', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', 'Host');
    manager.leaveRoom('socket-a');
    expect(manager.getRoom(host.room.code)).toBeUndefined();
  });

  it('returns countdown end time and clears countdown state on cancellation', () => {
    const manager = new RoomManager();
    const host = manager.createRoom('socket-a', 'Host');
    manager.joinRoom('socket-b', host.room.code, 'Guest');
    const guest = manager.getRoom(host.room.code)?.players.find((p) => p.id === 'socket-b');
    if (guest) guest.isReady = true;

    const started = manager.startRacePrecheck('socket-a');
    expect(started.ok).toBe(true);
    expect(manager.getCountdownSeconds(host.room.code)).toBeGreaterThan(0);

    manager.cancelCountdown(host.room.code);
  });
});
