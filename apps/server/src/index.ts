import cors from "cors";
import express from "express";
import helmet from "helmet";
import session from "express-session";
import cookieParser from "cookie-parser";
import { createServer } from "http";
import { Server } from "socket.io";
import {
  HostCreateRoomSchema,
  HostUpdateSettingsSchema,
  JoinRoomPayloadSchema,
  SubmissionPayloadSchema,
  VotePayloadSchema,
  UseAbilityPayloadSchema,
  RoomState,
  ServerToClientEvents,
  ClientToServerEvents,
  GameSettings,
  ChatMessagePayload,
} from "@memegenius/shared";
import type { Player } from "@memegenius/shared";
import { env } from "./config/env.js";
import { logger } from "./logger.js";
import { RoomService } from "./services/room-service.js";
import passport from "./auth/passport.js";
import authRoutes from "./auth/routes.js";
import adminRoutes from "./auth/admin-routes.js";
import creatorRoutes from "./auth/creator-routes.js";
import { getUploadsPath } from "./utils/upload.js";
import { packDb, userDb } from "./db/database.js";
import type { UserRow } from "./db/database.js";
import { requireAuth } from "./middleware/auth.js";
import { join } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { existsSync, readFileSync } from "fs";
import { v4 as uuid } from "uuid";
import "./db/database.js"; // initialize database

const app = express();

// behind cloudflare / nginx, trust the proxy so secure cookies & helmet work
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: { policy: "no-referrer" },
  }),
);

app.use((_, res, next) => {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

// session configuration
const sessionMiddleware = session({
  secret: env.sessionSecret,
  resave: true, // changed to true to ensure session is saved
  saveUninitialized: true, // changed to true to ensure cookie is set
  cookie: {
    secure: env.nodeEnv === "production",
    httpOnly: true,
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    sameSite: env.nodeEnv === "production" ? "none" : "lax",
    ...(env.nodeEnv === "production" && { domain: ".ptr.gg" }),
  },
});

app.use(cookieParser());
app.use(sessionMiddleware);

app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json());
app.use(passport.initialize());
app.use(passport.session());

// protected static file serving for uploaded images
app.get("/uploads/memes/:filename", requireAuth, (req, res) => {
  const filename = req.params.filename;
  if (!filename) {
    return res.status(400).json({ error: "Missing filename" });
  }
  // sanitize filename to prevent directory traversal
  if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const filePath = join(getUploadsPath(), filename);
  if (!existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }

  // determine content type
  const ext = filename.split(".").pop()?.toLowerCase();
  const contentType =
    ext === "png"
      ? "image/png"
      : ext === "jpg" || ext === "jpeg"
        ? "image/jpeg"
        : ext === "gif"
          ? "image/gif"
          : ext === "webp"
            ? "image/webp"
            : "application/octet-stream";

  try {
    const fileData = readFileSync(filePath);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Vary", "Origin, Cookie");
    res.send(fileData);
  } catch (error) {
    res.status(500).json({ error: "Failed to read file" });
  }
});

// protected api - get packs for selection (authenticated users only)
app.get("/api/packs", requireAuth, (_req, res) => {
  const packs = packDb.getAll();
  res.json({ packs: packs.map((p) => ({ id: p.id, name: p.name })) });
});

// auth routes
app.use("/api/auth", authRoutes);

// admin routes
app.use("/api/admin", adminRoutes);

// creator routes
app.use("/api/creator", creatorRoutes);

app.get("/healthz", (_req, res) => {
  res.json({ status: "ok", time: Date.now() });
});

const httpServer = createServer(app);

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: env.corsOrigin,
    credentials: true,
  },
});

// socket.io session middleware
io.use((socket, next) => {
  sessionMiddleware(socket.request as any, {} as any, () => {
    const req = socket.request as any;
    if (req.session && req.session.passport?.user) {
      // deserialize user from session (passport stores just the id)
      passport.deserializeUser(req.session.passport.user, (err, user) => {
        if (err || !user) {
          next(new Error("Not authenticated"));
        } else {
          (socket as any).user = user;
          next();
        }
      });
    } else {
      next(new Error("Not authenticated"));
    }
  });
});

const roomService = new RoomService(io);
const connections = new Map<string, { roomCode: string; playerId: string; userId?: string }>();
const pendingReconnections = new Map<
  string,
  { roomCode: string; playerId: string; timeout: NodeJS.Timeout }
>();
const RECONNECT_GRACE_MS = 30_000;

const clearPendingReconnection = (userId?: string) => {
  if (!userId) {
    return;
  }
  const pending = pendingReconnections.get(userId);
  if (pending) {
    clearTimeout(pending.timeout);
    pendingReconnections.delete(userId);
  }
};

const emitRoom = (roomCode: string) => {
  const room = roomService.getRoom(roomCode);
  if (room) {
    io.to(roomCode).emit("room:updated", sanitizeRoom(room));
  }
};

const sanitizeRoom = (room: RoomState) => ({
  ...room,
  players: room.players.map((player) => ({ ...player })),
  round: room.round ? { ...room.round, submissions: room.round.submissions.map((submission) => ({ ...submission })) } : undefined,
  abilityHistory: room.abilityHistory ? [...room.abilityHistory] : [],
});

const mapUserRowToPassportUser = (row: UserRow): import("./auth/passport.js").User => {
  const base: import("./auth/passport.js").User = {
    id: row.id,
    discordId: row.discord_id,
    username: row.username,
    discriminator: row.discriminator,
    avatar: row.avatar,
    isAdmin: row.is_admin === 1,
    isCreator: row.is_creator === 1,
  };

  if (row.nickname) {
    base.nickname = row.nickname;
  }
  if (row.email) {
    base.email = row.email;
  }

  return base;
};

io.on("connection", (socket) => {
  const user = (socket as any).user;
  if (!user) {
    socket.disconnect();
    return;
  }

  logger.info("Client connected", { socket: socket.id, userId: user.id });

  const tryAutoRejoin = () => {
    const pending = pendingReconnections.get(user.id);
    if (!pending) {
      return;
    }

    clearTimeout(pending.timeout);
    pendingReconnections.delete(user.id);

    try {
      const room = roomService.getRoom(pending.roomCode);
      if (!room) {
        return;
      }

      const player = room.players.find((entry: Player) => entry.id === pending.playerId);
      if (!player) {
        return;
      }

      socket.join(pending.roomCode);
      connections.set(socket.id, {
        roomCode: pending.roomCode,
        playerId: pending.playerId,
        userId: user.id,
      });
      roomService.reconnect(pending.roomCode, pending.playerId);
      socket.emit("player:rejoined", { roomCode: pending.roomCode, playerId: pending.playerId });
      emitRoom(pending.roomCode);
      logger.info("Player auto-rejoined after reconnect", {
        roomCode: pending.roomCode,
        playerId: pending.playerId,
      });
    } catch (error) {
      logger.error("Failed to auto-rejoin player", {
        userId: user.id,
        error,
      });
    }
  };

  tryAutoRejoin();

  const getContext = () => {
    const ctx = connections.get(socket.id);
    if (!ctx) {
      throw new Error("You need to join a room first");
    }
    return ctx;
  };

  const ensureHost = () => {
    const ctx = getContext();
    const room = roomService.getRoomOrThrow(ctx.roomCode);
    if (room.hostId !== ctx.playerId) {
      throw new Error("Host action required");
    }
    return ctx;
  };

  socket.on("host:createRoom", (payload, callback) => {
    try {
      const sessionUser = (socket as any).user as import("./auth/passport.js").User;
      if (!sessionUser || !sessionUser.id) {
        throw new Error("User not authenticated");
      }
      // fetch fresh user data from database to get latest nickname/avatar
      const userRow = userDb.getById(sessionUser.id);
      if (!userRow) {
        throw new Error("User not found");
      }
      const user = mapUserRowToPassportUser(userRow);
      clearPendingReconnection(user.id);
      const parsed = HostCreateRoomSchema.parse(payload);
      const { room, host } = roomService.createRoom(parsed, user);
      socket.join(room.code);
      connections.set(socket.id, { roomCode: room.code, playerId: host.id, userId: user.id });
      callback({ roomCode: room.code, playerId: host.id });
      socket.emit("room:created", sanitizeRoom(room));
    } catch (error) {
      logger.error("Failed to create room", { error });
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("player:join", (payload, callback) => {
    try {
      const sessionUser = (socket as any).user as import("./auth/passport.js").User;
      if (!sessionUser || !sessionUser.id) {
        throw new Error("User not authenticated");
      }
      // fetch fresh user data from database to get latest nickname/avatar
      const userRow = userDb.getById(sessionUser.id);
      if (!userRow) {
        throw new Error("User not found");
      }
      const user = mapUserRowToPassportUser(userRow);
      
      // Check if user is already connected to a different room and remove them
      const existingConnection = connections.get(socket.id);
      if (existingConnection) {
        // user is switching rooms - disconnect from old room first
        roomService.disconnect(existingConnection.roomCode, existingConnection.playerId);
        connections.delete(socket.id);
      }
      
      clearPendingReconnection(user.id);
      const parsed = JoinRoomPayloadSchema.parse(payload);
      const { room, player } = roomService.joinRoom(parsed, user);
      socket.join(room.code);
      connections.set(socket.id, { roomCode: room.code, playerId: player.id, userId: user.id });
      callback({ playerId: player.id });
      emitRoom(room.code);
    } catch (error) {
      logger.error("Failed to join room", { error });
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("host:updatePacks", (payload: { packIds: string[] }) => {
    try {
      const ctx = ensureHost();
      if (!Array.isArray(payload.packIds)) {
        throw new Error("packIds must be an array");
      }
      roomService.updatePackIds(ctx.roomCode, payload.packIds);
      emitRoom(ctx.roomCode);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("host:updateSettings", (payload) => {
    try {
      const ctx = ensureHost();
      const parsed = HostUpdateSettingsSchema.parse(payload);
      const cleaned: Partial<GameSettings> = {};
      if (parsed.settings.roundDurationSeconds !== undefined) {
        cleaned.roundDurationSeconds = parsed.settings.roundDurationSeconds;
      }
      if (parsed.settings.votingDurationSeconds !== undefined) {
        cleaned.votingDurationSeconds = parsed.settings.votingDurationSeconds;
      }
      if (parsed.settings.rounds !== undefined) {
        cleaned.rounds = parsed.settings.rounds;
      }
      if (parsed.settings.maxPlayers !== undefined) {
        cleaned.maxPlayers = parsed.settings.maxPlayers;
      }
      if (parsed.settings.templateRerollsPerRound !== undefined) {
        cleaned.templateRerollsPerRound = parsed.settings.templateRerollsPerRound;
      }
      roomService.updateSettings(ctx.roomCode, cleaned);
      emitRoom(ctx.roomCode);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("player:useAbility", (payload) => {
    try {
      const ctx = getContext();
      const parsed = UseAbilityPayloadSchema.parse(payload);
      roomService.useAbility(ctx.roomCode, ctx.playerId, parsed);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("player:rerollTemplate", () => {
    try {
      const ctx = getContext();
      roomService.rerollTemplate(ctx.roomCode, ctx.playerId);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("chat:send", (payload) => {
    try {
      const ctx = getContext();
      const text = (payload?.text ?? "").toString().trim();
      if (!text) {
        throw new Error("Message cannot be empty");
      }
      const room = roomService.getRoomOrThrow(ctx.roomCode);
      const player = room.players.find((entry: Player) => entry.id === ctx.playerId);
      if (!player) {
        throw new Error("Player not found");
      }
      const message: ChatMessagePayload = {
        id: uuid(),
        playerId: player.id,
        playerName: player.name,
        text: text.slice(0, 500),
        timestamp: Date.now(),
      };
      if (player.avatar) {
        message.playerAvatar = player.avatar;
      }
      io.to(ctx.roomCode).emit("chat:message", message);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("host:startRound", () => {
    try {
      const ctx = ensureHost();
      const round = roomService.startRound(ctx.roomCode);
      io.to(ctx.roomCode).emit("round:started", round.id, round.endsAt ?? Date.now());
      emitRoom(ctx.roomCode);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("submission:create", (payload) => {
    try {
      const ctx = getContext();
      const parsed = SubmissionPayloadSchema.parse(payload);
      const submission = roomService.createSubmission(ctx.roomCode, ctx.playerId, parsed);
      io.to(ctx.roomCode).emit("submission:created", submission);
      emitRoom(ctx.roomCode);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("vote:cast", (payload) => {
    try {
      const ctx = getContext();
      const parsed = VotePayloadSchema.parse(payload);
      const { submission, total } = roomService.castVote(ctx.roomCode, ctx.playerId, parsed);
      io.to(ctx.roomCode).emit("vote:registered", { submissionId: submission.id, score: total });
      emitRoom(ctx.roomCode);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("host:nextSubmission", () => {
    try {
      const ctx = ensureHost();
      roomService.nextSubmission(ctx.roomCode);
      emitRoom(ctx.roomCode);
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("host:endGame", () => {
    try {
      const ctx = ensureHost();
      roomService.endGame(ctx.roomCode);
      emitRoom(ctx.roomCode);
      const snapshot = roomService.getRoom(ctx.roomCode);
      if (snapshot) {
        const leaderboard = [...snapshot.players].sort((a, b) => b.score - a.score).map((player) => ({
          playerId: player.id,
          score: player.score,
        }));
        io.to(ctx.roomCode).emit("game:ended", { leaderboard });
      }
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("host:disbandRoom", () => {
    try {
      const ctx = ensureHost();
      const roomCode = ctx.roomCode;
      
      // notify all players in the room
      io.to(roomCode).emit("room:disbanded");
      
      // remove all connections for this room
      for (const [socketId, conn] of connections.entries()) {
        if (conn.roomCode === roomCode) {
          const sock = io.sockets.sockets.get(socketId);
          if (sock) {
            sock.leave(roomCode);
          }
          connections.delete(socketId);
        }
      }
      
      // destroy the room
      roomService.destroyRoom(roomCode);
      logger.info("Room disbanded by host", { roomCode });
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("player:leaveRoom", () => {
    try {
      const ctx = getContext();
      const roomCode = ctx.roomCode;
      const playerId = ctx.playerId;
      clearPendingReconnection(ctx.userId);
      
      // remove player from room
      roomService.removePlayer(roomCode, playerId);
      
      // remove connection
      socket.leave(roomCode);
      connections.delete(socket.id);
      
      // notify room
      emitRoom(roomCode);
      
      // notify the leaving player
      socket.emit("room:left");
      
      logger.info("Player left room", { roomCode, playerId });
    } catch (error) {
      socket.emit("room:error", (error as Error).message);
    }
  });

  socket.on("disconnect", () => {
    const ctx = connections.get(socket.id);
    if (!ctx) {
      return;
    }

    connections.delete(socket.id);

    const stillConnected = Array.from(connections.values()).some(
      (entry) => entry.playerId === ctx.playerId,
    );

    if (stillConnected) {
      logger.info("Client disconnected but player still connected elsewhere", {
        socket: socket.id,
        playerId: ctx.playerId,
      });
      return;
    }

    roomService.disconnect(ctx.roomCode, ctx.playerId);

    const userId = ctx.userId;
    if (userId) {
      clearPendingReconnection(userId);
      const timeout = setTimeout(() => {
        pendingReconnections.delete(userId);
        roomService.finalizeDisconnect(ctx.roomCode, ctx.playerId);
        emitRoom(ctx.roomCode);
        logger.info("Player removed after reconnect timeout", {
          roomCode: ctx.roomCode,
          playerId: ctx.playerId,
        });
      }, RECONNECT_GRACE_MS);

      pendingReconnections.set(userId, {
        roomCode: ctx.roomCode,
        playerId: ctx.playerId,
        timeout,
      });
    } else {
      roomService.finalizeDisconnect(ctx.roomCode, ctx.playerId);
    }

    emitRoom(ctx.roomCode);
    logger.info("Client disconnected", { socket: socket.id });
  });
});

// In development, bind to localhost only for security
// In production, bind to all interfaces (0.0.0.0) if needed
const host = env.nodeEnv === "production" ? "0.0.0.0" : "127.0.0.1";

httpServer.listen(env.port, host, () => {
  logger.info(`Server listening on ${host}:${env.port}`);
  if (env.nodeEnv === "development") {
    logger.info("Server is only accessible on localhost (127.0.0.1) - not exposed to internet");
  }
});

