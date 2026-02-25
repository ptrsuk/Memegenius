"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { LoginButton } from "../../../../components/auth/LoginButton";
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
  templates?: Template[];
}

interface Template {
  id: string;
  pack_id: string;
  image_path: string;
  image_width: number;
  image_height: number;
  caption_count: number;
  created_at: number;
  updated_at: number;
  imageUrl: string;
  captionBoxes: CaptionBox[];
}

interface CaptionBox {
  id: string;
  template_id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  order_index: number;
}

export default function PackEditorPage() {
  const params = useParams();
  const router = useRouter();
  const packId = params.id as string;

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [pack, setPack] = useState<Pack | null>(null);
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [captionCount, setCaptionCount] = useState(1);
  const [templateName, setTemplateName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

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
    if (user?.isCreator && packId) {
      fetchPack();
    }
  }, [user, packId]);

  const fetchPack = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/creator/packs/${packId}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setPack(data.pack);
      } else if (res.status === 404) {
        router.push("/creator?error=pack_not_found");
      } else {
        const errorData = await res.json();
        alert(`Failed to load pack: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to fetch pack:", error);
      alert("Failed to load pack.");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setSelectedFile(file);
    } else {
      alert("Please select an image file");
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !pack || uploading) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("image", selectedFile);
      formData.append("captionCount", captionCount.toString());
      if (templateName.trim()) {
        formData.append("name", templateName.trim());
      }
      if (templateName.trim()) {
        formData.append("name", templateName.trim());
      }

      const res = await fetch(`${backendUrl}/api/creator/packs/${packId}/templates`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        // Refresh pack data
        await fetchPack();
        setSelectedFile(null);
        setShowAddTemplate(false);
        setCaptionCount(1);
        setTemplateName("");
        // Navigate to template editor
        router.push(`/creator/templates/${data.template.id}`);
      } else {
        const errorData = await res.json();
        alert(`Failed to upload template: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to upload template:", error);
      alert("Failed to upload template.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm("Are you sure you want to delete this template? This cannot be undone.")) {
      return;
    }

    setDeleting(templateId);
    try {
      const res = await fetch(`${backendUrl}/api/creator/templates/${templateId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        await fetchPack();
      } else {
        const errorData = await res.json();
        alert(`Failed to delete template: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to delete template:", error);
      alert("Failed to delete template.");
    } finally {
      setDeleting(null);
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
          Loading pack...
        </div>
      </main>
    );
  }

  if (!user?.isCreator || !pack) {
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
          href="/creator"
          className="mb-2 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Creator Panel
        </Link>
        <h1 className="text-4xl font-black text-white">Edit Pack: {pack.name}</h1>
        <p className="text-slate-400">{pack.templates?.length || 0} templates</p>
      </header>

      <section className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-white">Templates</h2>
          <button
            onClick={() => setShowAddTemplate(!showAddTemplate)}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-400"
          >
            {showAddTemplate ? "Cancel" : "Add Template"}
          </button>
        </div>

        {showAddTemplate && (
          <div className="mb-6 rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="mb-4 text-lg font-semibold text-white">Upload New Template</h3>
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-200">
                  Template Name (optional, max 50 characters)
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value.substring(0, 50))}
                  maxLength={50}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-white outline-none transition focus:border-sky-400"
                  placeholder="e.g., Distracted Boyfriend"
                />
                <p className="mt-1 text-xs text-slate-500">
                  This name will be displayed in the game. Leave empty to use template ID.
                </p>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-200">
                  Image File
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="block w-full text-sm text-slate-300 file:mr-4 file:rounded file:border-0 file:bg-sky-500 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-sky-400"
                />
                {selectedFile && (
                  <p className="mt-2 text-sm text-slate-400">Selected: {selectedFile.name}</p>
                )}
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-200">
                  Number of Captions (1-5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={captionCount}
                  onChange={(e) => setCaptionCount(Math.max(1, Math.min(5, parseInt(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-white outline-none transition focus:border-sky-400"
                />
              </div>
              <button
                onClick={handleUpload}
                disabled={!selectedFile || uploading}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? "Uploading..." : "Upload & Edit Template"}
              </button>
            </div>
          </div>
        )}

        {!pack.templates || pack.templates.length === 0 ? (
          <p className="text-slate-400">No templates yet. Add one above to get started!</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pack.templates.map((template) => (
              <div
                key={template.id}
                className="relative rounded-lg border border-slate-800 bg-slate-950/60 overflow-hidden"
              >
                <img
                  src={template.imageUrl.startsWith("http") ? template.imageUrl : `${backendUrl}${template.imageUrl}`}
                  alt={`Template ${template.id}`}
                  className="w-full h-48 object-contain bg-slate-900"
                  onError={(e) => {
                    console.error("Failed to load template image:", template.imageUrl);
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
                <div className="p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      {template.caption_count} caption{template.caption_count !== 1 ? "s" : ""}
                    </span>
                    <span className="text-xs text-slate-400">
                      {template.captionBoxes.length} box{template.captionBoxes.length !== 1 ? "es" : ""} defined
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/creator/templates/${template.id}`}
                      className="flex-1 rounded bg-sky-500 px-3 py-1.5 text-center text-xs font-medium text-white transition hover:bg-sky-400"
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => handleDeleteTemplate(template.id)}
                      disabled={deleting === template.id}
                      className="rounded bg-red-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deleting === template.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

