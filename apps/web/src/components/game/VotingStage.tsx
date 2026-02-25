"use client";

import { useEffect, useMemo, useState } from "react";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";
import { RoundTimer } from "./RoundTimer";
import { RenderedMemeCanvas } from "./RenderedMemeCanvas";

const getMemeBuddyLimit = (rounds: number) => {
  if (rounds >= 10) return 4;
  if (rounds >= 7) return 3;
  if (rounds >= 4) return 2;
  return 1;
};

type AbilityStatusTone = "available" | "unavailable" | "activated";

type AbilityButtonProps = {
  icon: string;
  label: string;
  usageLabel: string;
  status: string;
  statusTone: AbilityStatusTone;
  activated: boolean;
  onClick: () => void;
  disabled: boolean;
  description?: string;
};

const AbilityButton = ({
  icon,
  label,
  usageLabel,
  status,
  statusTone,
  activated,
  onClick,
  disabled,
  description,
}: AbilityButtonProps) => {
  const baseClasses =
    "flex items-center justify-between rounded-xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50";
  const toneClasses =
    statusTone === "activated"
      ? "border-emerald-400/80 bg-emerald-500/10"
      : statusTone === "available"
        ? "border-slate-800 bg-slate-900/60 hover:border-emerald-400"
        : "border-slate-800 bg-slate-900/40";
  const statusColor =
    statusTone === "activated"
      ? "text-emerald-300"
      : statusTone === "available"
        ? "text-slate-300"
        : "text-slate-500";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || activated}
      className={`${baseClasses} ${toneClasses}`}
    >
      <div className="flex items-center gap-3">
        <span className="text-2xl" role="img" aria-hidden="true">
          {icon}
        </span>
        <div>
          <p className="text-base font-semibold text-white">
            {label} <span className="text-xs text-slate-400">{usageLabel}</span>
          </p>
          {description ? <p className="text-xs text-slate-500">{description}</p> : null}
        </div>
      </div>
      <div className={`text-xs font-semibold ${statusColor}`}>{status}</div>
    </button>
  );
};

export const VotingStage = () => {
  const socket = useSocket();
  const room = useGameStore((state) => state.room);
  const playerId = useGameStore((state) => state.playerId);
  const [reviewCountdown, setReviewCountdown] = useState<number | undefined>(undefined);
  const [voteStartTime, setVoteStartTime] = useState<number | null>(null);
  const [preVoteCountdown, setPreVoteCountdown] = useState<number>(5);

  if (!room || !room.round) {
    return null;
  }

  const round = room.round;

  // track when a new submission is shown and start 5-second pre-vote timer
  useEffect(() => {
    const startTime = Date.now();
    setVoteStartTime(startTime);
    setPreVoteCountdown(5);
  }, [round.reviewIndex]);

  // pre-vote countdown timer (5 seconds before voting can start)
  useEffect(() => {
    if (voteStartTime === null) {
      setPreVoteCountdown(5);
      return;
    }

    const update = () => {
      const elapsed = (Date.now() - voteStartTime) / 1000;
      const remaining = Math.max(0, 5 - elapsed);
      const newCountdown = Math.ceil(remaining);
      setPreVoteCountdown(newCountdown);
      
      // force re-render when countdown reaches 0 to update canVote
      if (remaining <= 0) {
        setPreVoteCountdown(0);
      }
    };

    update();
    const interval = setInterval(update, 100);
    return () => clearInterval(interval);
  }, [voteStartTime]);

  useEffect(() => {
    if (!round.reviewEndsAt) {
      setReviewCountdown(undefined);
      return;
    }

    const update = () => {
      setReviewCountdown(Math.max(0, Math.ceil((round.reviewEndsAt! - Date.now()) / 1000)));
    };

    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [round.reviewEndsAt, round.reviewIndex]);
  const currentIndex = round.reviewIndex ?? 0;
  const submissions = round.submissions;
  const currentSubmission = submissions[currentIndex];
  const isHost = room.hostId === playerId;

  const template = useMemo(() => {
    if (!currentSubmission?.templateId || !round.templates) {
      return undefined;
    }
    return round.templates[currentSubmission.templateId];
  }, [currentSubmission, round.templates]);

  const hasVoted = useMemo(() => {
    if (!playerId || !currentSubmission) {
      return false;
    }
    return currentSubmission.votes?.[playerId] !== undefined;
  }, [currentSubmission, playerId]);

  // recalculate canVote on every render to ensure it updates properly
  const canVote = voteStartTime !== null && (Date.now() - voteStartTime) / 1000 >= 5;

  const isOwnSubmission = useMemo(() => {
    return currentSubmission?.playerId === playerId;
  }, [currentSubmission?.playerId, playerId]);

  const memeBuddyLimit = useMemo(
    () => getMemeBuddyLimit(room.settings.rounds),
    [room.settings.rounds],
  );

  const memeBuddyUses = useMemo(() => {
    if (!playerId || !room.abilityUsage) return 0;
    return room.abilityUsage[playerId]?.memeBuddy ?? 0;
  }, [playerId, room.abilityUsage]);

  const plotArmourUsage = useMemo(() => {
    if (!playerId || !room.abilityUsage) return { used: false, round: null as number | null };
    const entry = room.abilityUsage[playerId];
    return {
      used: entry?.plotArmourUsed ?? false,
      round: entry?.plotArmourRound ?? null,
    };
  }, [playerId, room.abilityUsage]);
  const plotArmourUsed = plotArmourUsage.used;
  const plotArmourUsedRound = plotArmourUsage.round;
  const plotArmourActiveThisRound = plotArmourUsed && plotArmourUsedRound === round.index;

  const memeBuddyUsesLeft = Math.max(0, memeBuddyLimit - memeBuddyUses);

  const hasUsedMemeBuddyOnSubmission = useMemo(() => {
    if (!playerId || !currentSubmission?.id) return false;
    return room.pendingAbilityRewards?.some(
      (entry) =>
        entry.ability === "memeBuddy" &&
        entry.voterId === playerId &&
        entry.submissionId === currentSubmission.id,
    );
  }, [room.pendingAbilityRewards, playerId, currentSubmission?.id]);

  const canUseMemeBuddy =
    !isOwnSubmission &&
    !hasVoted &&
    memeBuddyUsesLeft > 0 &&
    !hasUsedMemeBuddyOnSubmission &&
    !!currentSubmission &&
    preVoteCountdown === 0;

  const canUsePlotArmour =
    isOwnSubmission &&
    !plotArmourUsed &&
    !!currentSubmission &&
    preVoteCountdown === 0 &&
    !hasVoted;

  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";
  const imageUrl = template?.imageUrl.startsWith("http")
    ? template.imageUrl
    : `${backendUrl}${template?.imageUrl}`;

  const handleVote = (value: -1 | 0 | 1) => {
    if (!currentSubmission || hasVoted || isOwnSubmission || !canVote) return;
    socket.emit("vote:cast", {
      submissionId: currentSubmission.id,
      value,
    });
  };

  const handleUseAbility = (ability: "memeBuddy" | "plotArmour") => {
    if (!currentSubmission) return;
    if (ability === "memeBuddy" && !canUseMemeBuddy) return;
    if (ability === "plotArmour" && !canUsePlotArmour) return;

    socket.emit("player:useAbility", {
      ability,
      submissionId: currentSubmission.id,
    });
  };

  return (
    <section className="h-full w-full overflow-hidden">
      <div className="h-full flex flex-col rounded-3xl border border-slate-800/60 bg-slate-950/50 p-6">
        <div className="flex-shrink-0 mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-slate-500">Voting</p>
            <h3 className="text-2xl font-bold text-white">
              {currentIndex + 1}/{submissions.length}
            </h3>
            {template && <p className="text-sm text-slate-400">{template.label}</p>}
          </div>
          {preVoteCountdown > 0 ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950/60 px-4 py-1 text-sm text-slate-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              Voting starts in <strong className="text-white">{preVoteCountdown}s</strong>
            </div>
          ) : reviewCountdown !== undefined ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950/60 px-4 py-1 text-sm text-slate-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Voting ends in <strong className="text-white">{reviewCountdown}s</strong>
            </div>
          ) : (
            <RoundTimer phase="voting" />
          )}
        </div>

        {currentSubmission && template ? (
          <div className="flex-1 min-h-0 flex flex-col gap-6 md:flex-row md:items-stretch">
            <div className="flex-1 min-w-0 flex flex-col rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <p className="flex-shrink-0 mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
                Rate this meme
              </p>
              <div className="flex-1 min-h-0 relative rounded-xl border border-slate-800/50">
                <div className="absolute inset-0">
                  <RenderedMemeCanvas
                    template={template}
                    submission={currentSubmission}
                    imageUrl={imageUrl}
                    className="h-full w-full"
                  />
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 w-full md:w-[320px] lg:w-[360px] xl:w-[420px] space-y-4">
              <div className="relative flex flex-col rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
                <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
                  Cast your vote
                </p>
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => handleVote(1)}
                    disabled={hasVoted || !currentSubmission || !canVote || isOwnSubmission}
                    className="rounded-xl bg-emerald-400 px-4 py-3 text-base font-semibold text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Upvote
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVote(0)}
                    disabled={hasVoted || !currentSubmission || !canVote || isOwnSubmission}
                    className="rounded-xl border border-slate-700 bg-slate-950/60 px-4 py-3 text-base font-semibold text-white transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Meh
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVote(-1)}
                    disabled={hasVoted || !currentSubmission || !canVote || isOwnSubmission}
                    className="rounded-xl bg-rose-500/80 px-4 py-3 text-base font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Downvote
                  </button>
                </div>
                {isOwnSubmission ? (
                  <p className="mt-3 text-xs text-slate-500">This is your submission.</p>
                ) : hasVoted ? (
                  <p className="mt-3 text-xs text-emerald-300">Vote locked in! Waiting for others...</p>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">You can vote once per meme.</p>
                )}
                {(isOwnSubmission || !canVote) && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800/60 bg-slate-950/80 text-center backdrop-blur">
                  {isOwnSubmission ? (
                    <>
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Heads up</p>
                      <p className="text-xl font-semibold text-white">This is your meme — voting disabled.</p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Voting opens in</p>
                      <p className="text-4xl font-bold text-white">{preVoteCountdown}s</p>
                    </>
                  )}
                </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
                <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Abilities</p>
                <div className="flex flex-col gap-3">
                  <AbilityButton
                    icon="😂"
                    label="Meme Buddy"
                    usageLabel={`${memeBuddyUsesLeft}/${memeBuddyLimit}`}
                    status={
                      hasUsedMemeBuddyOnSubmission
                        ? "Activated"
                        : canUseMemeBuddy
                        ? "Available"
                        : "Unavailable"
                    }
                    statusTone={
                      hasUsedMemeBuddyOnSubmission
                        ? "activated"
                        : canUseMemeBuddy
                        ? "available"
                        : "unavailable"
                    }
                    activated={hasUsedMemeBuddyOnSubmission}
                    onClick={() => handleUseAbility("memeBuddy")}
                    disabled={!canUseMemeBuddy}
                  />

                  <AbilityButton
                    icon="🛡️"
                    label="Plot Armour"
                    usageLabel={plotArmourUsed ? "0/1" : "1/1"}
                    status={
                      plotArmourActiveThisRound
                        ? "Activated"
                        : plotArmourUsed
                          ? "Unavailable"
                          : canUsePlotArmour
                            ? "Available"
                            : "Unavailable"
                    }
                    statusTone={
                      plotArmourActiveThisRound
                        ? "activated"
                        : plotArmourUsed
                          ? "unavailable"
                          : canUsePlotArmour
                            ? "available"
                            : "unavailable"
                    }
                    activated={plotArmourActiveThisRound}
                    onClick={() => handleUseAbility("plotArmour")}
                    disabled={!canUsePlotArmour}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-6 text-center text-slate-300">
            Waiting for submissions...
          </div>
        )}
      </div>
    </section>
  );
};

