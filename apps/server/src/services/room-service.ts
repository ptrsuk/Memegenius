import {
  CaptionSubmission,
  GameSettings,
  HostCreateRoomPayload,
  JoinRoomPayload,
  MemeTemplate,
  MemeSubmission,
  Player,
  RoomState,
  RoundPhase,
  RoundState,
  SubmissionPayload,
  VotePayload,
} from "@memegenius/shared";
import { Server } from "socket.io";
import { v4 as uuid } from "uuid";
import { logger } from "../logger.js";
import { generateRoomCode, shuffle } from "../utils/random.js";
import { User } from "../auth/passport.js";
import { templateDb, packDb, captionBoxDb } from "../db/database.js";
import { getUploadsUrl } from "../utils/upload.js";

const DEFAULT_SETTINGS: GameSettings = {
  roundDurationSeconds: 75,
  votingDurationSeconds: 20,
  templateRerollsPerRound: 3,
  rounds: 5,
  maxPlayers: 6,
};

type SubmissionScore = {
  submission: MemeSubmission;
  total: number;
};

type ExtendedPlayer = Player & { userId?: string };

const now = () => Date.now();

export class RoomService {
  private readonly rooms = new Map<string, RoomState>();

  private readonly roundCountdowns = new Map<string, NodeJS.Timeout>();

  private readonly submissionCountdowns = new Map<string, NodeJS.Timeout>();

  private readonly roundIndices = new Map<string, number>();

  constructor(private readonly io: Server) {}

  private logAbilityGain(room: RoomState, playerId: string, ability: "memeBuddy" | "plotArmour", amount: number) {
    if (!room.abilityHistory) {
      room.abilityHistory = [];
    }
    room.abilityHistory.push({ playerId, ability, amount });
  }

  private getMemeBuddyLimit(totalRounds: number) {
    if (totalRounds >= 10) {
      return 4;
    }
    if (totalRounds >= 7) {
      return 3;
    }
    if (totalRounds >= 4) {
      return 2;
    }
    return 1;
  }

  public createRoom(payload: HostCreateRoomPayload, user: User) {
    const rawSettings = { ...DEFAULT_SETTINGS, ...(payload.settings ?? {}) };
    // validate and clamp settings to ensure they're within bounds
    const settings: GameSettings = {
      rounds: Math.max(1, Math.min(12, Math.round(rawSettings.rounds ?? DEFAULT_SETTINGS.rounds))),
      maxPlayers: Math.max(2, Math.min(6, Math.round(rawSettings.maxPlayers ?? DEFAULT_SETTINGS.maxPlayers))),
      roundDurationSeconds: Math.max(15, Math.min(300, Math.round(rawSettings.roundDurationSeconds ?? DEFAULT_SETTINGS.roundDurationSeconds))),
      votingDurationSeconds: Math.max(5, Math.min(30, Math.round(rawSettings.votingDurationSeconds ?? DEFAULT_SETTINGS.votingDurationSeconds))),
      templateRerollsPerRound: Math.max(
        0,
        Math.min(10, Math.round(rawSettings.templateRerollsPerRound ?? DEFAULT_SETTINGS.templateRerollsPerRound)),
      ),
    };
    const host: Player = {
      id: uuid(),
      name: user.nickname || user.username || "Player",
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.discordId}/${user.avatar}.png` : undefined,
      score: 0,
      isHost: true,
      connected: true,
    };

    // Store userId for duplicate checking
    (host as any).userId = user.id;

    let code = "";
    do {
      code = generateRoomCode();
    } while (this.rooms.has(code));

    const room: RoomState = {
      code,
      settings,
      hostId: host.id,
      players: [host],
      round: undefined,
      packIds: payload.packIds,
      abilityUsage: {},
      pendingAbilityRewards: [],
      abilityHistory: [],
      createdAt: now(),
      updatedAt: now(),
    };

    this.rooms.set(code, room);
    this.roundIndices.set(code, 0);

    logger.info("Room created", { code, packIds: payload.packIds });
    return { room, host };
  }

  public joinRoom(payload: JoinRoomPayload, user: User) {
    const room = this.getRoom(payload.roomCode);
    if (!room) {
      throw new Error("Room not found");
    }

    if (room.players.length >= room.settings.maxPlayers) {
      throw new Error("Room is full");
    }

    // check if user is already in the room and connected (check by userId if available)
    const existingPlayer = room.players.find(
      (player: ExtendedPlayer) => player.userId === user.id && player.connected
    );
    if (existingPlayer) {
      throw new Error("You are already in this room");
    }
    
    // if user exists but is disconnected, reconnect them instead of creating a new player
    const disconnectedPlayer = room.players.find(
      (player: ExtendedPlayer) => player.userId === user.id && !player.connected
    );
    if (disconnectedPlayer) {
      disconnectedPlayer.connected = true;
      disconnectedPlayer.name = user.nickname || user.username || "Player";
      disconnectedPlayer.avatar = user.avatar ? `https://cdn.discordapp.com/avatars/${user.discordId}/${user.avatar}.png` : undefined;
      room.updatedAt = now();
      logger.info("Player reconnected to room", { room: room.code, player: disconnectedPlayer.id, userId: user.id });
      return { room, player: disconnectedPlayer };
    }

    const newPlayer: Player = {
      id: uuid(),
      name: user.nickname || user.username || "Player",
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.discordId}/${user.avatar}.png` : undefined,
      score: 0,
      isHost: false,
      connected: true,
    };

    // store userId for duplicate checking
    (newPlayer as any).userId = user.id;

    room.players.push(newPlayer);
    room.updatedAt = now();
    logger.info("Player joined room", { room: room.code, player: newPlayer.id, userId: user.id });
    return { room, player: newPlayer };
  }

  public updatePackIds(roomCode: string, packIds: string[]) {
    const room = this.getRoomOrThrow(roomCode);
    room.packIds = packIds;
    room.updatedAt = now();
    logger.info("Room pack IDs updated", { roomCode, packIds });
    return room;
  }

  public updateSettings(roomCode: string, settings: Partial<GameSettings>) {
    const room = this.getRoomOrThrow(roomCode);
    if (!settings || Object.keys(settings).length === 0) {
      return room.settings;
    }

    const clampInt = (value: unknown, min: number, max: number) => {
      if (typeof value !== "number" || Number.isNaN(value)) {
        return undefined;
      }
      const rounded = Math.round(value);
      return Math.min(max, Math.max(min, rounded));
    };

    const nextSettings: GameSettings = { ...room.settings };

    const rounds = clampInt(settings.rounds, 1, 12);
    if (rounds !== undefined) {
      nextSettings.rounds = rounds;
    }

    const maxPlayers = clampInt(settings.maxPlayers, 2, 6);
    if (maxPlayers !== undefined) {
      nextSettings.maxPlayers = maxPlayers;
    }

    const roundDurationSeconds = clampInt(settings.roundDurationSeconds, 15, 300);
    if (roundDurationSeconds !== undefined) {
      nextSettings.roundDurationSeconds = roundDurationSeconds;
    }

    const votingDurationSeconds = clampInt(settings.votingDurationSeconds, 5, 30);
    if (votingDurationSeconds !== undefined) {
      nextSettings.votingDurationSeconds = votingDurationSeconds;
    }

    const templateRerollsPerRound = clampInt(settings.templateRerollsPerRound, 0, 10);
    if (templateRerollsPerRound !== undefined) {
      nextSettings.templateRerollsPerRound = templateRerollsPerRound;
    }

    room.settings = nextSettings;
    room.updatedAt = now();
    logger.info("Room settings updated", { roomCode, settings: room.settings });
    return room.settings;
  }

  public reconnect(roomCode: string, playerId: string) {
    const room = this.getRoomOrThrow(roomCode);
    const player = room.players.find((entry: Player) => entry.id === playerId);
    if (!player) {
      throw new Error("Player not found");
    }

    player.connected = true;
    room.updatedAt = now();
    return { room, player };
  }

  public disconnect(roomCode: string, playerId: string) {
    const room = this.getRoom(roomCode);
    if (!room) {
      return;
    }

    const player = room.players.find((entry: Player) => entry.id === playerId);
    if (!player) {
      return;
    }

    player.connected = false;
    room.updatedAt = now();
  }

  public finalizeDisconnect(roomCode: string, playerId: string) {
    this.removePlayer(roomCode, playerId);
  }

  public removePlayer(roomCode: string, playerId: string) {
    const room = this.getRoom(roomCode);
    if (!room) {
      return;
    }

    const index = room.players.findIndex((entry: Player) => entry.id === playerId);
    if (index === -1) {
      return;
    }

    const [removed] = room.players.splice(index, 1);
    if (!removed) {
      return;
    }
    room.updatedAt = now();

    if (removed.isHost && room.players.length > 0) {
      const nextHost = room.players[0];
      if (nextHost) {
        nextHost.isHost = true;
        room.hostId = nextHost.id;
      }
    }

    if (room.players.length === 0) {
      this.destroyRoom(roomCode);
    }
  }

  public startRound(roomCode: string) {
    const room = this.getRoomOrThrow(roomCode);
    if (room.round && room.round.phase !== "completed") {
      throw new Error("A round is already running");
    }

    const currentIndex = this.roundIndices.get(roomCode) ?? 0;
    if (currentIndex >= room.settings.rounds) {
      throw new Error("All rounds completed");
    }

    const activePlayers = room.players.filter((player: Player) => player.connected);
    if (activePlayers.length < 2) {
      throw new Error("Need at least two active players to start");
    }

    const { assignments, templates } = this.buildAssignments(room);
    const round: RoundState = {
      id: uuid(),
      index: currentIndex,
      phase: "prompting",
      endsAt: now() + room.settings.roundDurationSeconds * 1000,
      templateAssignments: assignments,
      templates,
      submissions: [],
      rerollCounts: {},
    };
    room.pendingAbilityRewards = [];
    room.abilityHistory = [];
    room.round = round;
    room.updatedAt = now();
    this.roundIndices.set(roomCode, currentIndex + 1);
    this.schedulePhase(roomCode, round.phase, room.settings.roundDurationSeconds * 1000);
    return round;
  }

  public createSubmission(roomCode: string, playerId: string, payload: SubmissionPayload) {
    const room = this.getRoomOrThrow(roomCode);
    const round = this.requireActiveRound(room);
    if (round.phase !== "prompting") {
      throw new Error("Submissions closed");
    }

    const assignment = round.templateAssignments[playerId];
    if (!assignment) {
      throw new Error("Template not assigned to player");
    }

    if (payload.captions.length === 0) {
      throw new Error("At least one caption is required");
    }

    const template = round.templates?.[assignment.templateId];
    const maxCaptions = template?.captionSlots.length ?? 0;
    if (maxCaptions === 0) {
      throw new Error("Template has no caption slots configured");
    }

    if (payload.captions.length > maxCaptions) {
      throw new Error("Too many captions for template");
    }

    const normalizedCaptions = payload.captions.map((caption: SubmissionPayload["captions"][number]) => ({
      slotId: caption.slotId,
      text: caption.text && caption.text.trim().length > 0 ? caption.text : " ",
    }));

    const submission: MemeSubmission = {
      id: uuid(),
      playerId,
      templateId: assignment.templateId,
      captions: normalizedCaptions as CaptionSubmission[],
      createdAt: now(),
      renderedUrl: payload.renderedUrl,
      votes: {},
      voteScore: 0,
      abilityBonus: 0,
      totalScore: 0,
    };

    const existingIndex = round.submissions.findIndex((entry: MemeSubmission) => entry.playerId === playerId);
    if (existingIndex >= 0) {
      round.submissions[existingIndex] = submission;
    } else {
      round.submissions.push(submission);
    }
    room.updatedAt = now();

    const activePlayers = room.players.filter((player: Player) => player.connected);
    const everyoneSubmitted = round.submissions.length >= activePlayers.length;
    if (everyoneSubmitted) {
      this.advancePhase(roomCode, "prompting");
    }

    return submission;
  }

  public rerollTemplate(roomCode: string, playerId: string) {
    const room = this.getRoomOrThrow(roomCode);
    const round = this.requireActiveRound(room);
    if (round.phase !== "prompting") {
      throw new Error("You can only change memes during caption time");
    }

    const limit = room.settings.templateRerollsPerRound ?? 0;
    if (limit <= 0) {
      throw new Error("No template changes available");
    }

    const assignment = round.templateAssignments[playerId];
    if (!assignment) {
      throw new Error("Template not assigned");
    }

    const templates = round.templates;
    if (!templates || Object.keys(templates).length === 0) {
      throw new Error("No templates available");
    }

    if (!round.rerollCounts) {
      round.rerollCounts = {};
    }
    const used = round.rerollCounts[playerId] ?? 0;
    if (used >= limit) {
      throw new Error("No template changes remaining");
    }

    const allTemplates = Object.values(templates);
    const alternateTemplates = allTemplates.filter((template) => template.id !== assignment.templateId);
    const pool = alternateTemplates.length > 0 ? alternateTemplates : allTemplates;
    const nextTemplate = pool[Math.floor(Math.random() * pool.length)];
    if (!nextTemplate) {
      throw new Error("No alternate template available");
    }

    assignment.templateId = nextTemplate.id;
    round.rerollCounts[playerId] = used + 1;

    // Remove any existing submission for this player so they must resubmit with the new template
    round.submissions = round.submissions.filter((submission) => submission.playerId !== playerId);

    room.updatedAt = now();
    this.broadcastRoom(roomCode);
  }

  public castVote(roomCode: string, voterId: string, payload: VotePayload): SubmissionScore {
    const room = this.getRoomOrThrow(roomCode);
    const round = this.requireActiveRound(room);
    if (round.phase !== "voting") {
      throw new Error("Voting inactive");
    }

    const submission = round.submissions.find((entry: MemeSubmission) => entry.id === payload.submissionId);
    if (!submission) {
      throw new Error("Submission not found");
    }

    if (submission.playerId === voterId) {
      throw new Error("Cannot vote on your own submission");
    }

    if (submission.votes[voterId] !== undefined) {
      throw new Error("You have already voted on this submission");
    }

    submission.votes[voterId] = payload.value;

    const eligibleVoters = room.players.filter(
      (player) => player.connected && player.id !== submission.playerId
    );
    const voterCountForScore = Math.max(1, eligibleVoters.length);
    const voteWeight = 100 / voterCountForScore;
    const voteDelta = payload.value * voteWeight;

    const author = room.players.find((player: Player) => player.id === submission.playerId);
    if (author) {
      author.score += voteDelta;
    }

    submission.voteScore = (submission.voteScore ?? 0) + voteDelta;
    let abilityBonus = submission.abilityBonus ?? 0;

    const authorAbility = room.abilityUsage?.[submission.playerId];
    if (authorAbility?.plotArmourUsed && authorAbility.plotArmourRound === round.index) {
      const voteOnlyScore = submission.voteScore ?? 0;
      if (voteOnlyScore < 0) {
        const adjustment = -voteOnlyScore;
        abilityBonus += adjustment;
        if (author) {
          author.score += adjustment;
        }
        this.logAbilityGain(room, submission.playerId, "plotArmour", adjustment);
      }
    }

    submission.abilityBonus = abilityBonus;
    submission.totalScore = (submission.voteScore ?? 0) + abilityBonus;

    const everyoneVoted = eligibleVoters.every((player: Player) => submission.votes[player.id] !== undefined);
    if (everyoneVoted) {
      const autoAdvanceDelay = 3000;
      const deadline = now() + autoAdvanceDelay;
      round.reviewEndsAt = deadline;
      round.endsAt = deadline;
      room.updatedAt = now();
      this.scheduleSubmissionAdvance(roomCode, autoAdvanceDelay);
    }

    room.updatedAt = now();

    const voteValues = Object.values(submission.votes) as Array<-1 | 0 | 1>;
    const total = voteValues.reduce<number>((acc, value) => acc + value, 0) * voteWeight;
    return { submission, total };
  }

  public useAbility(
    roomCode: string,
    voterId: string,
    payload: { ability: "memeBuddy" | "plotArmour"; submissionId: string },
  ) {
    const room = this.getRoomOrThrow(roomCode);
    const round = this.requireActiveRound(room);
    if (round.phase !== "voting") {
      throw new Error("Abilities can only be used during voting");
    }

    const submission = round.submissions.find((entry: MemeSubmission) => entry.id === payload.submissionId);
    if (!submission) {
      throw new Error("Submission not found");
    }

    if (!room.abilityUsage) {
      room.abilityUsage = {};
    }

    const currentUsage =
      room.abilityUsage[voterId] ?? { memeBuddy: 0, plotArmourUsed: false, plotArmourRound: null };
    const usage = {
      memeBuddy: currentUsage.memeBuddy ?? 0,
      plotArmourUsed: currentUsage.plotArmourUsed ?? false,
      plotArmourRound: currentUsage.plotArmourRound ?? null,
    };

    if (payload.ability === "memeBuddy") {
      if (submission.playerId === voterId) {
        throw new Error("Cannot use Meme Buddy on your own meme");
      }
      const limit = this.getMemeBuddyLimit(room.settings.rounds);
      if (usage.memeBuddy >= limit) {
        throw new Error("No Meme Buddy uses left");
      }
      const alreadyUsedOnSubmission = room.pendingAbilityRewards?.some(
        (entry) =>
          entry.ability === payload.ability &&
          entry.voterId === voterId &&
          entry.submissionId === payload.submissionId,
      );
      if (alreadyUsedOnSubmission) {
        throw new Error("Ability already used on this meme");
      }
      if (submission.votes && submission.votes[voterId] !== undefined) {
        throw new Error("Ability cannot be used after voting");
      }

      usage.memeBuddy += 1;
      room.abilityUsage[voterId] = usage;

      const author = room.players.find((player: Player) => player.id === submission.playerId);
      if (author) {
        author.score += 20;
        this.logAbilityGain(room, author.id, payload.ability, 20);
      }
      submission.abilityBonus = (submission.abilityBonus ?? 0) + 20;
      submission.totalScore = (submission.voteScore ?? 0) + submission.abilityBonus;

      room.pendingAbilityRewards = room.pendingAbilityRewards ?? [];
      room.pendingAbilityRewards.push({
        ability: payload.ability,
        submissionId: payload.submissionId,
        voterId,
      });
    } else if (payload.ability === "plotArmour") {
      if (submission.playerId !== voterId) {
        throw new Error("Plot Armour can only be used on your own meme");
      }
      if (usage.plotArmourUsed) {
        throw new Error("Plot Armour already used");
      }
      usage.plotArmourUsed = true;
      usage.plotArmourRound = round.index;
      room.abilityUsage[voterId] = usage;
    }

    room.updatedAt = now();
    this.broadcastRoom(roomCode);
  }

  public nextSubmission(roomCode: string) {
    const room = this.getRoomOrThrow(roomCode);
    const round = this.requireActiveRound(room);
    if (round.phase !== "voting") {
      throw new Error("Round is not in voting phase");
    }

    this.clearSubmissionTimer(roomCode);
    round.reviewEndsAt = undefined;
    round.endsAt = undefined;

    const currentIndex = round.reviewIndex ?? 0;
    if (currentIndex + 1 >= round.submissions.length) {
      return currentIndex;
    }

    round.reviewIndex = currentIndex + 1;
    this.startSubmissionWindow(room, roomCode);
    room.updatedAt = now();
    return round.reviewIndex;
  }

  public endGame(roomCode: string) {
    const room = this.getRoom(roomCode);
    if (!room) {
      return;
    }

    // settle any pending ability rewards before ending
    if (room.round && room.round.phase === "voting") {
      this.settleAbilityRewards(room);
    }

    if (room.round) {
      room.round.phase = "completed";
      room.round.endsAt = now();
    }

    this.clearTimer(roomCode);
    room.updatedAt = now();
    logger.info("Game ended", { room: roomCode });
  }

  public destroyRoom(roomCode: string) {
    this.clearTimer(roomCode);
     this.clearSubmissionTimer(roomCode);
    this.rooms.delete(roomCode);
    this.roundIndices.delete(roomCode);
    logger.info("Room destroyed", { room: roomCode });
  }

  public getRoom(roomCode: string) {
    return this.rooms.get(roomCode);
  }

  public getRoomOrThrow(roomCode: string) {
    const room = this.getRoom(roomCode);
    if (!room) {
      throw new Error("Room not found");
    }
    return room;
  }

  private requireActiveRound(room: RoomState): RoundState {
    if (!room.round) {
      throw new Error("No round active");
    }
    return room.round;
  }

  private buildAssignments(room: RoomState): {
    assignments: Record<string, { templateId: string }>;
    templates: Record<string, MemeTemplate>;
  } {
    // load templates from selected packs
    let allTemplates: Array<MemeTemplate> = [];

    if (room.packIds && room.packIds.length > 0) {
      // load templates from selected packs
      for (const packId of room.packIds) {
        const templates = templateDb.getByPack(packId);
        for (const template of templates) {
          const boxes = captionBoxDb.getByTemplate(template.id);
          if (boxes.length > 0) {
            // extract filename from image_path (handle both relative paths and filenames)
            const filename = template.image_path.split(/[/\\]/).pop() || template.image_path;
            const imageUrl = getUploadsUrl(filename);
            
            // normalize caption box coordinates from either absolute pixels or ratios to 0-1 range.
            // stored values might already be normalized (0-1) or be pixel values depending on when they were created.
            const normalizedSlots = boxes
              .sort((a, b) => a.order_index - b.order_index)
              .map((box) => {
                const normalize = (value: number, dimension: number) => {
                  if (value > 1) {
                    return value / dimension;
                  }
                  return value;
                };

                const widthRatio = Math.max(
                  0,
                  Math.min(1, normalize(box.width, template.image_width))
                );
                const heightRatio = Math.max(
                  0,
                  Math.min(1, normalize(box.height, template.image_height))
                );
                const topLeftX = Math.max(
                  0,
                  Math.min(1, normalize(box.x, template.image_width))
                );
                const topLeftY = Math.max(
                  0,
                  Math.min(1, normalize(box.y, template.image_height))
                );

                const centerX = Math.max(
                  0,
                  Math.min(1, topLeftX + widthRatio / 2)
                );
                const centerY = Math.max(
                  0,
                  Math.min(1, topLeftY + heightRatio / 2)
                );

                const textColor: "black" | "white" =
                  box.text_color === "black" ? "black" : "white";

                return {
                  id: box.id,
                  x: centerX,
                  y: centerY,
                  width: widthRatio,
                  height: heightRatio,
                  rotation: 0,
                  maxChars: Math.max(10, Math.min(150, box.max_chars || 80)), // Clamp to 10-150 chars per box
                  align: "center" as const,
                  textColor,
                };
              });

            allTemplates.push({
              id: template.id,
              label: template.name || `Template ${template.id}`,
              imageUrl,
              captionSlots: normalizedSlots,
              tags: [],
              isActive: true,
            });
          }
        }
      }
    }

    if (allTemplates.length === 0) {
      throw new Error("No meme templates available in selected packs");
    }

    const shuffledTemplates = shuffle(allTemplates);
    const assignments: Record<string, { templateId: string }> = {};
    const players = shuffle(room.players.filter((player: Player) => player.connected)) as Player[];
    const templatesMap: Record<string, MemeTemplate> = {};

    // create templates map
    allTemplates.forEach((template) => {
      templatesMap[template.id] = template;
    });

    players.forEach((player, index) => {
      const template = shuffledTemplates[index % shuffledTemplates.length]!;
      assignments[player.id] = {
        templateId: template.id,
      };
    });

    return { assignments, templates: templatesMap };
  }

  private schedulePhase(roomCode: string, phase: RoundPhase, ms: number) {
    this.clearTimer(roomCode);
    const timeout = setTimeout(() => {
      this.advancePhase(roomCode, phase);
    }, ms);
    this.roundCountdowns.set(roomCode, timeout);
  }

  private scheduleSubmissionAdvance(roomCode: string, ms: number) {
    this.clearSubmissionTimer(roomCode);
    const timeout = setTimeout(() => {
      this.autoAdvanceSubmission(roomCode);
    }, ms);
    this.submissionCountdowns.set(roomCode, timeout);
  }

  private startSubmissionWindow(room: RoomState, roomCode: string) {
    if (!room.round) {
      return;
    }
    const round = room.round;
    const submissions = round.submissions;
    if (!submissions.length) {
      this.clearSubmissionTimer(roomCode);
      round.reviewEndsAt = undefined;
      round.endsAt = undefined;
      return;
    }
    const currentIndex = round.reviewIndex ?? 0;
    if (currentIndex < 0 || currentIndex >= submissions.length) {
      this.clearSubmissionTimer(roomCode);
      round.reviewEndsAt = undefined;
      round.endsAt = undefined;
      return;
    }

    const duration = room.settings.votingDurationSeconds * 1000;
    const deadline = now() + duration;
    round.reviewEndsAt = deadline;
    round.endsAt = deadline;
    this.scheduleSubmissionAdvance(roomCode, duration);
  }

  private clearSubmissionTimer(roomCode: string) {
    const timer = this.submissionCountdowns.get(roomCode);
    if (timer) {
      clearTimeout(timer);
      this.submissionCountdowns.delete(roomCode);
    }
  }

  private autoAdvanceSubmission(roomCode: string) {
    const room = this.getRoom(roomCode);
    if (!room || !room.round || room.round.phase !== "voting") {
      this.clearSubmissionTimer(roomCode);
      return;
    }

    this.clearSubmissionTimer(roomCode);
    if (!room.round) {
      return;
    }
    room.round.reviewEndsAt = undefined;
    room.round.endsAt = undefined;

    const currentIndex = room.round.reviewIndex ?? 0;
    if (currentIndex + 1 >= room.round.submissions.length) {
      this.advancePhase(roomCode, "voting");
      return;
    }

    room.round.reviewIndex = currentIndex + 1;
    this.startSubmissionWindow(room, roomCode);
    room.updatedAt = now();
    this.broadcastRoom(roomCode);
  }

  private advancePhase(roomCode: string, phase: RoundPhase) {
    const room = this.getRoom(roomCode);
    if (!room || !room.round) {
      return;
    }

    if (room.round.phase !== phase) {
      return;
    }

    this.clearSubmissionTimer(roomCode);
    room.round.reviewEndsAt = undefined;
    room.round.endsAt = undefined;

    if (phase === "prompting") {
      room.round.phase = "voting";
      room.round.reviewIndex = 0;
      if (!room.round.submissions.length) {
        this.advancePhase(roomCode, "voting");
        return;
      }
      this.startSubmissionWindow(room, roomCode);
      room.updatedAt = now();
      this.io.to(roomCode).emit("round:ended", room.round.id);
      this.io.to(roomCode).emit("round:started", room.round.id, room.round.endsAt ?? now());
      this.broadcastRoom(roomCode);
      return;
    }

    if (phase === "voting") {
      this.settleAbilityRewards(room);
      room.round.phase = "completed";
      room.round.endsAt = now();
      room.round.reviewEndsAt = undefined;
      room.updatedAt = now();
      this.clearTimer(roomCode);
      this.io.to(roomCode).emit("round:ended", room.round.id);
      this.broadcastRoom(roomCode);
    }
  }

  private settleAbilityRewards(room: RoomState) {
    if (!room.pendingAbilityRewards || room.pendingAbilityRewards.length === 0 || !room.round) {
      room.pendingAbilityRewards = [];
      return;
    }

    for (const reward of room.pendingAbilityRewards) {
      const submission = room.round.submissions.find((entry: MemeSubmission) => entry.id === reward.submissionId);
      if (!submission) {
        continue;
      }
      const votesOnlyScore =
        submission.voteScore ??
        ((submission.totalScore ?? 0) - (submission.abilityBonus ?? 0));
      if (votesOnlyScore === 0) {
        continue;
      }
      const voter = room.players.find((player: Player) => player.id === reward.voterId);
      if (!voter) {
        continue;
      }
      const rewardAmount = votesOnlyScore / 2;
      voter.score += rewardAmount;
      this.logAbilityGain(room, voter.id, reward.ability, rewardAmount);
    }

    room.pendingAbilityRewards = [];
  }

  private clearTimer(roomCode: string) {
    const timer = this.roundCountdowns.get(roomCode);
    if (timer) {
      clearTimeout(timer);
      this.roundCountdowns.delete(roomCode);
    }
  }

  private broadcastRoom(roomCode: string) {
    const room = this.rooms.get(roomCode);
    if (room) {
      this.io.to(roomCode).emit("room:updated", room);
    }
  }
}

