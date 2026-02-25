"use client";

import { useMemo, useRef } from "react";
import type { MemeSubmission, MemeTemplate } from "@memegenius/shared";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";
import { Leaderboard } from "./Leaderboard";
import { RenderedMemeCanvas } from "./RenderedMemeCanvas";

const abilityEmoji: Record<string, string> = {
  memeBuddy: "😂",
  plotArmour: "🛡️",
};

type MemeSummaryCardProps = {
  template: MemeTemplate;
  submission: MemeSubmission;
  imageUrl: string;
  templateLabel: string;
};

const MemeSummaryCard = ({ template, submission, imageUrl, templateLabel }: MemeSummaryCardProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const link = document.createElement("a");
    link.href = canvasRef.current.toDataURL("image/png");
    const sanitizedLabel = templateLabel.replace(/[^a-z0-9-_]/gi, "_");
    link.download = `${sanitizedLabel || "meme"}-${submission.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex-1 min-h-0 overflow-hidden rounded-xl border border-slate-800/60">
      <div className="relative w-full">
        <RenderedMemeCanvas
          canvasRef={canvasRef}
          template={template}
          submission={submission}
          imageUrl={imageUrl}
          className="max-h-[800px] w-full h-auto"
        />
        <button
          type="button"
          onClick={handleDownload}
          className="absolute bottom-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-950/80 text-slate-100 transition hover:border-sky-400 hover:text-white"
          aria-label="Download meme"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M8 12l4 4 4-4m-4-10v14" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export const RoundSummary = () => {
  const socket = useSocket();
  const room = useGameStore((state) => state.room);
  const playerId = useGameStore((state) => state.playerId);

  if (!room || !room.round) {
    return null;
  }

  const round = room.round;
  const isFinalRound = round.index + 1 >= room.settings.rounds;
  const isHost = room.hostId === playerId;
  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

const abilityTotals = useMemo(() => {
  const history = room.abilityHistory ?? [];
  return history.reduce<Record<string, { total: number; abilities: Record<string, number> }>>((acc, entry) => {
    if (!acc[entry.playerId]) {
      acc[entry.playerId] = { total: 0, abilities: {} };
    }
    acc[entry.playerId].total += entry.amount;
    acc[entry.playerId].abilities[entry.ability] =
      (acc[entry.playerId].abilities[entry.ability] ?? 0) + entry.amount;
    return acc;
  }, {});
}, [room.abilityHistory]);

  const submissionDetails = useMemo(() => {
    return round.submissions
      .map((submission) => {
        const template = round.templates?.[submission.templateId];
        const player = room.players.find((entry) => entry.id === submission.playerId);
        const abilityInfo = abilityTotals[submission.playerId] ?? { total: 0, abilities: {} };
        const totalScore = submission.totalScore ?? 0;
        const submissionAbilityBonus = submission.abilityBonus ?? 0;
        const votesOnlyScore = totalScore - submissionAbilityBonus;
        const imageUrl =
          template && (template.imageUrl.startsWith("http") ? template.imageUrl : `${backendUrl}${template.imageUrl}`);

        return {
          submission,
          template,
          playerId: submission.playerId,
          playerName: player?.name ?? "Unknown player",
          playerAvatar: player?.avatar,
          templateLabel: template?.label ?? "Unknown template",
          score: totalScore,
          votesOnlyScore,
          abilities: { ...abilityInfo.abilities },
          imageUrl,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [round.submissions, round.templates, room.players, abilityTotals, backendUrl]);

  const handleNext = () => {
    if (!isHost) return;
    socket.emit("host:startRound");
  };

  const handleEndGame = () => {
    if (!isHost) return;
    socket.emit("host:endGame");
  };

  return (
    <section className="w-full">
      <div className="rounded-3xl border border-slate-800/60 bg-slate-950/60 p-6">
        <header className="flex flex-col gap-2 pb-4">
          <p className="text-xs uppercase tracking-[0.4em] text-slate-500">Round {round.index + 1} summary</p>
          <h3 className="text-2xl font-bold text-white">{isFinalRound ? "Final scores" : "Get ready for the next meme"}</h3>
          <p className="text-sm text-slate-400">
            {isFinalRound
              ? "All rounds complete. The host can end the game to lock the leaderboard."
              : "Host can start the next round whenever they wish."}
          </p>
        </header>

        <div className="mt-6 flex flex-col gap-6 xl:flex-row">
          <div className="flex-1 space-y-4 pr-2">
            {submissionDetails.length === 0 ? (
              <p className="text-sm text-slate-400">No memes were submitted this round.</p>
            ) : (
              submissionDetails.map(({ submission, template, playerName, playerAvatar, templateLabel, score, votesOnlyScore, abilities, imageUrl, playerId: submissionPlayerId }) => {
                const fallbackInitial = playerName.trim().charAt(0).toUpperCase();
                const normalizeValue = (value: number) => (Math.abs(value) < 0.0001 ? 0 : value);
                const formatValue = (value: number) => {
                  const normalized = Math.abs(value) < 0.0001 ? 0 : value;
                  if (Number.isInteger(normalized)) return normalized.toString();
                  return normalized.toFixed(1);
                };
                const formatWithSign = (value: number) => {
                  const normalized = normalizeValue(value);
                  if (normalized > 0) {
                    return `+${formatValue(normalized)}`;
                  }
                  if (normalized < 0) {
                    return formatValue(normalized);
                  }
                  return "0";
                };
                const badgeClass = (value: number) => {
                  const normalized = normalizeValue(value);
                  if (normalized > 0) return "bg-emerald-700 text-white";
                  if (normalized < 0) return "bg-red-700 text-white";
                  return "bg-slate-700 text-slate-200";
                };
                const voteDisplay = formatWithSign(votesOnlyScore);
                const abilityChips = Object.entries(abilities ?? {}).filter(([, amount]) => Math.abs(amount) > 0.0001);
                return (
                  <div
                    key={submission.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/30 p-4"
                  >
                    <div className="flex-shrink-0 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {playerAvatar ? (
                          <img
                            src={playerAvatar}
                            alt={`${playerName} avatar`}
                            className="h-12 w-12 rounded-full border border-slate-800 object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-lg font-semibold text-slate-200">
                            {fallbackInitial || "?"}
                          </div>
                        )}
                        <div>
                          <p className="text-base font-semibold text-white">{playerName}</p>
                          <p className="text-xs text-slate-500">Template: {templateLabel}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${badgeClass(votesOnlyScore)}`}>
                          {voteDisplay}
                        </span>
                        {abilityChips.map(([ability, amount]) => (
                          <span
                            key={`${submissionPlayerId}-${ability}`}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${badgeClass(amount)}`}
                          >
                            <span>{abilityEmoji[ability] ?? "★"}</span>
                            <span>{formatWithSign(amount)}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {template && imageUrl ? (
                      <MemeSummaryCard
                        template={template}
                        submission={submission}
                        imageUrl={imageUrl}
                        templateLabel={templateLabel}
                      />
                    ) : (
                      <div className="flex-1 min-h-0 flex items-center justify-center rounded-xl border border-dashed border-slate-800/60 bg-slate-950/40 px-4 py-6 text-center text-sm text-slate-500">
                        Preview unavailable for this submission.
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex-shrink-0 xl:w-[360px] flex flex-col gap-4">
            <Leaderboard />
            {isHost ? (
              <div className="flex flex-col gap-3">
                {!isFinalRound && (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="rounded-2xl bg-sky-400 px-4 py-2 text-base font-semibold text-slate-950 transition hover:opacity-90"
                  >
                    Start next round
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleEndGame}
                  className="rounded-2xl border border-slate-700 px-4 py-2 text-base text-slate-200 transition hover:border-rose-400"
                >
                  {isFinalRound ? "End game" : "End game early"}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800/80 bg-slate-950/40 px-4 py-3 text-center text-sm text-slate-400">
                Waiting for host to start the next round...
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

