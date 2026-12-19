export type Season = "christmas" | "none";

/**
 * Christmas season runs from 1 December through 6 January (Epiphany),
 * in the viewer's local time zone.
 */
export function isChristmasSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = January, 11 = December
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 6);
}

export function getSeason(date: Date = new Date()): Season {
  return isChristmasSeason(date) ? "christmas" : "none";
}
