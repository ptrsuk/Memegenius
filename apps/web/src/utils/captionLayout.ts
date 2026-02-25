"use client";

export const layoutCaptionText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  minFontSize = 12,
  maxFontSize = 120,
) => {
  const sanitized = text.replace(/\s+/g, " ").trim();
  if (!sanitized) {
    return { fontSize: minFontSize, lines: [] };
  }

  let fontSize = Math.min(maxFontSize, Math.max(minFontSize, maxHeight / 3, maxWidth * 0.15));

  const fits = (size: number): { ok: boolean; lines: string[]; longestWordWidth: number } => {
    ctx.font = `bold ${size}px Arial, sans-serif`;
    ctx.lineWidth = Math.max(1, size / 15);

    const words = sanitized.split(" ");
    const lines: string[] = [];
    let currentLine = "";
    let longestWordWidth = 0;

    const pushLine = (line: string) => {
      if (line) lines.push(line);
    };

    for (const word of words) {
      const wordWidth = ctx.measureText(word).width;
      longestWordWidth = Math.max(longestWordWidth, wordWidth);
      if (wordWidth > maxWidth) {
        return { ok: false, lines: [], longestWordWidth };
      }

      const tentative = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(tentative).width <= maxWidth) {
        currentLine = tentative;
        continue;
      }

      if (currentLine) {
        pushLine(currentLine);
      }
      currentLine = word;
    }

    if (currentLine) {
      const finalWidth = ctx.measureText(currentLine).width;
      longestWordWidth = Math.max(longestWordWidth, finalWidth);
      if (finalWidth > maxWidth) {
        return { ok: false, lines: [], longestWordWidth };
      }
      pushLine(currentLine);
    }

    const lineHeight = size * 1.2;
    const totalHeight = lines.length * lineHeight;

    if (totalHeight > maxHeight) {
      return { ok: false, lines: [], longestWordWidth };
    }

    return { ok: true, lines, longestWordWidth };
  };

  let lastLongestWord = 0;
  let bestLines: string[] = [];
  while (fontSize >= minFontSize) {
    const result = fits(fontSize);
    if (result.ok) {
      bestLines = result.lines;
      break;
    }
    lastLongestWord = result.longestWordWidth;
    if (fontSize === minFontSize) {
      bestLines = result.lines;
      break;
    }
    fontSize = Math.max(minFontSize, fontSize - 2);
  }

  if (!bestLines.length) {
    if (lastLongestWord > 0 && maxWidth > 0) {
      const ratio = maxWidth / lastLongestWord;
      fontSize = Math.max(4, Math.floor(minFontSize * ratio));
    } else {
      fontSize = minFontSize;
    }
    ctx.font = `bold ${fontSize}px Arial, sans-serif`;
    ctx.lineWidth = Math.max(1, fontSize / 15);
    bestLines = sanitized ? [sanitized] : [];
  } else {
    fontSize = Math.max(fontSize, minFontSize);
  }

  return { fontSize, lines: bestLines };
};


