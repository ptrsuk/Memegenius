"use client";

import { useEffect, useState } from "react";
import { useGameStore } from "../../store/game-store";

type RoundTimerProps = {
  phase: "lobby" | "prompting" | "voting" | "completed";
};

export const RoundTimer = ({ phase }: RoundTimerProps) => {
  const roundEndsAt = useGameStore((state) => state.roundEndsAt);
  const votingDeadline = useGameStore((state) => state.room?.round?.reviewEndsAt);
  const activeDeadline = phase === "voting" ? votingDeadline : roundEndsAt;
  const [remaining, setRemaining] = useState(() => computeRemaining(activeDeadline));

  useEffect(() => {
    setRemaining(computeRemaining(activeDeadline));
    if (!activeDeadline) return;
    const interval = setInterval(() => {
      setRemaining(computeRemaining(activeDeadline));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeDeadline, phase]);

  if (!activeDeadline || phase === "completed" || phase === "lobby") {
    return null;
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950/60 px-4 py-1 text-sm text-slate-200">
      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
      {phase === "prompting" ? "Caption time:" : "Voting ends in:"} <strong className="text-white">{remaining}s</strong>
    </div>
  );
};

const computeRemaining = (deadline?: number) => {
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
};

