"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoginButton } from "../../components/auth/LoginButton";

interface User {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
  email?: string;
  isAdmin: boolean;
  isCreator: boolean;
  displayName: string;
}

interface WhitelistEntry {
  discordId: string;
  username?: string;
  discriminator?: string;
  avatar?: string | null;
  nickname?: string;
  displayName: string | null;
  hasLoggedIn: boolean;
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [newDiscordId, setNewDiscordId] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [updatingCreator, setUpdatingCreator] = useState<string | null>(null);
  const router = useRouter();

  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await fetch(`${backendUrl}/api/auth/me`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data);
          if (!data.isAdmin) {
            router.push("/?error=admin_required");
            return;
          }
        } else {
          router.push("/?error=auth_required");
          return;
        }
      } catch (error) {
        console.error("Failed to fetch user:", error);
        router.push("/?error=auth_required");
      } finally {
        setLoading(false);
      }
    };
    fetchUser();
  }, [router, backendUrl]);

  useEffect(() => {
    if (user?.isAdmin) {
      fetchUsers();
      fetchWhitelist();
    }
  }, [user]);

  const fetchUsers = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/admin/users`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users);
      }
    } catch (error) {
      console.error("Failed to fetch users:", error);
    }
  };

  const fetchWhitelist = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/admin/whitelist`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setWhitelist(data.whitelist);
      }
    } catch (error) {
      console.error("Failed to fetch whitelist:", error);
    }
  };

  const handleAddToWhitelist = async () => {
    if (!newDiscordId.trim() || adding) return;

    setAdding(true);
    try {
      const res = await fetch(`${backendUrl}/api/admin/whitelist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ discordId: newDiscordId.trim() }),
      });

      if (res.ok) {
        const data = await res.json();
        setWhitelist([...whitelist, data]);
        setNewDiscordId("");
      } else {
        const errorData = await res.json();
        alert(`Failed to add to whitelist: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to add to whitelist:", error);
      alert("Failed to add to whitelist.");
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveFromWhitelist = async (discordId: string) => {
    if (removing) return;

    if (!confirm(`Are you sure you want to remove ${discordId} from the whitelist?`)) {
      return;
    }

    setRemoving(discordId);
    try {
      const res = await fetch(`${backendUrl}/api/admin/whitelist/${discordId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        setWhitelist(whitelist.filter((entry) => entry.discordId !== discordId));
      } else {
        const errorData = await res.json();
        alert(`Failed to remove from whitelist: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to remove from whitelist:", error);
      alert("Failed to remove from whitelist.");
    } finally {
      setRemoving(null);
    }
  };

  const handleToggleCreator = async (userId: string, currentStatus: boolean) => {
    if (updatingCreator) return;

    setUpdatingCreator(userId);
    try {
      const res = await fetch(`${backendUrl}/api/admin/users/${userId}/creator`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ isCreator: !currentStatus }),
      });

      if (res.ok) {
        const updatedUser = await res.json();
        setUsers(users.map((u) => (u.id === userId ? updatedUser : u)));
      } else {
        const errorData = await res.json();
        alert(`Failed to update creator status: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to update creator status:", error);
      alert("Failed to update creator status.");
    } finally {
      setUpdatingCreator(null);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-10 sm:px-8">
        <div className="flex items-center justify-between">
          <p className="text-sm uppercase tracking-[0.5em] text-slate-500">Memegenius</p>
          <LoginButton />
        </div>
        <div className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6 text-center text-slate-300">
          Loading admin panel...
        </div>
      </main>
    );
  }

  if (!user?.isAdmin) {
    return null; // Should redirect by useEffect
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-10 sm:px-8">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm uppercase tracking-[0.5em] text-slate-500">Memegenius</p>
          <LoginButton />
        </div>
        <a
          href="/"
          className="mb-2 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Main Menu
        </a>
        <h1 className="text-4xl font-black text-white">Admin Panel</h1>
      </header>

      <section className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-2xl font-bold text-white">Whitelist Management</h2>

        <div className="mb-4 flex gap-2">
          <input
            type="text"
            value={newDiscordId}
            onChange={(e) => setNewDiscordId(e.target.value)}
            placeholder="Discord User ID"
            className="flex-1 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-white outline-none transition focus:border-sky-400"
          />
          <button
            onClick={handleAddToWhitelist}
            disabled={!newDiscordId.trim() || adding}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {adding ? "Adding..." : "Add to Whitelist"}
          </button>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-semibold text-slate-200">Current Whitelist ({whitelist.length})</h3>
          {whitelist.length === 0 ? (
            <p className="text-slate-400">No users on the whitelist.</p>
          ) : (
            <div className="space-y-2">
              {whitelist.map((entry) => {
                const avatarUrl = entry.avatar
                  ? `https://cdn.discordapp.com/avatars/${entry.discordId}/${entry.avatar}.png?size=32`
                  : null;

                return (
                  <div
                    key={entry.discordId}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                  >
                    <div className="flex items-center gap-3">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt={entry.displayName || entry.discordId} className="h-8 w-8 rounded-full" />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-xs text-slate-400">
                          ?
                        </div>
                      )}
                      <div>
                        <div className="font-medium text-white">
                          {entry.displayName || entry.username || "Unknown User"}
                          {entry.username && entry.discriminator && (
                            <span className="ml-1 text-sm text-slate-400">#{entry.discriminator}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          ID: {entry.discordId} {entry.hasLoggedIn ? "• Logged in" : "• Not logged in yet"}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveFromWhitelist(entry.discordId)}
                      disabled={removing === entry.discordId}
                      className="rounded px-3 py-1.5 text-sm text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {removing === entry.discordId ? "Removing..." : "Remove"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-2xl font-bold text-white">All Users ({users.length})</h2>
        {users.length === 0 ? (
          <p className="text-slate-400">No users have logged in yet.</p>
        ) : (
          <div className="space-y-2">
            {users.map((u) => {
              const avatarUrl = u.avatar
                ? `https://cdn.discordapp.com/avatars/${u.discordId}/${u.avatar}.png?size=32`
                : null;

              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                >
                  <div className="flex items-center gap-3">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={u.displayName} className="h-8 w-8 rounded-full" />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-xs text-slate-400">
                        ?
                      </div>
                    )}
                    <div>
                      <div className="font-medium text-white">
                        {u.displayName}
                        {u.isAdmin && <span className="ml-2 rounded bg-purple-500/20 px-2 py-0.5 text-xs text-purple-300">Admin</span>}
                        {u.isCreator && <span className="ml-2 rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">Creator</span>}
                      </div>
                      <div className="text-xs text-slate-400">
                        {u.username}#{u.discriminator} • ID: {u.discordId}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleToggleCreator(u.id, u.isCreator)}
                    disabled={updatingCreator === u.id}
                    className={`rounded px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      u.isCreator
                        ? "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                        : "bg-slate-700 text-slate-300 hover:bg-slate-600"
                    }`}
                  >
                    {updatingCreator === u.id
                      ? "Updating..."
                      : u.isCreator
                        ? "Remove Creator"
                        : "Make Creator"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

