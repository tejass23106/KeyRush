import { io, Socket } from 'socket.io-client';
import { Room, Passage } from '../types/game';
import { ChatMessage } from '../types/chat';

interface MultiplayerSession {
  roomCode: string;
  playerId: string;
  playerName: string;
  reconnectCredential?: string;
}

export interface RestoredTypingState {
  typedText: string;
  totalAttempts: number;
  correctAttempts: number;
  mistakeCount: number;
  accuracy: number;
  elapsedSeconds: number;
}

const SESSION_KEY = 'keyrush:multiplayer-session';

// Configure server URL via Vite env variable with fallback for local dev
const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
    ? window.location.origin
    : 'http://localhost:3001');

class SocketService {
  private socket: Socket | null = null;
  private subscriptions = new Map<string, Set<(...args: never[]) => void>>();
  private onSessionRestoredCallback?: (data: {
    room: Room;
    playerId: string;
    typingState?: RestoredTypingState;
  }) => void;
  public onSessionRestored(
    callback: (data: { room: Room; playerId: string; typingState?: RestoredTypingState }) => void
  ) {
    this.onSessionRestoredCallback = callback;
  }
  public offSessionRestored(callback: (data: { room: Room; playerId: string; typingState?: RestoredTypingState }) => void) {
    if (this.onSessionRestoredCallback === callback) {
      this.onSessionRestoredCallback = undefined;
    }
  }
  private saveSession(session: MultiplayerSession) {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (error) {
      console.error('Could not save multiplayer reconnection session.', error);
    }
  }

  private getSession(): MultiplayerSession | null {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);

      if (!saved) return null;

      const session = JSON.parse(saved) as MultiplayerSession;

      if (
        !session ||
        typeof session.roomCode !== 'string' ||
        typeof session.playerId !== 'string' ||
        typeof session.playerName !== 'string'
      ) {
        this.clearSession();
        return null;
      }

      return session;
    } catch (error) {
      console.error('Could not restore multiplayer reconnection session.', error);
      this.clearSession();
      return null;
    }
  }

  private clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      console.error('Could not clear multiplayer reconnection session.', error);
    }
  }
  public onPlayerLeft(
    callback: (data: {
      playerName: string;
      remainingPlayerCount: number;
    }) => void
  ) {
    this.socket?.on('player_left', callback);
  }
  public offPlayerLeft(callback: (data: { playerName: string; remainingPlayerCount: number }) => void) {
    this.socket?.off('player_left', callback);
  }

  public connect(): Socket {
    if (!this.socket) {
      this.socket = io(SERVER_URL, {
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        transports: ['websocket', 'polling'],
      });

      this.socket.on('connect', () => {
        const session = this.getSession();

        if (!session) return;

        this.socket?.emit(
          'join_room',
          {
            roomCode: session.roomCode,
            name: session.playerName,
            playerId: session.playerId,
            reconnectCredential: session.reconnectCredential,
          },
          (res: { ok?: boolean; room?: Room; playerId?: string; reconnectCredential?: string; typingState?: RestoredTypingState }) => {
            if (res?.ok && res.room && res.playerId) {
              this.saveSession({
                roomCode: res.room.code,
                playerId: res.playerId,
                playerName: session.playerName,
                reconnectCredential: res.reconnectCredential ?? session.reconnectCredential,
              });

              this.onSessionRestoredCallback?.({
                room: res.room,
                playerId: res.playerId,
                typingState: res.typingState,
              });
            } else {
              this.clearSession();
            }
          }
        );
      });
    }

    return this.socket;
  }
  public getSocketId(): string | null {
    return this.socket?.id || null;
  }

  public disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  public createRoom(name: string): Promise<{ ok: boolean; roomCode?: string; room?: Room; playerId?: string; error?: string }> {
    return new Promise((resolve) => {
      const socket = this.connect();
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: 'Room creation timed out. Please try again.' });
        }
      }, 8000);
      socket.emit('create_room', { name }, (res: {
        ok: boolean;
        roomCode?: string;
        room?: Room;
        playerId?: string;
        reconnectCredential?: string;
        error?: string;
      }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        if (res.ok && res.room && res.playerId) {
          this.saveSession({
            roomCode: res.room.code,
            playerId: res.playerId,
            playerName: name,
            reconnectCredential: res.reconnectCredential,
          });
        }

        resolve(res);
      });
    });
  }

  public joinRoom(roomCode: string, name: string, reconnectCredential?: string, playerId?: string): Promise<{ ok: boolean; room?: Room; playerId?: string; error?: string }> {
    return new Promise((resolve) => {
      const socket = this.connect();
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: 'Join request timed out. Please try again.' });
        }
      }, 8000);
      socket.emit('join_room', { roomCode, name, playerId, reconnectCredential }, (res: {
        ok: boolean;
        room?: Room;
        playerId?: string;
        reconnectCredential?: string;
        typingState?: RestoredTypingState;
        error?: string;
      }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        if (res.ok && res.room && res.playerId) {
          this.saveSession({
            roomCode: res.room.code,
            playerId: res.playerId,
            playerName: name,
            reconnectCredential: res.reconnectCredential,
          });
        }

        resolve(res);
      });
    });
  }

  public toggleReady() {
    this.socket?.emit('toggle_ready');
  }

  public startRace() {
    this.socket?.emit('start_race');
  }
  public sendTypingAction(key: string) {
    this.socket?.emit('typing_action', key);
  }



  public finishRace() {
    this.socket?.emit('finish_race');
  }

  public playAgain() {
    this.socket?.emit('play_again');
  }

  public leaveRoom() {
    this.clearSession();
    this.socket?.emit('leave_room');
  }

  // Event Listeners
  public onRoomUpdated(callback: (room: Room) => void) {
    this.socket?.on('room_updated', callback);
  }
  public offRoomUpdated(callback: (room: Room) => void) {
    this.socket?.off('room_updated', callback);
  }

  public onRaceCountdown(callback: (seconds: number) => void) {
    this.socket?.on('race_countdown', callback);
  }
  public offRaceCountdown(callback: (seconds: number) => void) {
    this.socket?.off('race_countdown', callback);
  }

  public onRaceStarted(callback: (data: { passage: Passage; startTimeMs: number; raceId: string }) => void) {
    this.socket?.on('race_started', callback);
  }
  public offRaceStarted(callback: (data: { passage: Passage; startTimeMs: number; raceId: string }) => void) {
    this.socket?.off('race_started', callback);
  }

  public onPlayerProgressUpdated(
    callback: (data: { playerId: string; progressRatio: number; wpm: number; accuracy: number }) => void
  ) {
    this.socket?.on('player_progress_updated', callback);
  }
  public offPlayerProgressUpdated(callback: (data: { playerId: string; progressRatio: number; wpm: number; accuracy: number }) => void) {
    this.socket?.off('player_progress_updated', callback);
  }

  public onPlayerFinished(
    callback: (data: { playerId: string; rank: number; finishTimeSeconds: number; wpm: number; accuracy: number }) => void
  ) {
    this.socket?.on('player_finished', callback);
  }
  public offPlayerFinished(callback: (data: { playerId: string; rank: number; finishTimeSeconds: number; wpm: number; accuracy: number }) => void) {
    this.socket?.off('player_finished', callback);
  }

  public onRaceFinished(callback: (data: { room: Room }) => void) {
    this.socket?.on('race_finished', callback);
  }
  public offRaceFinished(callback: (data: { room: Room }) => void) {
    this.socket?.off('race_finished', callback);
  }

  public onErrorMessage(callback: (error: string) => void) {
    this.socket?.on('error_message', callback);
  }
  public offErrorMessage(callback: (error: string) => void) {
    this.socket?.off('error_message', callback);
  }

  // Chat Methods
  public sendChatMessage(text: string): void {
    this.socket?.emit('chat_message', { text });
  }

  public onChatMessage(callback: (message: ChatMessage) => void) {
    this.socket?.on('chat_message', callback);
  }

  public onChatHistory(callback: (messages: ChatMessage[]) => void) {
    this.socket?.on('chat_history', callback);
  }

  public offChatMessage(callback?: (message: ChatMessage) => void) {
    this.socket?.off('chat_message', callback);
  }

  public offChatHistory(callback?: (messages: ChatMessage[]) => void) {
    this.socket?.off('chat_history', callback);
  }

  public removeAllListeners() {
    if (!this.socket) return;
    const subscriptionEvents = [
      'room_updated',
      'race_countdown',
      'race_started',
      'player_progress_updated',
      'player_finished',
      'race_finished',
      'error_message',
      'chat_message',
      'chat_history',
      'player_left',
    ] as const;
    subscriptionEvents.forEach((event) => this.socket?.off(event));
  }
}

export const socketService = new SocketService();
