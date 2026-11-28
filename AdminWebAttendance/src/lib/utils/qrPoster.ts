import { triggerBlobDownload, tryNativeShare } from "@/lib/utils/webShare";

export interface QrPosterMetaRow {
  iconText: string;
  label: string;
  value: string;
}

export interface QrPosterOptions {
  sourceCanvas: HTMLCanvasElement;
  title: string;
  subtitle?: string | null;
  badgeText?: string;
  codeText?: string | null;
  footerText: string;
  fileName: string;
  variant?: "classic" | "khqr";
  logoUrl?: string | null;
  metaRows?: QrPosterMetaRow[];
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2,
): number {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  return y + Math.max(lines.length, 1) * lineHeight;
}

function loadImageSafe(url: string, timeoutMs = 1500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

async function renderKhqrPosterBlob(opts: QrPosterOptions): Promise<Blob> {
  const width = 1080;
  const height = 1520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to initialize 2D canvas context.");

  const brandNavy = "#1A2B4C";
  const accentGold = "#C6A033";
  const appleBlue = "#007AFF";
  const fontStack =
    "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Noto Sans Khmer', Inter, sans-serif";

  // Clean white print/download canvas (no background card or ambient blobs)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const outerY = 56;
  const outerH = height - 112;

  // Top Brand Wordmark: CHOMNENH · QR
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `700 44px ${fontStack}`;
  const leftWord = "CHOMNENH";
  const rightWord = "QR";
  const leftW = ctx.measureText(leftWord).width;
  const rightW = ctx.measureText(rightWord).width;
  const gap = 36;
  const startX = (width - (leftW + gap + rightW)) / 2;
  const wordY = 166;

  ctx.textAlign = "left";
  ctx.fillStyle = brandNavy;
  ctx.fillText(leftWord, startX, wordY);

  ctx.fillStyle = accentGold;
  ctx.beginPath();
  ctx.arc(startX + leftW + gap / 2, wordY, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = appleBlue;
  ctx.fillText(rightWord, startX + leftW + gap, wordY);
  ctx.restore();

  // Centered White QR Ticket Card
  const cardW = 640;
  const cardH = 872;
  const cardX = (width - cardW) / 2;
  const cardY = 248;
  const radius = 40;

  ctx.save();
  ctx.shadowColor = "rgba(26, 43, 76, 0.12)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(26, 43, 76, 0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, radius);
  ctx.stroke();
  ctx.restore();

  // Royal Navy Header Band inside ticket card
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  const headerH = 108;
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headerGrad.addColorStop(0, "#1A2B4C");
  headerGrad.addColorStop(1, "#243B67");
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Subtle gold hairline under header
  ctx.fillStyle = accentGold;
  ctx.fillRect(cardX, cardY + headerH - 4, cardW, 4);

  // Header badge text
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 30px ${fontStack}`;
  ctx.fillText(
    (opts.badgeText ?? "COMPANY QR").toUpperCase(),
    width / 2,
    cardY + headerH / 2,
  );
  ctx.restore();

  // Left-aligned Company Name inside ticket card
  ctx.save();
  ctx.fillStyle = "#0F172A";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 32px ${fontStack}`;
  const nameEndY = drawWrappedText(
    ctx,
    opts.title,
    cardX + 48,
    cardY + headerH + 68,
    cardW - 96,
    40,
    2,
  );
  ctx.restore();

  // Dashed horizontal divider
  const dashY = Math.max(nameEndY + 24, cardY + headerH + 126);
  ctx.save();
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX + 24, dashY);
  ctx.lineTo(cardX + cardW - 24, dashY);
  ctx.stroke();
  ctx.restore();

  // Sharp QR Code centered in lower portion of ticket card
  const qrSize = 480;
  const qrX = (width - qrSize) / 2;
  const qrY = dashY + (cardY + cardH - dashY - qrSize) / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(opts.sourceCanvas, qrX, qrY, qrSize, qrSize);
  ctx.imageSmoothingEnabled = true;

  // Center circular emblem inside QR
  const centerX = width / 2;
  const centerY = qrY + qrSize / 2;
  const outerR = 46;
  const innerR = 38;

  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(centerX, centerY, outerR, 0, Math.PI * 2);
  ctx.fill();

  const logoImg = opts.logoUrl ? await loadImageSafe(opts.logoUrl) : null;
  if (logoImg) {
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      logoImg,
      centerX - innerR,
      centerY - innerR,
      innerR * 2,
      innerR * 2,
    );
  } else {
    ctx.fillStyle = brandNavy;
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = accentGold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 22px ${fontStack}`;
    ctx.fillText("C", centerX, centerY + 1);
  }
  ctx.restore();

  // Apple HIG Inset Metadata Card below ticket card
  const rows = opts.metaRows ?? [];
  if (rows.length > 0) {
    const metaBoxX = cardX;
    const metaBoxY = cardY + cardH + 38;
    const metaBoxW = cardW;
    const rowH = 74;
    const metaBoxH = rows.slice(0, 2).length * rowH;

    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.strokeStyle = "rgba(26, 43, 76, 0.08)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(metaBoxX, metaBoxY, metaBoxW, metaBoxH, 26);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    rows.slice(0, 2).forEach((row, idx) => {
      const rowCenterY = metaBoxY + idx * rowH + rowH / 2;
      const iconCenterX = metaBoxX + 44;

      ctx.save();
      ctx.fillStyle = "rgba(26, 43, 76, 0.08)";
      ctx.beginPath();
      ctx.arc(iconCenterX, rowCenterY, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = brandNavy;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 17px ${fontStack}`;
      ctx.fillText(row.iconText, iconCenterX, rowCenterY + 1);

      ctx.fillStyle = "#475569";
      ctx.textAlign = "left";
      ctx.font = `500 25px ${fontStack}`;
      ctx.fillText(row.label, metaBoxX + 78, rowCenterY + 1);

      ctx.fillStyle = "#0F172A";
      ctx.textAlign = "right";
      ctx.font = `700 26px ${fontStack}`;
      ctx.fillText(row.value, metaBoxX + metaBoxW - 30, rowCenterY + 1);
      ctx.restore();

      if (idx === 0 && rows.length > 1) {
        ctx.strokeStyle = "rgba(26, 43, 76, 0.08)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(metaBoxX + 78, metaBoxY + rowH);
        ctx.lineTo(metaBoxX + metaBoxW - 24, metaBoxY + rowH);
        ctx.stroke();
      }
    });
  }

  // Subtle Frosted Footer Signature
  ctx.save();
  ctx.fillStyle = "#64748B";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText("CHOMNENH  ·  ATTENDANCE PLATFORM", width / 2, outerY + outerH - 46);
  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode QR poster image."));
      },
      "image/png",
      1,
    );
  });
}

export async function renderQrPosterBlob(opts: QrPosterOptions): Promise<Blob> {
  if (opts.variant === "khqr") {
    return renderKhqrPosterBlob(opts);
  }

  const width = 1080;
  const height = 1440;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to initialize 2D canvas context.");

  // Clean white print/download background (no outer background card)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const cardX = 72;
  const cardY = 72;
  const cardW = width - 144;
  const cardH = height - 144;

  // Top Navy Header Accent
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, 250, [48, 48, 0, 0]);
  ctx.fillStyle = "#1A2B4C";
  ctx.fill();
  ctx.restore();

  // Gold hairline accent under header
  ctx.fillStyle = "#C6A033";
  ctx.fillRect(cardX, cardY + 244, cardW, 8);

  // Header Badge & Title
  ctx.textAlign = "center";
  ctx.fillStyle = "#E5C158";
  ctx.font = "700 26px -apple-system, BlinkMacSystemFont, 'SF Pro Display', Inter, sans-serif";
  ctx.fillText((opts.badgeText ?? "CHOMNENH ATTENDANCE QR").toUpperCase(), width / 2, cardY + 86);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 50px -apple-system, BlinkMacSystemFont, 'SF Pro Display', Inter, sans-serif";
  drawWrappedText(ctx, opts.title, width / 2, cardY + 158, cardW - 120, 58, 2);

  let nextY = cardY + 320;
  if (opts.subtitle) {
    ctx.fillStyle = "#475569";
    ctx.font = "500 28px -apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, sans-serif";
    nextY = drawWrappedText(ctx, opts.subtitle, width / 2, nextY, cardW - 140, 38, 2) + 28;
  }

  // White QR Frame
  const qrSize = 560;
  const framePad = 36;
  const frameSize = qrSize + framePad * 2;
  const frameX = (width - frameSize) / 2;
  const frameY = Math.max(nextY, 405);

  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameSize, frameSize, 36);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Sharp QR rendering
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(opts.sourceCanvas, frameX + framePad, frameY + framePad, qrSize, qrSize);
  ctx.imageSmoothingEnabled = true;

  let afterQrY = frameY + frameSize + 54;

  if (opts.codeText) {
    const label = `CODE: ${opts.codeText}`;
    ctx.font = "700 32px ui-monospace, SFMono-Regular, Menlo, monospace";
    const textWidth = ctx.measureText(label).width;
    const pillW = Math.min(cardW - 160, textWidth + 72);
    const pillH = 66;
    const pillX = (width - pillW) / 2;
    ctx.fillStyle = "#F1F5F9";
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pillX, afterQrY - 44, pillW, pillH, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1A2B4C";
    ctx.fillText(label, width / 2, afterQrY - 2);
    afterQrY += 68;
  }

  // Footer instructions
  ctx.fillStyle = "#475569";
  ctx.font = "500 26px -apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, sans-serif";
  drawWrappedText(ctx, opts.footerText, width / 2, Math.min(afterQrY, cardY + cardH - 135), cardW - 140, 36, 2);

  // Brand Watermark Footer
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 22px -apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, sans-serif";
  ctx.fillText("Chomnenh Attendance Platform", width / 2, cardY + cardH - 42);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode QR poster image."));
      },
      "image/png",
      1,
    );
  });
}

export async function downloadQrPosterPng(opts: QrPosterOptions): Promise<void> {
  const blob = await renderQrPosterBlob(opts);
  triggerBlobDownload(blob, opts.fileName);
}

export async function shareQrPoster(opts: QrPosterOptions): Promise<{
  outcome: "shared" | "cancelled" | "fallback";
  blob: Blob;
  file: File;
}> {
  const blob = await renderQrPosterBlob(opts);
  const file = new File([blob], opts.fileName, { type: "image/png" });
  const nativeOutcome = await tryNativeShare({
    title: opts.title,
    text: opts.footerText,
    file,
  });
  return {
    outcome: nativeOutcome === "unsupported" ? "fallback" : nativeOutcome,
    blob,
    file,
  };
}
