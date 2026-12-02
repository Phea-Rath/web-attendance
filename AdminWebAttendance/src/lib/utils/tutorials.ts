export interface TutorialVideoEntry {
  rawKey: string;
  order: number;
  title: string;
  url: string;
}

/**
 * Formats a tutorial key segment into a human-readable Title Case label.
 * Examples:
 * - "newFeature" -> "New Feature"
 * - "new_feature" -> "New Feature"
 * - "QRCodeSetup" -> "QR Code Setup"
 */
export function formatTutorialTitle(rawTitle: string): string {
  const spaced = rawTitle
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

  if (!spaced) return rawTitle.trim();

  return spaced
    .split(" ")
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

/**
 * Parses a key like "1_newFeature" into `{ order: 1, title: "New Feature" }`.
 * Keys without a leading `<number>_` prefix receive `order: Number.POSITIVE_INFINITY`.
 */
export function parseTutorialKey(rawKey: string): { order: number; title: string } {
  const match = rawKey.trim().match(/^(\d+)_(.+)$/);
  if (match) {
    return {
      order: Number.parseInt(match[1], 10),
      title: formatTutorialTitle(match[2]),
    };
  }
  return {
    order: Number.POSITIVE_INFINITY,
    title: formatTutorialTitle(rawKey),
  };
}

/**
 * Parses and sorts `promotVideoUrl` entries by numeric order prefix ascending,
 * then alphabetically by formatted display title.
 */
export function parseTutorialEntries(
  promotVideoUrl?: Record<string, string> | null,
): TutorialVideoEntry[] {
  return Object.entries(promotVideoUrl ?? {})
    .map(([rawKey, url]) => {
      const { order, title } = parseTutorialKey(rawKey);
      return { rawKey, order, title, url };
    })
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.title.localeCompare(b.title);
    });
}
