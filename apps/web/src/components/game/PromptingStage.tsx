"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useSocket } from "../../providers/socket-provider";
import { useGameStore } from "../../store/game-store";
import { RoundTimer } from "./RoundTimer";
import { layoutCaptionText } from "../../utils/captionLayout";

export const PromptingStage = () => {
  const socket = useSocket();
  const room = useGameStore((state) => state.room);
  const playerId = useGameStore((state) => state.playerId);
  const roundEndsAt = useGameStore((state) => state.roundEndsAt);
  const [captions, setCaptions] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "submitting" | "submitted">("idle");
  const [rerollStatus, setRerollStatus] = useState<"idle" | "pending">("idle");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageCacheRef = useRef<HTMLImageElement | null>(null);

  const assignment = room?.round?.templateAssignments[playerId ?? ""];
  // get template from round state (from database) or fallback to undefined
  const template = useMemo(() => {
    if (!assignment?.templateId || !room?.round?.templates) {
      return undefined;
    }
    return room.round.templates[assignment.templateId];
  }, [assignment, room?.round?.templates]);
  const slots = useMemo(() => template?.captionSlots ?? [], [template]);
  const rerollLimit = room?.settings?.templateRerollsPerRound ?? 0;
  const rerollsUsed = room?.round?.rerollCounts?.[playerId ?? ""] ?? 0;
  const rerollsLeft = Math.max(0, rerollLimit - rerollsUsed);

  // only reset captions when slots actually change (new round), not on every render
  const slotIdsKey = slots.map(s => s.id).join(",");
  useEffect(() => {
    // reset captions only when we get new slots (different ids)
    setCaptions(slots.map(() => ""));
  }, [slotIdsKey]);

  useEffect(() => {
    setRerollStatus("idle");
  }, [assignment?.templateId, rerollsUsed]);

  const phase = (room?.round?.phase ?? "lobby") as "lobby" | "prompting" | "voting" | "completed";
  const backendUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";
  const imageUrl = template?.imageUrl.startsWith("http") 
    ? template.imageUrl 
    : `${backendUrl}${template?.imageUrl}`;

  // load image once when template/imageUrl changes
  useEffect(() => {
    if (!canvasRef.current || !template || !imageUrl) {
      imageCacheRef.current = null;
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Fetch image as blob with credentials to handle authentication
    let objectUrl: string | null = null;
    let isCancelled = false;

    const loadImage = async () => {
      try {
        // Fetch image with credentials
        const response = await fetch(imageUrl, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(`Failed to load image: ${response.statusText}`);
        }

        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);

        // Create image from blob
        const img = new Image();
        img.onload = () => {
          if (isCancelled) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            return;
          }
          
          // Cache the image
          imageCacheRef.current = img;
          
          // Set canvas size to match image
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;

          // Draw image - the redraw useEffect will handle captions
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          
          // The redraw useEffect will automatically trigger and draw captions
          // because it depends on [captions, slots]

          // Clean up object URL
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
          }
        };

        img.onerror = () => {
          if (isCancelled) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            return;
          }
          console.error("Failed to load image from blob");
          drawErrorOnCanvas(ctx, canvas);
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
          }
        };

        img.src = objectUrl;
      } catch (error) {
        if (isCancelled) return;
        console.error("Failed to fetch image:", error);
        drawErrorOnCanvas(ctx, canvas);
      }
    };

    loadImage();

    // Cleanup function
    return () => {
      isCancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template?.id, imageUrl]); // Only reload when template changes, not when captions change


  const drawCaptionsOnCanvas = useCallback((
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    currentCaptions: string[],
    currentSlots: typeof slots,
  ) => {
    currentSlots.forEach((slot, index) => {
      const text = (currentCaptions[index] || "").toString();
      if (!text.trim()) return;

      const boxWidth = slot.width * canvas.width;
      const boxHeight = (slot.height || slot.width * 0.3) * canvas.height;
      const centerX = slot.x * canvas.width;
      const centerY = slot.y * canvas.height;
      const padding = 0.1;
      const maxWidth = boxWidth * (1 - padding * 2);
      const maxHeight = boxHeight * (1 - padding * 2);

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.textAlign = slot.align || "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = slot.textColor === "black" ? "#000000" : "#ffffff";

      const { fontSize, lines } = layoutCaptionText(ctx, text, maxWidth, maxHeight);
      const lineHeight = fontSize * 1.2;
      const totalTextHeight = lines.length * lineHeight;
      const startY = centerY - totalTextHeight / 2 + lineHeight / 2;

      lines.forEach((line, lineIndex) => {
        const lineY = startY + lineIndex * lineHeight;
        ctx.fillText(line, centerX, lineY);
      });
      ctx.restore();
    });
  }, []);

  const drawErrorOnCanvas = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    canvas.width = 800;
    canvas.height = 600;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "24px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Failed to load image", canvas.width / 2, canvas.height / 2);
  };

  // Redraw when captions change - CRITICAL for live preview
  // This effect MUST run every time the user types
  const captionsSignature = useMemo(() => captions.join("|"), [captions]);
  const slotSignature = useMemo(() => slots.map((slot) => slot.id).join("|"), [slots]);

  useEffect(() => {
    if (!imageCacheRef.current || !canvasRef.current) {
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width === 0 || canvas.height === 0) {
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imageCacheRef.current, 0, 0, canvas.width, canvas.height);
    drawCaptionsOnCanvas(ctx, canvas, captions, slots);
  }, [captionsSignature, slotSignature, drawCaptionsOnCanvas]);

  if (!room || !assignment || !template) {
    return (
      <div className="rounded-3xl border border-slate-800/60 bg-slate-900/60 p-6 text-center text-slate-300">
        Waiting for assignment...
      </div>
    );
  }

  const hasSubmitted = useMemo(() => {
    if (!room?.round?.submissions || !playerId) return false;
    return room.round.submissions.some((s) => s.playerId === playerId);
  }, [room?.round?.submissions, playerId]);

  const emitSubmission = useCallback(
    (fillBlanks: boolean) => {
      if (!template) return;
      if (status === "submitting" || status === "submitted" || hasSubmitted) return;
      setStatus("submitting");
      socket.emit("submission:create", {
        templateId: template.id,
        captions: slots.map((slot, index) => {
          const value = captions[index];
          const normalized =
            !value || value.trim().length === 0
              ? fillBlanks
                ? " "
                : value ?? ""
              : value;
          return {
            slotId: slot.id,
            text: normalized,
          };
        }),
      });
    },
    [captions, hasSubmitted, slots, socket, status, template],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "submitting" || status === "submitted" || hasSubmitted) return;
    
    // Validate that all required captions are filled
    const hasEmptyCaptions = captions.some((caption, index) => {
      if (index >= slots.length) return false;
      return !caption || caption.trim().length === 0;
    });
    
    if (hasEmptyCaptions) {
      alert("Please fill in all caption fields before submitting.");
      return;
    }
    
    emitSubmission(false);
    
    // Check if submission was successful by listening for room update
    // Don't reset status immediately - let the server response handle it
    // The room:updated event will confirm the submission
  };
  
  // Update status when submission is confirmed
  useEffect(() => {
    if (hasSubmitted) {
      if (status === "submitting" || status === "idle") {
        setStatus("submitted");
      }
    } else if (status === "submitted") {
      // If submission was removed (new round), reset to idle
      setStatus("idle");
    }
  }, [hasSubmitted, status]);

  useEffect(() => {
    if (phase !== "prompting") return;
    if (hasSubmitted || status !== "idle") return;
    if (!roundEndsAt || !template) return;

    const timeRemaining = roundEndsAt - Date.now();
    if (timeRemaining <= 0) {
      emitSubmission(true);
      return;
    }

    const timeout = setTimeout(() => {
      emitSubmission(true);
    }, Math.max(50, timeRemaining));

    return () => clearTimeout(timeout);
  }, [phase, hasSubmitted, status, roundEndsAt, template?.id, emitSubmission]);

  const handleInputChange = (index: number, value: string) => {
    setCaptions((previous) => previous.map((entry, idx) => (idx === index ? value : entry)));
  };

  const canReroll =
    phase === "prompting" &&
    rerollLimit > 0 &&
    rerollsLeft > 0 &&
    !hasSubmitted &&
    status !== "submitting" &&
    rerollStatus !== "pending";

  const handleReroll = () => {
    if (!canReroll) {
      return;
    }
    setRerollStatus("pending");
    socket.emit("player:rerollTemplate");
  };

  return (
    <section className="flex h-full w-full flex-col gap-6 lg:flex-row">
      <div className="flex-1 min-h-0 flex flex-col rounded-3xl border border-slate-800/60 bg-slate-950/50 p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-slate-500">Caption</p>
            <h3 className="text-2xl font-bold text-white">{template.label}</h3>
            <p className="text-sm text-slate-400">Fill the slots in order. We'll handle the placement.</p>
          </div>
          <RoundTimer phase={phase} />
        </div>
        <div className="flex-1 min-h-0 relative overflow-hidden rounded-2xl border border-slate-800/50">
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full object-contain bg-slate-900"
            style={{ display: "block" }}
          />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="w-full lg:max-w-[420px] rounded-3xl border border-slate-800/60 bg-slate-950/60 p-5 flex flex-col gap-4"
      >
        <h4 className="text-lg font-semibold text-white">Your captions</h4>
        <div className="flex flex-col gap-4">
          {slots.map((slot, index) => (
            <label key={slot.id} className="flex flex-col gap-2 text-sm text-slate-200">
              Slot {index + 1}
              <textarea
                value={captions[index] ?? ""}
                onChange={(event) => handleInputChange(index, event.target.value)}
                maxLength={slot.maxChars}
                rows={2}
                className="rounded-2xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-base text-white outline-none transition focus:border-sky-400"
                placeholder="Write something brilliant..."
                required
                autoComplete="off"
                suppressHydrationWarning
              />
              <span className="text-xs text-slate-500">
                {Math.max(0, (slot.maxChars || 80) - (captions[index]?.length ?? 0))} characters left
              </span>
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={status === "submitting" || status === "submitted" || hasSubmitted}
          className="w-full rounded-2xl bg-emerald-400 px-4 py-3 text-lg font-semibold text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {hasSubmitted || status === "submitted"
            ? "Locked in ✓"
            : status === "submitting"
            ? "Submitting..."
            : "Lock it in"}
        </button>

        <button
          type="button"
          onClick={handleReroll}
          disabled={!canReroll}
          className={`w-full rounded-2xl border px-4 py-3 text-base font-semibold transition ${
            canReroll
              ? "border-slate-600 bg-slate-900/40 text-white hover:border-sky-400"
              : "border-slate-800 bg-slate-900/30 text-slate-500 cursor-not-allowed"
          }`}
        >
          Change meme ({Math.max(0, rerollsLeft)}/{rerollLimit} left)
          {rerollStatus === "pending" ? " (loading...)" : ""}
        </button>
        <p className="text-center text-xs text-slate-500">
          Template changes reset your captions and are limited each round.
        </p>
      </form>
    </section>
  );
};

