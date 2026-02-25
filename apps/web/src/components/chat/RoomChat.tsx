"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";

export const RoomChat = () => {
  const socket = useSocket();
  const room = useGameStore((state) => state.room);
  const messages = useGameStore((state) => state.chatMessages);
  const chatOpen = useGameStore((state) => state.chatOpen);
  const unreadCount = useGameStore((state) => state.unreadChatCount);
  const setChatOpen = useGameStore((state) => state.setChatOpen);
  const [message, setMessage] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chatOpen, messages]);

  if (!room) {
    return null;
  }

  const handleToggle = () => {
    setChatOpen(!chatOpen);
  };

  const handleSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = message.trim();
    if (!text) {
      return;
    }
    socket.emit("chat:send", { text });
    setMessage("");
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3">
      {chatOpen && (
        <div className="w-80 rounded-2xl border border-slate-800 bg-slate-950/95 shadow-2xl backdrop-blur">
          <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">Room chat</p>
              <p className="text-xs text-slate-400">Chat with players in this lobby.</p>
            </div>
            <button
              type="button"
              onClick={handleToggle}
              className="rounded-full border border-slate-700 p-1 text-slate-300 transition hover:text-white"
              aria-label="Close chat"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </header>
          <div ref={listRef} className="max-h-80 overflow-y-auto px-4 py-3 space-y-3">
            {messages.length === 0 ? (
              <p className="text-center text-xs text-slate-500">No messages yet. Say hi!</p>
            ) : (
              messages.map((entry) => (
                <div key={entry.id} className="flex gap-2">
                  {entry.playerAvatar ? (
                    <img
                      src={entry.playerAvatar}
                      alt={entry.playerName}
                      className="mt-1 h-8 w-8 flex-shrink-0 rounded-full border border-slate-800 object-cover"
                    />
                  ) : (
                    <div className="mt-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-slate-800 bg-slate-800 text-xs font-semibold text-slate-300">
                      {entry.playerName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-white">{entry.playerName}</p>
                      <span className="text-[10px] uppercase tracking-widest text-slate-500">
                        {new Date(entry.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200">{entry.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSend} className="border-t border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3">
              <input
                type="text"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Type a message..."
                className="flex-1 bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-500"
                maxLength={500}
              />
              <button
                type="submit"
                disabled={!message.trim()}
                className="rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                Send
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={handleToggle}
        className="relative flex h-14 w-14 items-center justify-center rounded-full border border-slate-800 bg-slate-950/80 text-white shadow-lg backdrop-blur transition hover:border-sky-500 hover:text-sky-300"
        aria-label={chatOpen ? "Close chat" : "Open chat"}
      >
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M7 8h10M7 12h6m4 8-4-4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4Z"
          />
        </svg>
        {unreadCount > 0 && !chatOpen && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>
    </div>
  );
};

