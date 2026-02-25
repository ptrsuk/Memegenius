"use client";

import { type PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@memegenius/shared";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SocketContext = createContext<GameSocket | null>(null);

const createSocket = () =>
  io(SOCKET_URL, {
    transports: ["websocket"],
    autoConnect: false,
  }) as GameSocket;

export const SocketProvider = ({ children }: PropsWithChildren) => {
  const [socket] = useState<GameSocket>(() => createSocket());

  useEffect(() => {
    socket.connect();
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
};

export const useSocket = () => {
  const socket = useContext(SocketContext);
  if (!socket) {
    throw new Error("SocketProvider missing");
  }
  return socket;
};

