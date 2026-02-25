"use client";

import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../../store/game-store";

interface User {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
  isAdmin?: boolean;
  isCreator?: boolean;
}

export const LoginButton = () => {
  const [loading, setLoading] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const room = useGameStore((state) => state.room);
  const authUser = useGameStore((state) => state.authUser);
  const setAuthUser = useGameStore((state) => state.setAuthUser);
  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

  // check if we're in a room (lobby or game) - nickname editing disabled
  const isInRoom = !!room;

  useEffect(() => {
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
        if (data) {
          setAuthUser(data);
        } else {
          setAuthUser(undefined);
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [backendUrl, setAuthUser]);

  // close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };

    if (showMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showMenu]);

  // quick change is disabled - users must use profile page

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-2 text-sm text-slate-400">
        Loading...
      </div>
    );
  }

  if (authUser) {
    const displayName = authUser.nickname || authUser.username;
    const avatarUrl = authUser.avatar
      ? `https://cdn.discordapp.com/avatars/${authUser.discordId}/${authUser.avatar}.png?size=32`
      : null;

    return (
      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setShowMenu(!showMenu)}
          className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-2 text-sm text-white transition hover:bg-slate-900"
        >
          {avatarUrl && <img src={avatarUrl} alt={displayName} className="h-6 w-6 rounded-full" />}
          <span>{displayName}</span>
          <svg
            className={`h-4 w-4 transition-transform ${showMenu ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showMenu && (
          <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-slate-800 bg-slate-900 shadow-lg">
            <div className="p-2">
              <a
                href="/profile"
                className="block w-full rounded px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-slate-800"
              >
                Profile & Settings
                {isInRoom && (
                  <span className="ml-2 text-xs text-slate-500">(Edit name here)</span>
                )}
              </a>
              {authUser.isAdmin && (
                <a
                  href="/admin"
                  className="block w-full rounded px-3 py-2 text-left text-sm text-purple-300 transition hover:bg-slate-800"
                >
                  Admin Panel
                </a>
              )}
              {authUser.isCreator && (
                <a
                  href="/creator"
                  className="block w-full rounded px-3 py-2 text-left text-sm text-emerald-300 transition hover:bg-slate-800"
                >
                  Creator Panel
                </a>
              )}
              <div className="my-1 border-t border-slate-800" />
              <a
                href={`${backendUrl}/api/auth/logout`}
                className="block w-full rounded px-3 py-2 text-left text-sm text-red-400 transition hover:bg-slate-800"
              >
                Logout
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <a
      href={`${backendUrl}/api/auth/discord`}
      className="rounded-lg bg-[#5865F2] px-6 py-2 text-sm font-medium text-white transition hover:bg-[#4752C4]"
    >
      Login with Discord
    </a>
  );
};

