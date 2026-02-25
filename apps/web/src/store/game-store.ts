import type { RoomState } from "@memegenius/shared";
import { create } from "zustand";

type LeaderboardEntry = { playerId: string; score: number };

export type AuthUser = {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
  isAdmin?: boolean;
  isCreator?: boolean;
};

export type ChatMessage = {
  id: string;
  playerId: string;
  playerName: string;
  playerAvatar?: string;
  text: string;
  timestamp: number;
};

type GameState = {
  room?: RoomState;
  playerId?: string;
  roundEndsAt?: number;
  lastError?: string;
  gameSummary?: { leaderboard: LeaderboardEntry[] };
  authUser?: AuthUser;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  unreadChatCount: number;
  setPlayerId: (playerId: string) => void;
  setRoom: (room: RoomState) => void;
  setRoundEndsAt: (timestamp?: number) => void;
  setError: (message?: string) => void;
  setGameSummary: (summary?: { leaderboard: LeaderboardEntry[] }) => void;
  setAuthUser: (user?: AuthUser) => void;
  addChatMessage: (message: ChatMessage) => void;
  setChatOpen: (open: boolean) => void;
  clearChat: () => void;
  reset: () => void;
};

const MAX_CHAT_MESSAGES = 200;

export const useGameStore = create<GameState>((set) => ({
  room: undefined,
  playerId: undefined,
  roundEndsAt: undefined,
  lastError: undefined,
  gameSummary: undefined,
  authUser: undefined,
  chatMessages: [],
  chatOpen: false,
  unreadChatCount: 0,
  setPlayerId: (playerId) => set({ playerId }),
  setRoom: (room) =>
    set((state) => {
      const isNewRoom = state.room?.code !== room.code;
      return {
        room,
        lastError: undefined,
        ...(isNewRoom ? { chatMessages: [], unreadChatCount: 0 } : {}),
      };
    }),
  setRoundEndsAt: (timestamp) => set({ roundEndsAt: timestamp }),
  setError: (message) => set({ lastError: message }),
  setGameSummary: (summary) => set({ gameSummary: summary }),
  setAuthUser: (user) => set({ authUser: user }),
  addChatMessage: (message) =>
    set((state) => {
      const trimmedMessages = [...state.chatMessages, message].slice(-MAX_CHAT_MESSAGES);
      return {
        chatMessages: trimmedMessages,
        unreadChatCount: state.chatOpen ? 0 : state.unreadChatCount + 1,
      };
    }),
  setChatOpen: (open) =>
    set((state) => ({
      chatOpen: open,
      unreadChatCount: open ? 0 : state.unreadChatCount,
    })),
  clearChat: () => set({ chatMessages: [], unreadChatCount: 0 }),
  reset: () =>
    set((state) => ({
      room: undefined,
      playerId: undefined,
      roundEndsAt: undefined,
      gameSummary: undefined,
      authUser: state.authUser,
      lastError: undefined,
      chatMessages: [],
      chatOpen: false,
      unreadChatCount: 0,
    })),
}));

