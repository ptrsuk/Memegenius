"use client";

import type { GameSettings } from "@memegenius/shared";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";

const DEFAULT_LOBBY_SETTINGS: GameSettings = {
  rounds: 3,
  roundDurationSeconds: 75,
  votingDurationSeconds: 20,
  templateRerollsPerRound: 3,
  maxPlayers: 6,
};

const normalizeSettings = (settings?: GameSettings): GameSettings => ({
  ...DEFAULT_LOBBY_SETTINGS,
  ...(settings ?? {}),
});

export const LobbyView = () => {
  const socket = useSocket();
  const room = useGameStore((state) => state.room);
  const playerId = useGameStore((state) => state.playerId);
  const [copied, setCopied] = useState(false);
  const [packs, setPacks] = useState<Array<{ id: string; name: string }>>([]);
  const [loadingPacks, setLoadingPacks] = useState(false);
  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";
  const [settingsDraft, setSettingsDraft] = useState<GameSettings>(() => normalizeSettings(room?.settings));
  const [savingSettings, setSavingSettings] = useState(false);

  if (!room) {
    return null;
  }

  const players = room.players;
  const activeCount = players.filter((player) => player.connected).length;

  const isHost = room.hostId === playerId;
  const selectedPackIds = room.packIds || [];
  const hasPacks = selectedPackIds.length > 0;
  const hasEnoughPlayers = activeCount >= 2;
  const canStart = isHost && hasEnoughPlayers && hasPacks;

  useEffect(() => {
    const fetchPacks = async () => {
      setLoadingPacks(true);
      try {
        const res = await fetch(`${backendUrl}/api/packs`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setPacks(data.packs);
        }
      } catch (error) {
        console.error("Failed to fetch packs:", error);
      } finally {
        setLoadingPacks(false);
      }
    };
    fetchPacks();
  }, [backendUrl]);

  useEffect(() => {
    if (room?.settings) {
      setSettingsDraft(normalizeSettings(room.settings));
      setSavingSettings(false);
    }
  }, [room?.settings]);

  const handleSettingsChange = (key: keyof GameSettings, min: number, max: number, step: number = 1) => (event: ChangeEvent<HTMLInputElement>) => {
    const rawValue = Number(event.target.value);
    if (Number.isNaN(rawValue)) {
      return;
    }
    // for time sliders, round to nearest step (5 seconds)
    const rounded = step > 1 ? Math.round(rawValue / step) * step : Math.round(rawValue);
    const clamped = Math.max(min, Math.min(max, rounded));
    setSettingsDraft((previous) => ({ ...previous, [key]: clamped }));
  };

  const isSettingsDirty = useMemo(() => {
    if (!room) {
      return false;
    }
    const current = room.settings;
    const draftRerolls = settingsDraft.templateRerollsPerRound ?? DEFAULT_LOBBY_SETTINGS.templateRerollsPerRound;
    const currentRerolls = current.templateRerollsPerRound ?? DEFAULT_LOBBY_SETTINGS.templateRerollsPerRound;
    return (
      settingsDraft.rounds !== current.rounds ||
      settingsDraft.roundDurationSeconds !== current.roundDurationSeconds ||
      settingsDraft.votingDurationSeconds !== current.votingDurationSeconds ||
      settingsDraft.maxPlayers !== current.maxPlayers ||
      draftRerolls !== currentRerolls
    );
  }, [room, settingsDraft]);

  const handleSettingsReset = () => {
    if (!room) return;
    setSettingsDraft(normalizeSettings(room.settings));
  };

  const handleSettingsSave = () => {
    if (!isHost || !isSettingsDirty) {
      return;
    }
    setSavingSettings(true);
    socket.emit("host:updateSettings", { settings: settingsDraft });
  };

  const handlePackToggle = (packId: string) => {
    if (!isHost) return;
    const newPackIds = selectedPackIds.includes(packId)
      ? selectedPackIds.filter((id) => id !== packId)
      : [...selectedPackIds, packId];
    socket.emit("host:updatePacks", { packIds: newPackIds });
  };

  const handleStart = () => {
    if (!canStart) return;
    socket.emit("host:startRound");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const handleDisband = () => {
    if (!isHost) return;
    if (confirm("Are you sure you want to disband this room? All players will be kicked out.")) {
      socket.emit("host:disbandRoom");
    }
  };

  const handleLeave = () => {
    if (isHost) return; // Host should use disband instead
    if (confirm("Are you sure you want to leave this room?")) {
      socket.emit("player:leaveRoom");
    }
  };

  return (
    <section className="h-full flex flex-col gap-6 rounded-3xl border border-slate-800/50 bg-slate-900/60 p-8 backdrop-blur overflow-y-auto">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm uppercase tracking-[0.3em] text-slate-500">Room code</p>
          {isHost ? (
            <button
              type="button"
              onClick={handleDisband}
              className="flex items-center gap-2 rounded-lg border border-red-800 bg-red-950/30 px-3 py-1.5 text-sm text-red-400 transition hover:bg-red-950/50"
              title="Disband room and kick all players"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Disband
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeave}
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800"
              title="Leave room"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Leave
            </button>
          )}
        </div>
        <div className="flex items-center gap-4">
          <div className="rounded-2xl border border-slate-700 bg-slate-950/60 px-6 py-3 text-4xl font-black tracking-[0.5em] text-white">
            {room.code}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-sky-400 hover:text-white"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
        <p className="text-sm text-slate-400">
          Waiting for players • {activeCount}/{room.settings.maxPlayers} ready
        </p>
      </header>

      {isHost && (
        <div className="rounded-2xl border border-slate-800/70 bg-slate-950/40 p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-200">Game settings</p>
              <p className="text-xs text-slate-500">Adjust rounds, timers, and player limits for everyone in this lobby.</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSettingsReset}
                disabled={!isSettingsDirty || savingSettings}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleSettingsSave}
                disabled={!isSettingsDirty || savingSettings}
                className="rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                {savingSettings ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              <div className="flex items-center justify-between">
                <span>Rounds</span>
                <span className="text-base font-semibold text-white">{settingsDraft.rounds}</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={1}
                value={settingsDraft.rounds}
                onChange={handleSettingsChange("rounds", 1, 12, 1)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              <div className="flex items-center justify-between">
                <span>Max players</span>
                <span className="text-base font-semibold text-white">{settingsDraft.maxPlayers}</span>
              </div>
              <input
                type="range"
                min={2}
                max={6}
                step={1}
                value={settingsDraft.maxPlayers}
                onChange={handleSettingsChange("maxPlayers", 2, 6, 1)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              <div className="flex items-center justify-between">
                <span>Writing time (sec)</span>
                <span className="text-base font-semibold text-white">{settingsDraft.roundDurationSeconds}</span>
              </div>
              <input
                type="range"
                min={15}
                max={300}
                step={5}
                value={settingsDraft.roundDurationSeconds}
                onChange={handleSettingsChange("roundDurationSeconds", 15, 300, 5)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              <div className="flex items-center justify-between">
                <span>Voting time (sec)</span>
                <span className="text-base font-semibold text-white">{settingsDraft.votingDurationSeconds}</span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                step={5}
                value={settingsDraft.votingDurationSeconds}
                onChange={handleSettingsChange("votingDurationSeconds", 5, 30, 5)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-500"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              <div className="flex items-center justify-between">
                <span>Template rerolls</span>
                <span className="text-base font-semibold text-white">
                  {settingsDraft.templateRerollsPerRound ?? DEFAULT_LOBBY_SETTINGS.templateRerollsPerRound}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={settingsDraft.templateRerollsPerRound ?? DEFAULT_LOBBY_SETTINGS.templateRerollsPerRound}
                onChange={handleSettingsChange("templateRerollsPerRound", 0, 10, 1)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-500"
              />
            </label>
          </div>
        </div>
      )}

      {isHost && (
        <div className="rounded-2xl border border-slate-800/70 bg-slate-950/40 p-4">
          <label className="mb-2 block text-sm font-medium text-slate-200">Meme Packs</label>
          {loadingPacks ? (
            <p className="text-sm text-slate-400">Loading packs...</p>
          ) : packs.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {packs.map((pack) => (
                <label
                  key={pack.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 transition hover:border-sky-400"
                >
                  <input
                    type="checkbox"
                    checked={selectedPackIds.includes(pack.id)}
                    onChange={() => handlePackToggle(pack.id)}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-sky-400"
                  />
                  <span className="text-sm text-white">{pack.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No packs available</p>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {players.map((player) => (
          <div
            key={player.id}
            className="flex items-center justify-between rounded-2xl border border-slate-800/70 bg-slate-950/40 px-4 py-3"
          >
            <div className="flex items-center gap-3">
              {player.avatar ? (
                <img
                  src={player.avatar}
                  alt={player.name}
                  className="h-10 w-10 rounded-full border border-slate-700"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-sm font-semibold text-slate-300">
                  {player.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-lg font-semibold text-white">
                  {player.name} {player.isHost && <span className="text-xs text-sky-400">(Host)</span>}
                </p>
                <p className="text-xs uppercase tracking-wide text-slate-500">
                  {player.connected ? "Connected" : "Offline"}
                </p>
              </div>
            </div>
            <span className={`h-3 w-3 rounded-full ${player.connected ? "bg-emerald-400" : "bg-slate-600"}`} />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
        <span className="rounded-full border border-slate-700 px-3 py-1">
          Rounds: {room.settings.rounds}
        </span>
        <span className="rounded-full border border-slate-700 px-3 py-1">
          Writing: {room.settings.roundDurationSeconds}s
        </span>
        <span className="rounded-full border border-slate-700 px-3 py-1">
          Voting: {room.settings.votingDurationSeconds}s
        </span>
        <span className="rounded-full border border-slate-700 px-3 py-1">
          Rerolls: {room.settings.templateRerollsPerRound ?? DEFAULT_LOBBY_SETTINGS.templateRerollsPerRound}
        </span>
        <span className="rounded-full border border-slate-700 px-3 py-1">
          Max players: {room.settings.maxPlayers}
        </span>
      </div>

      {isHost ? (
        <button
          type="button"
          disabled={!canStart}
          onClick={handleStart}
          className="rounded-2xl bg-gradient-to-r from-sky-400 to-fuchsia-400 px-5 py-3 text-lg font-semibold text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {!hasEnoughPlayers
            ? "Need at least 2 players"
            : !hasPacks
              ? "Select at least one pack"
              : "Start first round"}
        </button>
      ) : (
        <div className="rounded-2xl border border-slate-800/80 bg-slate-950/30 px-4 py-3 text-center text-sm text-slate-400">
          Waiting for the host to kick things off...
        </div>
      )}
    </section>
  );
};

