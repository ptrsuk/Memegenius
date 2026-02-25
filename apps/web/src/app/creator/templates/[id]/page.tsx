"use client";

import { useEffect, useState, useRef, useCallback } from "react";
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
  shape?: "rectangle" | "oval";
  max_chars?: number;
  text_color?: "white" | "black";
}

interface DraggingBox {
  id: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  shape: "rectangle" | "oval";
}

export default function TemplateEditorPage() {
  const params = useParams();
  const router = useRouter();
  const templateId = params.id as string;

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<Template | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [draggingBox, setDraggingBox] = useState<DraggingBox | null>(null);
  const [captionBoxes, setCaptionBoxes] = useState<CaptionBox[]>([]);
  const [saving, setSaving] = useState(false);
  const [shapeType, setShapeType] = useState<"rectangle" | "oval">("rectangle");
  const [templateName, setTemplateName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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
    if (user?.isCreator && templateId) {
      fetchTemplate();
    }
  }, [user, templateId]);

  // global mouse move listener for smooth dragging
  useEffect(() => {
    if (!isDragging || !draggingBox || !template) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!imageRef.current) return;

      const rect = imageRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      setDraggingBox((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          currentX: x,
          currentY: y,
        };
      });
    };

    const handleGlobalMouseUp = () => {
      setDraggingBox((prev) => {
        if (!prev || !template) return null;

        const x = Math.min(prev.startX, prev.currentX);
        const y = Math.min(prev.startY, prev.currentY);
        const width = Math.abs(prev.currentX - prev.startX);
        const height = Math.abs(prev.currentY - prev.startY);

        // only create box if it has minimum size and we haven't exceeded the limit
        if (width > 0.01 && height > 0.01 && captionBoxes.length < template.caption_count) {
          const newBox: CaptionBox = {
            id: prev.id,
            template_id: template.id,
            x,
            y,
            width,
            height,
            order_index: captionBoxes.length,
            shape: prev.shape,
            max_chars: 80, // default max chars
            text_color: "white",
          };

          setCaptionBoxes((boxes) => [...boxes, newBox]);
        }

        return null;
      });
      setIsDragging(false);
    };

    document.addEventListener("mousemove", handleGlobalMouseMove);
    document.addEventListener("mouseup", handleGlobalMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleGlobalMouseMove);
      document.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [isDragging, draggingBox, template, captionBoxes.length]);

  const fetchTemplate = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/creator/templates/${templateId}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setTemplate(data.template);
        setTemplateName(data.template.name || "");

        const normalizedBoxes = (data.template.captionBoxes || []).map((box: CaptionBox) => {
          const normalize = (value: number, dimension: number) => {
            if (value > 1) {
              return value / dimension;
            }
            return value;
          };

          return {
            ...box,
            x: normalize(box.x, data.template.image_width),
            y: normalize(box.y, data.template.image_height),
            width: normalize(box.width, data.template.image_width),
            height: normalize(box.height, data.template.image_height),
            text_color: box.text_color === "black" ? "black" : "white",
          };
        });

        setCaptionBoxes(normalizedBoxes);
      } else if (res.status === 404) {
        router.push("/creator?error=template_not_found");
      } else {
        const errorData = await res.json();
        alert(`Failed to load template: ${errorData.error}`);
      }
    } catch (error) {
      console.error("Failed to fetch template:", error);
      alert("Failed to load template.");
    }
  };

  const getImageCoordinates = (clientX: number, clientY: number) => {
    if (!imageRef.current || !containerRef.current) return null;

    const rect = imageRef.current.getBoundingClientRect();
    const containerRect = containerRef.current.getBoundingClientRect();
    
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;

    return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
  };

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (e.button !== 0) return; // only left mouse button
    if (!template || !imageRef.current) return;

    // check if we've reached the caption count limit
    if (captionBoxes.length >= template.caption_count) {
      alert(`You can only create ${template.caption_count} caption box${template.caption_count !== 1 ? "es" : ""}. Delete one to create a new one.`);
      return;
    }

    const coords = getImageCoordinates(e.clientX, e.clientY);
    if (!coords) return;

    setIsDragging(true);
    setDraggingBox({
      id: `temp_${Date.now()}`,
      startX: coords.x,
      startY: coords.y,
      currentX: coords.x,
      currentY: coords.y,
      shape: shapeType,
    });
  }, [template, captionBoxes.length, shapeType]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;

    const coords = getImageCoordinates(e.clientX, e.clientY);
    if (!coords) return;

    setDraggingBox((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        currentX: coords.x,
        currentY: coords.y,
      };
    });
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    if (!isDragging || !draggingBox || !template) return;

    const x = Math.min(draggingBox.startX, draggingBox.currentX);
    const y = Math.min(draggingBox.startY, draggingBox.currentY);
    const width = Math.abs(draggingBox.currentX - draggingBox.startX);
    const height = Math.abs(draggingBox.currentY - draggingBox.startY);

    // only create box if it has minimum size and we haven't exceeded the limit
    if (width > 0.01 && height > 0.01 && captionBoxes.length < template.caption_count) {
      const newBox: CaptionBox = {
        id: draggingBox.id,
        template_id: template.id,
        x,
        y,
        width,
        height,
        order_index: captionBoxes.length,
        shape: draggingBox.shape,
      };

      setCaptionBoxes([...captionBoxes, newBox]);
    }

    setIsDragging(false);
    setDraggingBox(null);
  }, [isDragging, draggingBox, template, captionBoxes]);

  const handleDeleteBox = (boxId: string) => {
    setCaptionBoxes(captionBoxes.filter((box) => box.id !== boxId));
  };

  const handleSaveName = async () => {
    if (!template || savingName) return;

    setSavingName(true);
    try {
      const res = await fetch(`${backendUrl}/api/creator/templates/${templateId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          name: templateName.trim() || null,
        }),
      });

      if (res.ok) {
        alert("Template name saved successfully!");
        await fetchTemplate();
      } else {
        let errorMessage = "Failed to save template name";
        try {
          const contentType = res.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            const errorData = await res.json();
            errorMessage = errorData.error || errorMessage;
          } else {
            const text = await res.text();
            errorMessage = text || errorMessage;
          }
        } catch (err) {
          errorMessage = `HTTP ${res.status}: ${res.statusText}`;
        }
        alert(`Failed to save: ${errorMessage}`);
      }
    } catch (error) {
      console.error("Failed to save template name:", error);
      alert("Failed to save template name.");
    } finally {
      setSavingName(false);
    }
  };

  const handleSave = async () => {
    if (!template || saving) return;

    // Ensure we have the right number of boxes
    if (captionBoxes.length !== template.caption_count) {
      if (!confirm(`You have ${captionBoxes.length} caption boxes but the template is set for ${template.caption_count}. Save anyway?`)) {
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`${backendUrl}/api/creator/templates/${templateId}/caption-boxes`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          captionBoxes: captionBoxes.map((box, index) => ({
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            orderIndex: index,
            shape: box.shape || "rectangle",
            maxChars: box.max_chars || 80,
            textColor: box.text_color === "black" ? "black" : "white",
          })),
        }),
      });

      if (res.ok) {
        alert("Caption boxes saved successfully!");
        await fetchTemplate();
      } else {
        let errorMessage = "Failed to save caption boxes";
        try {
          const contentType = res.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            const errorData = await res.json();
            errorMessage = errorData.error || errorMessage;
          } else {
            const text = await res.text();
            errorMessage = text || errorMessage;
          }
        } catch (err) {
          errorMessage = `HTTP ${res.status}: ${res.statusText}`;
        }
        alert(`Failed to save: ${errorMessage}`);
      }
    } catch (error) {
      console.error("Failed to save caption boxes:", error);
      alert("Failed to save caption boxes.");
    } finally {
      setSaving(false);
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
          Loading template...
        </div>
      </main>
    );
  }

  if (!user?.isCreator || !template) {
    return null; // Should redirect by useEffect
  }

  const renderBox = (box: CaptionBox | DraggingBox, isTemp: boolean = false) => {
    if (!imageRef.current) return null;

    const rect = imageRef.current.getBoundingClientRect();
    
    // For dragging boxes, calculate from start and current positions
    let left: number, top: number, width: number, height: number;
    
    if (isTemp && "startX" in box) {
      // Dragging box - calculate from start and current
      const startX = box.startX * rect.width;
      const startY = box.startY * rect.height;
      const currentX = box.currentX * rect.width;
      const currentY = box.currentY * rect.height;
      
      left = Math.min(startX, currentX);
      top = Math.min(startY, currentY);
      width = Math.abs(currentX - startX);
      height = Math.abs(currentY - startY);
      
      // Ensure minimum size for visibility while dragging
      if (width < 2) width = 2;
      if (height < 2) height = 2;
    } else if ("x" in box && "y" in box && "width" in box && "height" in box) {
      // Saved box - use stored coordinates
      left = box.x * rect.width;
      top = box.y * rect.height;
      width = box.width * rect.width;
      height = box.height * rect.height;
    } else {
      return null;
    }
    
    const shape = box.shape || "rectangle";
    const isOval = shape === "oval";

    return (
      <div
        key={box.id}
        className={`absolute border-2 ${isTemp ? "border-dashed border-sky-400 bg-sky-400/30" : "border-emerald-400 bg-emerald-400/20"} ${isOval ? "rounded-full" : ""}`}
        style={{
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
          pointerEvents: "none",
          borderRadius: isOval ? "50%" : undefined,
          zIndex: isTemp ? 20 : 10,
        }}
      >
        {!isTemp && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteBox(box.id);
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white transition hover:bg-red-600 z-10"
            style={{ pointerEvents: "auto" }}
          >
            ×
          </button>
        )}
      </div>
    );
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-10 sm:px-8">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm uppercase tracking-[0.5em] text-slate-500">Memegenius</p>
          <LoginButton />
        </div>
        <Link
          href={`/creator/packs/${template.pack_id}`}
          className="mb-2 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Pack
        </Link>
        <h1 className="text-4xl font-black text-white">Edit Template</h1>
        <div className="mt-4 flex items-center gap-4">
          <div className="flex-1">
            <label className="mb-2 block text-sm font-medium text-slate-200">Template Name</label>
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value.substring(0, 50))}
              maxLength={50}
              className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-white outline-none transition focus:border-sky-400"
              placeholder="e.g., Distracted Boyfriend"
            />
          </div>
          <button
            onClick={handleSaveName}
            disabled={savingName}
            className="mt-6 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingName ? "Saving..." : "Save Name"}
          </button>
        </div>
        <p className="mt-2 text-slate-400">
          Drag on the image to create caption boxes ({captionBoxes.length}/{template.caption_count})
        </p>
      </header>

      <section className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-slate-200">Shape:</label>
            <div className="flex gap-2">
              <button
                onClick={() => setShapeType("rectangle")}
                className={`rounded px-3 py-1.5 text-sm font-medium transition ${
                  shapeType === "rectangle"
                    ? "bg-sky-500 text-white"
                    : "bg-slate-700 text-slate-300 hover:bg-slate-600"
                }`}
              >
                Rectangle
              </button>
              <button
                onClick={() => setShapeType("oval")}
                className={`rounded px-3 py-1.5 text-sm font-medium transition ${
                  shapeType === "oval"
                    ? "bg-sky-500 text-white"
                    : "bg-slate-700 text-slate-300 hover:bg-slate-600"
                }`}
              >
                Oval
              </button>
            </div>
          </div>
          <div className="text-sm text-slate-400">
            {captionBoxes.length} / {template.caption_count} boxes created
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr,300px] gap-6">
          <div
            ref={containerRef}
            className={`relative mx-auto max-w-4xl bg-slate-950 rounded-lg overflow-hidden select-none ${isDragging ? "cursor-crosshair" : "cursor-crosshair"}`}
            style={{ userSelect: "none", WebkitUserSelect: "none" }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDragStart={(e) => {
              e.preventDefault();
              return false;
            }}
            onDrag={(e) => {
              e.preventDefault();
              return false;
            }}
          >
            {template.imageUrl ? (
              <img
                ref={imageRef}
                src={template.imageUrl.startsWith("http") ? template.imageUrl : `${backendUrl}${template.imageUrl}`}
                alt="Template"
                className="w-full h-auto block select-none"
                draggable={false}
                style={{ pointerEvents: "none", userSelect: "none" }}
                onDragStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  return false;
                }}
                onError={(e) => {
                  console.error("Failed to load image:", template.imageUrl);
                  const img = e.target as HTMLImageElement;
                  img.style.display = "none";
                  const errorDiv = document.createElement("div");
                  errorDiv.className = "p-8 text-center text-red-400";
                  errorDiv.textContent = "Failed to load image. Please check the image URL.";
                  img.parentElement?.appendChild(errorDiv);
                }}
              />
            ) : (
              <div className="p-8 text-center text-slate-400">No image available</div>
            )}
            {captionBoxes.map((box) => renderBox(box, false))}
            {draggingBox && renderBox(draggingBox, true)}
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="mb-4 text-lg font-semibold text-white">Caption Box Settings</h3>
            {captionBoxes.length === 0 ? (
              <p className="text-sm text-slate-400">Create caption boxes on the image to configure them</p>
            ) : (
              <div className="space-y-4">
                {captionBoxes.map((box, index) => {
                  const currentValue = box.max_chars ?? 80;
                  const sliderMin = 10;
                  const sliderMax = 150;
                  const displayValue = Math.min(Math.max(currentValue, sliderMin), sliderMax);
                  return (
                    <div key={box.id} className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-sm font-medium text-white">Box {index + 1}</span>
                        <button
                          onClick={() => handleDeleteBox(box.id)}
                          className="rounded px-2 py-1 text-xs text-red-400 transition hover:bg-red-950/30"
                        >
                          Delete
                        </button>
                      </div>
                      <label className="block text-xs text-slate-300">
                        Max Characters (10-150, step of 5)
                      </label>
                      <div className="mt-1 flex flex-col gap-2">
                        <input
                          type="range"
                          min={sliderMin}
                          max={sliderMax}
                          step={5}
                          value={displayValue}
                          onChange={(e) => {
                            const rawValue = Number(e.target.value);
                            const clamped = Math.max(sliderMin, Math.min(sliderMax, Math.round(rawValue / 5) * 5));
                            setCaptionBoxes(
                              captionBoxes.map((b) =>
                                b.id === box.id ? { ...b, max_chars: clamped } : b
                              )
                            );
                          }}
                          className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-500"
                        />
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>{displayValue} characters</span>
                        </div>
                      </div>
                      <label className="mt-3 block text-xs text-slate-300">
                        Text Color
                      </label>
                      <select
                        value={box.text_color || "white"}
                        onChange={(e) => {
                          const newValue = e.target.value === "black" ? "black" : "white";
                          setCaptionBoxes(
                            captionBoxes.map((b) =>
                              b.id === box.id ? { ...b, text_color: newValue } : b
                            )
                          );
                        }}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950/60 px-2 py-1 text-sm text-white outline-none transition focus:border-sky-400"
                      >
                        <option value="white">White</option>
                        <option value="black">Black</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <div className="text-sm text-slate-400">
            <p>Boxes created: {captionBoxes.length} / {template.caption_count}</p>
            <p className="mt-1">Click and drag on the image to create caption boxes</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setCaptionBoxes([])}
              className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-600"
            >
              Clear All
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Caption Boxes"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

