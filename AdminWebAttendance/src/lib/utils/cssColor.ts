/**
 * Opacity (0..1) of a computed CSS colour such as getComputedStyle returns:
 * "transparent", "rgb(r, g, b)", "rgba(r, g, b, a)", "rgb(r g b / a)",
 * "hsl(…)", "color(srgb … / a)" and so on. A colour without an alpha part
 * is fully opaque.
 */
export function cssColorAlpha(color: string): number {
  const c = color.trim().toLowerCase();
  if (c === "" || c === "transparent") return 0;
  const fn = /^([a-z-]+)\((.*)\)$/.exec(c);
  if (!fn) return 1; // a named colour or keyword other than transparent
  const body = fn[2];

  // Modern space-separated syntax puts alpha after a slash: "r g b / a".
  const slash = body.lastIndexOf("/");
  if (slash >= 0) return parseAlpha(body.slice(slash + 1));

  // Legacy comma syntax: only a fourth value is alpha.
  const parts = body.split(",");
  if (parts.length === 4) return parseAlpha(parts[3]);
  return 1;
}

function parseAlpha(raw: string): number {
  const t = raw.trim();
  const v = t.endsWith("%") ? parseFloat(t) / 100 : parseFloat(t);
  if (Number.isNaN(v)) return 1;
  return Math.max(0, Math.min(1, v));
}
