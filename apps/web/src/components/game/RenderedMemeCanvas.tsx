"use client";

import { type CSSProperties, useEffect, useMemo, useRef } from "react";
import type { MemeSubmission, MemeTemplate } from "@memegenius/shared";
import { layoutCaptionText } from "../../utils/captionLayout";

type RenderedMemeCanvasProps = {
  template: MemeTemplate;
  submission: MemeSubmission;
  imageUrl: string;
  className?: string;
  style?: CSSProperties;
  canvasRef?: React.RefObject<HTMLCanvasElement | null> | React.MutableRefObject<HTMLCanvasElement | null>;
};

const wrapTextToWidth = layoutCaptionText;

const drawSubmissionCaptions = (
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  template: MemeTemplate,
  submission: MemeSubmission,
) => {
  const slotMap = new Map(template.captionSlots.map((slot) => [slot.id, slot]));

  submission.captions.forEach((caption) => {
    const slot = slotMap.get(caption.slotId);
    if (!slot) return;
    const text = caption.text ?? "";
    if (!text.trim()) return;

    const boxWidth = slot.width * canvas.width;
    const boxHeight = (slot.height || slot.width * 0.3) * canvas.height;
    const centerX = slot.x * canvas.width;
    const centerY = slot.y * canvas.height;
    const padding = 0.1;
    const maxWidth = Math.max(1, boxWidth * (1 - padding * 2));
    const maxHeight = Math.max(1, boxHeight * (1 - padding * 2));

    const { fontSize, lines } = wrapTextToWidth(ctx, text, maxWidth, maxHeight);
    const lineHeight = fontSize * 1.2;
    const totalTextHeight = lines.length * lineHeight;
    const startY = centerY - totalTextHeight / 2 + lineHeight / 2;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.textAlign = slot.align || "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = slot.textColor === "black" ? "#000000" : "#ffffff";
    ctx.font = `bold ${fontSize}px Arial, sans-serif`;
    ctx.lineWidth = Math.max(1, fontSize / 15);

    lines.forEach((line, lineIndex) => {
      const lineY = startY + lineIndex * lineHeight;
      ctx.fillText(line, centerX, lineY);
    });
    ctx.restore();
  });
};

export const RenderedMemeCanvas = ({
  template,
  submission,
  imageUrl,
  className = "",
  style,
  canvasRef: externalCanvasRef,
}: RenderedMemeCanvasProps) => {
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = externalCanvasRef ?? internalCanvasRef;
  const imageCacheRef = useRef<HTMLImageElement | null>(null);

  const captionsSignature = useMemo(
    () => submission.captions.map((caption) => `${caption.slotId}:${caption.text}`).join("|"),
    [submission.captions],
  );

  useEffect(() => {
    if (!canvasRef.current || !template || !imageUrl || !submission) {
      imageCacheRef.current = null;
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let objectUrl: string | null = null;
    let isCancelled = false;

    const loadAndRender = async () => {
      try {
        const response = await fetch(imageUrl, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(`Failed to load image: ${response.statusText}`);
        }

        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);

        const img = new Image();
        img.onload = () => {
          if (isCancelled) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            return;
          }

          imageCacheRef.current = img;
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          drawSubmissionCaptions(ctx, canvas, template, submission);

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
          console.error("Failed to load image");
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
          }
        };

        img.src = objectUrl;
      } catch (error) {
        if (isCancelled) return;
        console.error("Failed to render meme:", error);
      }
    };

    loadAndRender();

    return () => {
      isCancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [template.id, imageUrl, submission.id, captionsSignature]);

  useEffect(() => {
    if (!canvasRef.current || !imageCacheRef.current) {
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width === 0 || canvas.height === 0) {
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imageCacheRef.current, 0, 0, canvas.width, canvas.height);
    drawSubmissionCaptions(ctx, canvas, template, submission);
  }, [template, submission, captionsSignature]);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full object-contain bg-slate-900 ${className}`}
      style={{ display: "block", ...style }}
    />
  );
};



