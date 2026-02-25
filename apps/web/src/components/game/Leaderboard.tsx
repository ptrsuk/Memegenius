"use client";

import { useMemo } from "react";
import { useGameStore } from "../../store/game-store";

export const Leaderboard = () => {
  const room = useGameStore((state) => state.room);
  const playerId = useGameStore((state) => state.playerId);

  const leaderboard = useMemo(() => {
    if (!room) return [];
    return [...room.players].sort((a, b) => b.score - a.score);
  }, [room]);

  if (!room) {
    return null;
  }

  return (
    <div className="rounded-3xl border border-slate-800/60 bg-slate-950/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Leaderboard</h3>
        <span className="text-xs uppercase tracking-wide text-slate-400">round {room.round?.index ? room.round.index + 1 : 1}</span>
      </div>
      <ul className="space-y-2">
        {leaderboard.map((player, index) => {
          const isSelf = player.id === playerId;
          const fallbackInitial = player.name?.trim().charAt(0).toUpperCase() || "?";
          return (
            <li
              key={player.id}
              className={`flex items-center justify-between rounded-2xl px-3 py-2 ${isSelf ? "bg-sky-500/10 text-white" : "text-slate-200"}`}
            >
              <div className="flex items-center gap-3">
                <span className="text-sm text-slate-500">#{index + 1}</span>
                {player.avatar ? (
                  <img
                    src={player.avatar}
                    alt={`${player.name} avatar`}
                    className="h-10 w-10 rounded-full border border-slate-800 object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-base font-semibold text-slate-200">
                    {fallbackInitial}
                  </div>
                )}
                <div className="flex flex-col">
                  <span className="text-base font-medium leading-tight">{player.name}</span>
                  {player.isHost && <span className="text-xs text-slate-400">Host</span>}
                </div>
              </div>
              <span className="text-lg font-bold">{player.score}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

