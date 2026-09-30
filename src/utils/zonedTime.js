// An instant is epoch ms; a zone maps it to wall-clock fields. A zone is the
// browser's own or a fixed UTC offset, which ignores possibly stale tz data.

const MS_PER_MINUTE = 60000;

export const SYSTEM_ZONE = Object.freeze({ type: "system" });
export const fixedZone = (minutes) => Object.freeze({ type: "fixed", minutes });

// Minutes east of UTC at that instant.
export function offsetAt(zone, epochMs) {
  return zone.type === "fixed"
    ? zone.minutes
    : -new Date(epochMs).getTimezoneOffset();
}

// The shifted Date is read with UTC getters only; it never leaves this file.
export function toWall(epochMs, zone) {
  const d = new Date(epochMs + offsetAt(zone, epochMs) * MS_PER_MINUTE);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    millisecond: d.getUTCMilliseconds(),
  };
}

// Inverse of toWall; omitted time fields default to 0.
export function toEpoch(wall, zone) {
  const { year, month, day, hour = 0, minute = 0, second = 0 } = wall;
  const ms = wall.millisecond ?? 0;
  if (zone.type === "fixed") {
    return (
      Date.UTC(year, month - 1, day, hour, minute, second, ms) -
      zone.minutes * MS_PER_MINUTE
    );
  }
  return new Date(year, month - 1, day, hour, minute, second, ms).getTime();
}

const pad = (n) => String(n).padStart(2, "0");

// "YYYY-MM-DD", same format as hijriWindow's dayKey.
export const wallDayKey = (wall) =>
  `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;

export const formatHHMM = (wall) => `${pad(wall.hour)}:${pad(wall.minute)}`;

// Local-midnight Date for hijriWindow; only its y/m/d are meaningful.
export const civilDate = ({ year, month, day }) =>
  new Date(year, month - 1, day);

// Intl formatting of wall fields; UTC stops Intl from shifting them again.
export function formatWall(wall, locales, options) {
  const d = new Date(
    Date.UTC(
      wall.year,
      wall.month - 1,
      wall.day,
      wall.hour,
      wall.minute,
      wall.second,
    ),
  );
  return new Intl.DateTimeFormat(locales, {
    ...options,
    timeZone: "UTC",
  }).format(d);
}
