"use client";

import { FormEvent, useEffect, useState } from "react";
import { LoginButton } from "@/components/auth/LoginButton";
import { useGameStore } from "@/store/game-store";

interface User {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
}

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const setAuthUser = useGameStore((state) => state.setAuthUser);

  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

  useEffect(() => {
    fetch(`${backendUrl}/api/auth/me`, {
      credentials: "include",
    })
      .then((res) => {
        if (res.ok) {
          return res.json();
        }
        if (res.status === 401) {
          window.location.href = `${backendUrl}/api/auth/discord`;
          return null;
        }
        return null;
      })
      .then((data) => {
        if (data) {
          setUser(data);
          setAuthUser(data);
          setNickname(data.nickname || "");
        } else {
          setAuthUser(undefined);
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [backendUrl]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const response = await fetch(`${backendUrl}/api/auth/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ nickname }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to update nickname");
      }

      const updatedUser = await response.json();
      setUser(updatedUser);
      setAuthUser(updatedUser);
      setNickname(updatedUser.nickname || "");
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="text-center text-slate-400">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-white">Not authenticated</h1>
          <LoginButton />
        </div>
      </div>
    );
  }

  const displayName = user.nickname || user.username;
  const avatarUrl = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.discordId}/${user.avatar}.png?size=128`
    : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <div className="mb-8">
        <a
          href="/"
          className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Main Menu
        </a>
        <h1 className="mb-2 text-3xl font-bold text-white">Profile</h1>
        <p className="text-slate-400">Manage your account settings</p>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="mb-6 flex items-center gap-4">
          {avatarUrl && <img src={avatarUrl} alt={displayName} className="h-16 w-16 rounded-full" />}
          <div>
            <h2 className="text-xl font-semibold text-white">{displayName}</h2>
            <p className="text-sm text-slate-400">
              {user.username}
              {user.discriminator !== "0" && `#${user.discriminator}`}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="nickname" className="mb-2 block text-sm font-medium text-slate-200">
              Display Name (Nickname)
            </label>
            <input
              type="text"
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={32}
              className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-white outline-none transition focus:border-sky-400"
              placeholder={user.username}
            />
            <p className="mt-1 text-xs text-slate-500">
              This name will be used in games. Leave empty to use your Discord username.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-red-800 bg-red-950/30 px-4 py-2 text-sm text-red-400">{error}</div>
          )}

          {success && (
            <div className="rounded-lg border border-emerald-800 bg-emerald-950/30 px-4 py-2 text-sm text-emerald-400">
              Nickname updated successfully!
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-emerald-400 px-4 py-2 font-semibold text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}

