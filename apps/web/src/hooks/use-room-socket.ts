"use client";

import { useEffect } from "react";
import { useSocket } from "../providers/socket-provider";
import { useGameStore } from "../store/game-store";

export const useRoomSocket = () => {
  const socket = useSocket();
  const setRoom = useGameStore((state) => state.setRoom);
  const setPlayerId = useGameStore((state) => state.setPlayerId);
  const setError = useGameStore((state) => state.setError);
  const setRoundEndsAt = useGameStore((state) => state.setRoundEndsAt);
  const setGameSummary = useGameStore((state) => state.setGameSummary);
  const addChatMessage = useGameStore((state) => state.addChatMessage);
  const reset = useGameStore((state) => state.reset);

  useEffect(() => {
    const handleRoundStarted = (_roundId: string, endsAt: number) => setRoundEndsAt(endsAt);
    const handleRoundEnded = () => setRoundEndsAt(undefined);
    const handleGameEnded = (summary: { leaderboard: Array<{ playerId: string; score: number }> }) => setGameSummary(summary);
    const handleRoomDisbanded = () => {
      reset();
    };
    const handleRoomLeft = () => {
      reset();
    };
    const handleChatMessage = (message: Parameters<typeof addChatMessage>[0]) => addChatMessage(message);

    socket.on("room:created", setRoom);
    socket.on("room:updated", setRoom);
    socket.on("room:error", setError);
    socket.on("room:disbanded", handleRoomDisbanded);
    socket.on("room:left", handleRoomLeft);
    const handlePlayerRejoined = ({ playerId }: { roomCode: string; playerId: string }) =>
      setPlayerId(playerId);

    socket.on("round:started", handleRoundStarted);
    socket.on("round:ended", handleRoundEnded);
    socket.on("game:ended", handleGameEnded);
    socket.on("player:rejoined", handlePlayerRejoined);
    socket.on("chat:message", handleChatMessage);

    return () => {
      socket.off("room:created", setRoom);
      socket.off("room:updated", setRoom);
      socket.off("room:error", setError);
      socket.off("room:disbanded", handleRoomDisbanded);
      socket.off("room:left", handleRoomLeft);
      socket.off("round:started", handleRoundStarted);
      socket.off("round:ended", handleRoundEnded);
      socket.off("game:ended", handleGameEnded);
      socket.off("player:rejoined", handlePlayerRejoined);
      socket.off("chat:message", handleChatMessage);
    };
  }, [socket, setRoom, setPlayerId, setError, setRoundEndsAt, setGameSummary, addChatMessage, reset]);
};

