"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { HostRoomForm } from "../components/landing/HostRoomForm";
import { JoinRoomForm } from "../components/landing/JoinRoomForm";
import { LobbyView } from "../components/lobby/LobbyView";
import { PromptingStage } from "../components/game/PromptingStage";
import { VotingStage } from "../components/game/VotingStage";
import { RoundSummary } from "../components/game/RoundSummary";
import { LoginButton } from "../components/auth/LoginButton";
import { useRoomSocket } from "../hooks/use-room-socket";
import { useGameStore } from "../store/game-store";
import Image from "next/image";
import LogoImage from "../../public/logo.png";
import { GameSummaryView } from "../components/game/GameSummaryView";
import { useSocket } from "../providers/socket-provider";
import { RoomChat } from "../components/chat/RoomChat";

interface User {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
}

function HomeContent() {
  const searchParams = useSearchParams();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

  useEffect(() => {
    // check for error in url params
    const error = searchParams.get("error");
    const message = searchParams.get("message");
    if (error) {
      setAuthError(message || "Authentication failed");
    }

    // check authentication
    fetch(`${backendUrl}/api/auth/me`, {
      credentials: "include",
    })
      .then((res) => {
        if (res.ok) {
          return res.json();
        }
        return null;
      })
      .then((data) => {
        setUser(data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [searchParams, backendUrl]);

  useRoomSocket();
  const socket = useSocket();
  const room = useGameStore((state) => state.room);
  const playerId = useGameStore((state) => state.playerId);
  const lastError = useGameStore((state) => state.lastError);
  const setError = useGameStore((state) => state.setError);
  const gameSummary = useGameStore((state) => state.gameSummary);
  const resetStore = useGameStore((state) => state.reset);

  const phase = room?.round?.phase ?? "lobby";
  const isSummaryStage = Boolean(room?.round) && phase !== "prompting" && phase !== "voting";

  // show loading screen
  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[2200px] items-center justify-center px-4 py-10">
        <div className="text-center text-slate-400">Loading...</div>
      </main>
    );
  }

  // show login screen if not authenticated
  if (!user) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[2200px] flex-col items-center justify-center gap-6 px-4 py-10">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="flex flex-col items-center gap-2">
            <Image
              src={LogoImage}
              alt="Memegenius logo"
              priority
              className="h-auto w-full max-w-[320px] object-contain"
            />
            <h1 className="text-2xl font-normal text-white whitespace-nowrap">Real-time meme caption battles</h1>
          </div>

          {authError && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {authError}
            </div>
          )}

          <div className="space-y-3 pt-4">
          <div className="flex justify-center">
            <LoginButton />
            </div>
            <p className="text-xs text-slate-500 pt-2">
              Note: access is whitelist-only. If you are not on the whitelist, you will not be able to log in yet.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const renderStage = () => {
    if (!room) {
      return (
        <section className="grid gap-6 lg:grid-cols-2">
          <HostRoomForm />
          <JoinRoomForm />
        </section>
      );
    }

    if (!room.round) {
      return <LobbyView />;
    }

    if (phase === "prompting") {
      return <PromptingStage />;
    }

    if (phase === "voting") {
      return <VotingStage />;
    }

    return <RoundSummary />;
  };

  if (gameSummary && room) {
    const handleReturnToDashboard = () => {
      if (room) {
        socket.emit("player:leaveRoom");
      }
      resetStore();
      setAuthError(null);
      setError(undefined);
    };

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[2200px] flex-col gap-6 px-4 py-8 sm:px-8">
        <header className="flex items-center justify-between">
          <Image src={LogoImage} alt="Memegenius logo" priority className="h-12 w-auto object-contain" />
          <LoginButton />
        </header>
        <GameSummaryView room={room} leaderboard={gameSummary.leaderboard} onReturn={handleReturnToDashboard} />
        <RoomChat />
      </main>
    );
  }

  return (
    <main
      className={`mx-auto flex w-full max-w-[2200px] flex-col px-4 py-4 sm:px-8 ${
        isSummaryStage ? "min-h-screen overflow-y-auto" : "h-screen overflow-hidden"
      }`}
    >
      <header className="flex-shrink-0 flex flex-col gap-2 mb-4">
        <div className="flex min-h-[56px] items-center justify-between">
          <div className="flex items-center">
            <Image
              src={LogoImage}
              alt="Memegenius logo"
              priority
              className="h-10 w-auto object-contain"
            />
          </div>
          <LoginButton />
        </div>
      </header>

      <div className="flex-shrink-0 flex flex-col gap-3 mb-4">
      {authError && (
        <div className="flex items-center justify-between rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <span>{authError}</span>
          <button type="button" className="text-xs uppercase tracking-wide text-red-200" onClick={() => setAuthError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {lastError && (
        <div className="flex items-center justify-between rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <span>{lastError}</span>
          <button type="button" className="text-xs uppercase tracking-wide text-red-200" onClick={() => setError(undefined)}>
            Dismiss
          </button>
        </div>
      )}

      {gameSummary && (
        <div className="rounded-3xl border border-amber-400/60 bg-amber-500/10 px-5 py-4 text-amber-200">
          <p className="text-sm font-semibold uppercase tracking-wide">Game finished</p>
          <p className="text-base text-amber-100">Top memeists:</p>
          <ol className="mt-2 flex flex-wrap gap-3 text-sm text-amber-100">
            {gameSummary.leaderboard.map((entry, index) => {
              const player = room?.players.find((p) => p.id === entry.playerId);
              return (
                <li key={entry.playerId} className="rounded-full border border-amber-400/40 px-4 py-1">
                  #{index + 1} {player?.name ?? "Player"} — {entry.score} pts
                </li>
              );
            })}
          </ol>
        </div>
      )}
      </div>

      <div className={isSummaryStage ? "flex-1" : "flex-1 min-h-0 overflow-hidden"}>
      {renderStage()}
      </div>
      <RoomChat />
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-[2200px] items-center justify-center px-4 py-10">
          <div className="text-center text-slate-400">Loading...</div>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
