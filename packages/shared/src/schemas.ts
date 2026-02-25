import { z } from "zod";

export const CaptionSlotSchema = z.object({
  id: z.string(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1).optional(),
  rotation: z.number().default(0),
  maxChars: z.number().int().positive().default(80),
  align: z.enum(["left", "center", "right"]).default("center"),
  textColor: z.enum(["white", "black"]).default("white"),
});

export type CaptionSlot = z.infer<typeof CaptionSlotSchema>;

export const MemeTemplateSchema = z.object({
  id: z.string(),
  label: z.string(),
  imageUrl: z.string().url(),
  captionSlots: z.array(CaptionSlotSchema).min(1),
  tags: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export type MemeTemplate = z.infer<typeof MemeTemplateSchema>;

export const GameSettingsSchema = z.object({
  roundDurationSeconds: z.number().int().min(15).max(300).default(60),
  votingDurationSeconds: z.number().int().min(5).max(30).default(20),
  templateRerollsPerRound: z.number().int().min(0).max(10).default(3),
  rounds: z.number().int().min(1).max(12).default(3),
  maxPlayers: z.number().int().min(2).max(6).default(6),
});

export type GameSettings = z.infer<typeof GameSettingsSchema>;

const PlayerAbilityUsageSchema = z.object({
  memeBuddy: z.number().int().nonnegative().default(0),
  plotArmourUsed: z.boolean().default(false),
  plotArmourRound: z.number().int().nonnegative().nullable().default(null),
});

export const AbilityUsageSchema = z.record(z.string(), PlayerAbilityUsageSchema).default({});

export const PendingAbilityRewardSchema = z.object({
  ability: z.literal("memeBuddy"),
  submissionId: z.string(),
  voterId: z.string(),
});

export const AbilityHistoryEntrySchema = z.object({
  playerId: z.string(),
  ability: z.enum(["memeBuddy", "plotArmour"]),
  amount: z.number(),
});

export const PlayerSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(24),
  avatar: z.string().optional(),
  score: z.number().int().nonnegative().default(0),
  isHost: z.boolean().default(false),
  connected: z.boolean().default(true),
});

export type Player = z.infer<typeof PlayerSchema>;

export const VoteValueSchema = z.literal(-1).or(z.literal(0)).or(z.literal(1));
export type VoteValue = z.infer<typeof VoteValueSchema>;

export const CaptionSubmissionSchema = z.object({
  slotId: z.string(),
  text: z.string().min(1).max(200),
});

export type CaptionSubmission = z.infer<typeof CaptionSubmissionSchema>;

export const MemeSubmissionSchema = z.object({
  id: z.string(),
  playerId: z.string(),
  templateId: z.string(),
  captions: z.array(CaptionSubmissionSchema).min(1),
  renderedUrl: z.string().url().optional(),
  createdAt: z.number(),
  votes: z.record(z.string(), VoteValueSchema).default({}),
  voteScore: z.number().default(0),
  abilityBonus: z.number().default(0),
  totalScore: z.number().default(0),
});

export type MemeSubmission = z.infer<typeof MemeSubmissionSchema>;

export const RoundPhaseSchema = z.enum(["lobby", "prompting", "voting", "completed"]);
export type RoundPhase = z.infer<typeof RoundPhaseSchema>;

export const RoundStateSchema = z.object({
  id: z.string(),
  index: z.number().int().nonnegative(),
  phase: RoundPhaseSchema,
  endsAt: z.number().optional(),
  reviewIndex: z.number().int().nonnegative().optional(),
  reviewEndsAt: z.number().optional(),
  rerollCounts: z.record(z.string(), z.number().int().nonnegative()).default({}),
  templateAssignments: z.record(
    z.string(),
    z.object({
      templateId: z.string(),
    }),
  ),
  templates: z.record(z.string(), MemeTemplateSchema).optional(),
  submissions: z.array(MemeSubmissionSchema).default([]),
});

export type RoundState = z.infer<typeof RoundStateSchema>;

export const RoomStateSchema = z.object({
  code: z.string(),
  settings: GameSettingsSchema,
  hostId: z.string(),
  players: z.array(PlayerSchema),
  round: RoundStateSchema.optional(),
  packIds: z.array(z.string()).optional(),
  abilityUsage: AbilityUsageSchema,
  pendingAbilityRewards: z.array(PendingAbilityRewardSchema).default([]),
  abilityHistory: z.array(AbilityHistoryEntrySchema).default([]),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type RoomState = z.infer<typeof RoomStateSchema>;
export type AbilityHistoryEntry = z.infer<typeof AbilityHistoryEntrySchema>;

