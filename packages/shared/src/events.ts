import { z } from "zod";
import {
  CaptionSubmissionSchema,
  GameSettingsSchema,
  MemeSubmissionSchema,
  RoomStateSchema,
  VoteValueSchema,
} from "./schemas.js";

export const JoinRoomPayloadSchema = z.object({
  roomCode: z.string().toUpperCase(),
});

export type JoinRoomPayload = z.infer<typeof JoinRoomPayloadSchema>;

export const HostCreateRoomSchema = z.object({
  settings: GameSettingsSchema.partial().optional(),
  packIds: z.array(z.string()).min(1).optional(),
});

export type HostCreateRoomPayload = z.infer<typeof HostCreateRoomSchema>;

export const HostUpdateSettingsSchema = z.object({
  settings: GameSettingsSchema.partial(),
});

export type HostUpdateSettingsPayload = z.infer<typeof HostUpdateSettingsSchema>;

export const UseAbilityPayloadSchema = z.object({
  ability: z.enum(["memeBuddy", "plotArmour"]),
  submissionId: z.string(),
});

export type UseAbilityPayload = z.infer<typeof UseAbilityPayloadSchema>;

export const SubmissionPayloadSchema = MemeSubmissionSchema.pick({
  templateId: true,
}).extend({
  captions: CaptionSubmissionSchema.array().min(1),
  renderedUrl: z.string().url().optional(),
});

export type SubmissionPayload = z.infer<typeof SubmissionPayloadSchema>;

export const VotePayloadSchema = z.object({
  submissionId: z.string(),
  value: VoteValueSchema,
});

export type VotePayload = z.infer<typeof VotePayloadSchema>;

export type ChatMessagePayload = {
  id: string;
  playerId: string;
  playerName: string;
  playerAvatar?: string;
  text: string;
  timestamp: number;
};

export type ServerToClientEvents = {
  "room:created": (room: z.infer<typeof RoomStateSchema>) => void;
  "room:updated": (room: z.infer<typeof RoomStateSchema>) => void;
  "room:error": (message: string) => void;
  "room:disbanded": () => void;
  "room:left": () => void;
  "player:rejoined": (payload: { roomCode: string; playerId: string }) => void;
  "round:started": (roundId: string, endsAt: number) => void;
  "round:ended": (roundId: string) => void;
  "submission:created": (submission: z.infer<typeof MemeSubmissionSchema>) => void;
  "vote:registered": (payload: { submissionId: string; score: number }) => void;
  "game:ended": (summary: { leaderboard: Array<{ playerId: string; score: number }> }) => void;
  "chat:message": (message: ChatMessagePayload) => void;
};

export type ClientToServerEvents = {
  "host:createRoom": (payload: HostCreateRoomPayload, callback: (response: { roomCode: string; playerId: string }) => void) => void;
  "player:join": (payload: JoinRoomPayload, callback: (response: { playerId: string }) => void) => void;
  "host:updatePacks": (payload: { packIds: string[] }) => void;
  "host:updateSettings": (payload: HostUpdateSettingsPayload) => void;
  "player:useAbility": (payload: UseAbilityPayload) => void;
  "player:rerollTemplate": () => void;
  "host:startRound": () => void;
  "host:nextSubmission": () => void;
  "host:endGame": () => void;
  "host:disbandRoom": () => void;
  "player:leaveRoom": () => void;
  "submission:create": (payload: SubmissionPayload) => void;
  "vote:cast": (payload: VotePayload) => void;
  "chat:send": (payload: { text: string }) => void;
};

export const ROOM_CODE_LENGTH = 4;

