"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";

const DEFAULT_ROOM_SETTINGS = {
  rounds: 3,
  roundDurationSeconds: 75,
  votingDurationSeconds: 20,
  templateRerollsPerRound: 3,
  maxPlayers: 6,
};

export const HostRoomForm = () => {
  const socket = useSocket();
  const setPlayerId = useGameStore((state) => state.setPlayerId);
  const lastError = useGameStore((state) => state.lastError);
  const [mounted, setMounted] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting">("idle");

  useEffect(() => {
    if (lastError) {
      setStatus("idle");
    }
  }, [lastError]);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  const canSubmit = status === "idle";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setStatus("submitting");
    socket.emit(
      "host:createRoom",
      {
        settings: DEFAULT_ROOM_SETTINGS,
      },
      ({ playerId }) => {
        setPlayerId(playerId);
        setStatus("idle");
      },
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6 shadow-lg shadow-slate-950/40"
      autoComplete="off"
      suppressHydrationWarning
    >
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-sky-300">Host a lobby</p>
        <h2 className="text-2xl font-bold text-white">Start a Memegenius game</h2>
        <p className="text-sm text-slate-400">Create a room. You can configure rules and meme packs once inside the lobby.</p>
      </header>

      <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 px-4 py-3 text-sm text-slate-300">
        Once your room is up, you can choose meme packs and adjust rounds, timers, and player limits directly from the lobby controls.
      </div>

      <button
        type="submit"
        disabled={!canSubmit}
        className="rounded-xl bg-sky-500 px-4 py-3 text-center text-base font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
      >
        {status === "submitting" ? "Creating..." : "Create room"}
      </button>
    </form>
  );
};

