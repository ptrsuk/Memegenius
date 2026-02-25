"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";

export const JoinRoomForm = () => {
  const socket = useSocket();
  const setPlayerId = useGameStore((state) => state.setPlayerId);
  const lastError = useGameStore((state) => state.lastError);
  const [mounted, setMounted] = useState(false);
  const [roomCode, setRoomCode] = useState("");
  const [status, setStatus] = useState<"idle" | "joining">("idle");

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

  const normalizedCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const canSubmit = normalizedCode.length === 4 && status === "idle";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setStatus("joining");
    socket.emit(
      "player:join",
      {
        roomCode: normalizedCode,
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
        <p className="text-sm font-semibold uppercase tracking-wide text-fuchsia-300">Join a lobby</p>
        <h2 className="text-2xl font-bold text-white">Join someone else's game</h2>
        <p className="text-sm text-slate-400">Enter the 4-letter room code the host shared.</p>
      </header>

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-200">
        Room code
        <input
          type="text"
          value={roomCode.toUpperCase()}
          maxLength={4}
          onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
          placeholder="ABCD"
          className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-2xl tracking-[0.4rem] text-center uppercase outline-none transition focus:border-fuchsia-400"
          required
          autoComplete="off"
          suppressHydrationWarning
        />
      </label>

      <button
        type="submit"
        disabled={!canSubmit}
        className="rounded-xl bg-fuchsia-400 px-4 py-3 text-center text-base font-semibold text-slate-950 transition hover:bg-fuchsia-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
      >
        {status === "joining" ? "Joining..." : "Join room"}
      </button>
    </form>
  );
};

