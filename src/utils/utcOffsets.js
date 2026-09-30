import { SYSTEM_ZONE, fixedZone } from "./zonedTime.js";

// Offsets in use today, in minutes (en.wikipedia.org/wiki/List_of_UTC_offsets).
export const UTC_OFFSETS = [
  -720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120,
  -60, 0, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525,
  540, 570, 600, 630, 660, 720, 765, 780, 840,
];

export const isValidUtcOffset = (minutes) => UTC_OFFSETS.includes(minutes);

export function nearestUtcOffset(minutes) {
  return UTC_OFFSETS.reduce((best, o) =>
    Math.abs(o - minutes) < Math.abs(best - minutes) ? o : best,
  );
}

export function formatUtcOffset(minutes) {
  const abs = Math.abs(minutes);
  const pad = (n) => String(n).padStart(2, "0");
  const sign = minutes < 0 ? "−" : "+";
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// Saved settings are unvalidated: an unlisted offset falls back to the browser.
export function zoneFromSettings({ clockOffsetEnabled, clockOffset } = {}) {
  return clockOffsetEnabled && isValidUtcOffset(clockOffset)
    ? fixedZone(clockOffset)
    : SYSTEM_ZONE;
}
