"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoginButton } from "../../components/auth/LoginButton";
import Link from "next/link";

interface User {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
  isCreator?: boolean;
}

interface Pack {
  id: string;
  name: string;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export default function CreatorPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [newPackName, setNewPackName] = useState("");
  const [creating, setCreating] = useState(false);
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
          if (!data.isCreator) {
            router.push("/?error=creator_required");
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
    if (user?.isCreator) {
      fetchPacks();
    }
  }, [user]);

  const fetchPacks = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/creator/packs`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setPacks(data.packs);
      }
    } catch (error) {
      console.error("Failed to fetch packs:", error);
    }
  };

  const handleCreatePack = async () => {
    if (!newPackName.trim() || creating) return;

    setCreating(true);
    try {
      const res = await fetch(`${backendUrl}/api/creator/packs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ name: newPackName.trim() }),
      });

      if (res.ok) {
        const data = await res.json();
        setPacks([data.pack, ...packs]);
        setNewPackName("");
      } else {
        const errorData = await res.json();
        alert(`Failed to create pack: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to create pack:", error);
      alert("Failed to create pack.");
    } finally {
      setCreating(false);
    }
  };

  const handleDeletePack = async (packId: string) => {
    if (!confirm("Are you sure you want to delete this pack? This will delete all templates in the pack.")) {
      return;
    }

    try {
      const res = await fetch(`${backendUrl}/api/creator/packs/${packId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        setPacks(packs.filter((p) => p.id !== packId));
      } else {
        const errorData = await res.json();
        alert(`Failed to delete pack: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to delete pack:", error);
      alert("Failed to delete pack.");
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
          Loading creator panel...
        </div>
      </main>
    );
  }

  if (!user?.isCreator) {
    return null; // Should redirect by useEffect
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-10 sm:px-8">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm uppercase tracking-[0.5em] text-slate-500">Memegenius</p>
          <LoginButton />
        </div>
        <Link
          href="/"
          className="mb-2 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Main Menu
        </Link>
        <h1 className="text-4xl font-black text-white">Creator Panel</h1>
        <p className="text-slate-400">Create and manage meme packs for the game</p>
      </header>

      <section className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-2xl font-bold text-white">Create New Pack</h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={newPackName}
            onChange={(e) => setNewPackName(e.target.value)}
            placeholder="Pack name"
            className="flex-1 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-white outline-none transition focus:border-sky-400"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleCreatePack();
              }
            }}
          />
          <button
            onClick={handleCreatePack}
            disabled={!newPackName.trim() || creating}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create Pack"}
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-2xl font-bold text-white">Your Packs ({packs.length})</h2>
        {packs.length === 0 ? (
          <p className="text-slate-400">No packs created yet. Create one above to get started!</p>
        ) : (
          <div className="space-y-2">
            {packs.map((pack) => (
              <div
                key={pack.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-4"
              >
                <div>
                  <h3 className="font-semibold text-white">{pack.name}</h3>
                  <p className="text-sm text-slate-400">
                    Created {new Date(pack.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/creator/packs/${pack.id}`}
                    className="rounded bg-sky-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-400"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => handleDeletePack(pack.id)}
                    className="rounded bg-red-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-400"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

