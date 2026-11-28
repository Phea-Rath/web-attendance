export type NativeShareOutcome = "shared" | "cancelled" | "unsupported";

export interface NativeSharePayload {
  title: string;
  text?: string;
  url?: string;
  file?: File;
}

/**
 * Checks whether the browser supports native OS file sharing for the given File.
 */
export function canNativeShareFile(file?: File | null): boolean {
  if (
    !file ||
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Attempts Web Share API cleanly:
 * - When `file` is supplied, shares ONLY `{ files: [file] }` (or `{ files: [file], title }`)
 *   without falling back to text-only sharing so share targets always receive the actual file.
 */
export async function tryNativeShare(
  payload: NativeSharePayload,
): Promise<NativeShareOutcome> {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return "unsupported";
  }

  try {
    if (payload.file) {
      if (!canNativeShareFile(payload.file)) {
        return "unsupported";
      }
      await navigator.share({
        files: [payload.file],
      });
      return "shared";
    }

    await navigator.share({
      title: payload.title,
      text: payload.text,
      url: payload.url,
    });
    return "shared";
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "AbortError") {
      return "cancelled";
    }
    return "unsupported";
  }
}

export async function copyImageBlobToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ [blob.type || "image/png"]: blob }),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.writeText !== "function"
  ) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
