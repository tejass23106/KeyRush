import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { RoomManager } from './roomManager.js';
import { LeaderboardStore } from './leaderboardStore.js';
import { StatisticsStore } from './statisticsStore.js';
import type { Room, Player } from '../src/types/game.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env for local development without overriding hosted environment variables.
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const app = express();
const httpServer = createServer(app);

// Configure CORS origins explicitly in production.
const allowedOriginsEnv = process.env.ALLOWED_ORIGINS;
let corsOrigins: string[] | string = [
  'http://localhost:3000',
  'http://localhost:5173',
];

if (allowedOriginsEnv && allowedOriginsEnv !== '*') {
  corsOrigins = allowedOriginsEnv.split(',').map((origin) => origin.trim());
} else if (allowedOriginsEnv === '*' && process.env.NODE_ENV !== 'production') {
  corsOrigins = '*';
}

app.use(
  cors({
    origin: corsOrigins,
    methods: ['GET', 'POST'],
  })
);
app.use(express.json());
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

const io = new Server(httpServer, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST'],
  },
  pingTimeout: 20000,
  pingInterval: 10000,
});

const roomManager = new RoomManager();
roomManager.setRoomUpdateCallback((room: Room, playerName: string) => {
  io.to(room.code).emit('room_updated', room);

  io.to(room.code).emit('player_left', {
    playerName,
    remainingPlayerCount: room.players.length,
  });
});
const leaderboardStore = new LeaderboardStore();
const statisticsStore = new StatisticsStore();

// Chat data structures (module-level)
interface ChatMessage {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

const chatHistory = new Map<string, ChatMessage[]>(); // roomCode → messages[]
const chatRateLimiter = new Map<string, number>(); // socketId → lastMessageTime
const roomCreateLimiter = new Map<string, number[]>();
const roomJoinLimiter = new Map<string, number[]>();
const typingRateLimiter = new Map<string, { windowStart: number; count: number }>();

function isRateLimited(
  limiter: Map<string, number[]>,
  socketId: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const recent = (limiter.get(socketId) ?? []).filter((timestamp) => now - timestamp < windowMs);
  if (recent.length >= maxRequests) {
    limiter.set(socketId, recent);
    return true;
  }
  recent.push(now);
  limiter.set(socketId, recent);
  return false;
}

// Health Check Endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    activeRooms: roomManager.getActiveRoomsCount(),
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
});
// Leaderboard API
app.get('/api/leaderboard', (_req, res) => {
  res.json(leaderboardStore.getLeaderboard());
});
// Multiplayer Statistics API
app.get('/api/statistics', (req, res) => {
  const name = req.query.name;

  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({
      error: 'A valid player name is required.',
    });
    return;
  }

  res.json(statisticsStore.getPlayerHistory(name));
});
// Socket.IO Connection Handlers
io.on('connection', (socket: Socket) => {
  // 1. Create Room
  socket.on('create_room', (payload: unknown, callback) => {
    try {
      if (isRateLimited(roomCreateLimiter, socket.id, 5, 60_000)) {
        if (typeof callback === 'function') {
          callback({ ok: false, error: 'Too many room creation requests. Please wait.' });
        }
        return;
      }
      const name =
        payload && typeof payload === 'object'
          ? (payload as { name?: unknown }).name
          : undefined;
      if (
        typeof name !== 'string' ||
        name.trim().length === 0 ||
        name.trim().length > 30
      ) {
        if (callback) callback({ ok: false, error: 'Valid display name is required.' });
        return;
      }
      const { room, player, reconnectCredential } = roomManager.createRoom(socket.id, name);
      socket.join(room.code);
      if (callback) callback({
        ok: true,
        roomCode: room.code,
        room,
        playerId: player.id,
        reconnectCredential,
        typingText: '',
      });
      io.to(room.code).emit('room_updated', room);
    } catch (error: unknown) {
      console.error('Failed to create room.', error);
      if (callback) callback({ ok: false, error: 'Failed to create room.' });
    }
  });

  // 2. Join Room
  socket.on(
    'join_room',
    (
      payload: unknown,
      callback
    ) => {
      if (isRateLimited(roomJoinLimiter, socket.id, 10, 60_000)) {
        if (typeof callback === 'function') {
          callback({ ok: false, error: 'Too many join requests. Please wait.' });
        }
        return;
      }
      const data =
        payload && typeof payload === 'object'
          ? payload as { roomCode?: unknown; name?: unknown; reconnectCredential?: unknown; playerId?: unknown }
          : {};
      const roomCode = typeof data.roomCode === 'string' ? data.roomCode : '';
      const name = typeof data.name === 'string' ? data.name : '';
      const reconnectCredential =
        typeof data.reconnectCredential === 'string'
          ? data.reconnectCredential
          : undefined;
      const reconnectPlayerId =
        typeof data.playerId === 'string'
          ? data.playerId
          : undefined;
      if (!roomCode || typeof roomCode !== 'string') {
        if (callback) callback({ ok: false, error: 'Valid room code is required.' });
        return;
      }
      if (!/^[A-Z2-9]{6}$/i.test(roomCode.trim())) {
        if (callback) callback({ ok: false, error: 'Valid room code is required.' });
        return;
      }
      if (name.trim().length === 0 || name.trim().length > 30) {
        if (callback) callback({ ok: false, error: 'Valid display name is required.' });
        return;
      }

      const result = roomManager.joinRoom(
        socket.id,
        roomCode,
        name,
        reconnectCredential,
        reconnectPlayerId
      );
      if (!result.ok || !result.room) {
        if (callback) callback({ ok: false, error: result.error });
        return;
      }

      socket.join(result.room.code);

      // Send chat history to the joining socket only
      const history = chatHistory.get(result.room.code) ?? [];
      if (history.length > 0) {
        socket.emit('chat_history', history);
      }

      if (callback) callback({
        ok: true,
        room: result.room,
        playerId: result.player?.id,
        reconnectCredential: result.reconnectCredential,
        typingState: result.typingState,
      });
      io.to(result.room.code).emit('room_updated', result.room);
    }
  );

  // 3. Toggle Ready Status
  socket.on('toggle_ready', () => {
    const { room, error } = roomManager.toggleReady(socket.id);
    if (error) {
      socket.emit('error_message', error);
      return;
    }
    if (room) {
      io.to(room.code).emit('room_updated', room);
    }
  });

  // 4. Host Start Race
  socket.on('start_race', () => {
    const { ok, room, error } = roomManager.startRacePrecheck(socket.id);
    if (!ok || !room) {
      socket.emit('error_message', error || 'Cannot start race.');
      return;
    }

    io.to(room.code).emit('room_updated', room);

    let countdown = 3;
    io.to(room.code).emit('race_countdown', countdown);

    const countdownInterval = setInterval(() => {
      if (!roomManager.canStartCountdown(room.code)) {
        roomManager.cancelCountdown(room.code);
        return;
      }
      countdown -= 1;
      if (countdown > 0) {
        io.to(room.code).emit('race_countdown', countdown);
      } else {
        clearInterval(countdownInterval);
        roomManager.cancelCountdown(room.code);
        room.state = 'RACING';
        room.startTimeMs = Date.now();
        room.countdownStartTimeMs = undefined;
        room.countdownEndTimeMs = undefined;
        io.to(room.code).emit('race_started', {
          passage: room.passage,
          startTimeMs: room.startTimeMs,
          raceId: room.raceId,
        });
        io.to(room.code).emit('room_updated', room);
      }
    }, 1000);
    roomManager.setCountdownTimer(room.code, countdownInterval);
  });
  // Server-authoritative typing action
  socket.on('typing_action', (key: unknown) => {
    if (typeof key !== 'string') return;
    const now = Date.now();
    const rate = typingRateLimiter.get(socket.id);
    if (!rate || now - rate.windowStart >= 1000) {
      typingRateLimiter.set(socket.id, { windowStart: now, count: 1 });
    } else {
      rate.count += 1;
      if (rate.count > 100) return;
    }
    const { room, player } = roomManager.processTypingAction(
      socket.id,
      key
    );

    if (room && player) {
      io.to(room.code).emit('player_progress_updated', {
        playerId: player.id,
        progressRatio: player.progressRatio,
        wpm: player.wpm,
        accuracy: player.accuracy,
      });
    }
  });


  // Finish Race — server validates completion and calculates results.
  socket.on('finish_race', () => {
    const { room, player, isRaceComplete } =
      roomManager.playerFinished(socket.id);

    if (room && player) {
      io.to(room.code).emit('player_finished', {
        playerId: player.id,
        rank: player.finishRank,
        finishTimeSeconds: player.finishTimeSeconds,
        wpm: player.wpm,
        accuracy: player.accuracy,
      });

      io.to(room.code).emit('room_updated', room);

      if (isRaceComplete) {
        leaderboardStore.recordRace(room.players);
        statisticsStore.recordRace(room);
        io.to(room.code).emit('race_finished', { room });
      }
    }
  });


  // 7. Reset Room for Play Again
  socket.on('play_again', () => {
    const { ok, room, error } = roomManager.resetRoomToLobby(socket.id);
    if (!ok || !room) {
      socket.emit('error_message', error || 'Cannot reset race.');
      return;
    }
    io.to(room.code).emit('room_updated', room);
  });

  // 8. Leave Room
  socket.on('leave_room', () => {
    const mapping = roomManager.getPlayerMapping(socket.id);
    const roomCodeBeforeLeave = mapping?.roomCode;

    const { room, playerName } = roomManager.leaveRoom(socket.id);
    chatRateLimiter.delete(socket.id);

    if (room && playerName) {
      // Update the remaining players first.
      socket.to(room.code).emit('room_updated', room);

      // Notify only the other players.
      socket.to(room.code).emit('player_left', {
        playerName,
        remainingPlayerCount: room.players.length,
      });
    }

    // Remove the leaving socket from the room.
    if (room) {
      socket.leave(room.code);
    }

    // Clean up chat history if room is now empty / destroyed
    if (roomCodeBeforeLeave) {
      const stillExists = roomManager.getRoom(roomCodeBeforeLeave);
      if (!stillExists) {
        chatHistory.delete(roomCodeBeforeLeave);
      }
    }
  });

  // Chat message handler
  socket.on('chat_message', (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const text = (payload as { text?: unknown }).text;
    // Rate limiting: allow max 1 message per 500ms per socket
    const now = Date.now();
    const lastTime = chatRateLimiter.get(socket.id) ?? 0;
    if (now - lastTime < 500) return;
    chatRateLimiter.set(socket.id, now);

    // Validate sender is in a room
    const mapping = roomManager.getPlayerMapping(socket.id);
    if (!mapping) return;

    const room = roomManager.getRoom(mapping.roomCode);
    if (!room) return;

    const player = room.players.find((p: Player) => p.id === mapping.playerId);
    if (!player) return;

    // Validate message
    if (typeof text !== 'string') return;
    const trimmed = text.trim();
    if (
      !trimmed ||
      trimmed.length > 200 ||
      /[\u0000-\u0008\u000B\u000C\u0000-\u001F\u007F]/.test(trimmed)
    ) return;

    // Build message with server-trusted sender identity
    const msg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      roomCode: room.code,
      senderId: player.id,
      senderName: player.name, // server-trusted name, not from client
      text: trimmed,
      timestamp: Date.now(),
    };

    // Store in history (max 100 per room)
    const history = chatHistory.get(room.code) ?? [];
    history.push(msg);
    if (history.length > 100) history.splice(0, history.length - 100);
    chatHistory.set(room.code, history);

    // Broadcast to room
    io.to(room.code).emit('chat_message', msg);
  });

  // 9. Disconnect Handling
  socket.on('disconnect', () => {
    roomCreateLimiter.delete(socket.id);
    roomJoinLimiter.delete(socket.id);
    typingRateLimiter.delete(socket.id);
    const mapping = roomManager.getPlayerMapping(socket.id);
    const roomCodeBeforeDisconnect = mapping?.roomCode;

    const { room } = roomManager.handleDisconnect(socket.id);
    chatRateLimiter.delete(socket.id);

    if (room) {
      io.to(room.code).emit('room_updated', room);
    }

    // Clean up chat history if room was destroyed on disconnect
    if (roomCodeBeforeDisconnect && !room) {
      chatHistory.delete(roomCodeBeforeDisconnect);
    }
  });
});

// Production Static Asset Serving & SPA Fallback
const distPath = path.resolve(__dirname, '../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`KeyRush Backend Server listening on port ${PORT}`);
});

// Graceful Shutdown Signal Handling
const gracefulShutdown = (signal: string) => {
  console.log(`Received ${signal}. Shutting down KeyRush server gracefully...`);
  httpServer.close(() => {
    console.log('HTTP and WebSocket server closed.');
    process.exit(0);
  });
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
