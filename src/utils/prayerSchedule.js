import { addDays, dayKey } from "./hijriWindow.js";
import {
  SYSTEM_ZONE,
  fixedZone,
  formatHHMM,
  toEpoch,
  toWall,
  wallDayKey,
} from "./zonedTime.js";

// Chronological within one API day; the night markers can land past midnight.
const SCHEDULE_NAMES = [
  "Fajr",
  "Sunrise",
  "Dhuhr",
  "Asr",
  "Maghrib",
  "Isha",
  "Firstthird",
  "Midnight",
  "Lastthird",
];

// Aladhan suffixes times with a zone, e.g. "(+00)"; abbreviations give null.
export function parseUtcOffsetMinutes(timeStr) {
  if (typeof timeStr !== "string") return null;
  const m = timeStr.match(/\(([+-])(\d{1,2})(?::?(\d{2}))?\)/);
  if (!m) return null;
  const minutes = Number(m[2]) * 60 + Number(m[3] || 0);
  return m[1] === "-" ? -minutes : minutes;
}

// "04:56 (+00)" on API date y-m-d -> epoch ms, or null if unparseable.
function parseInstant(timeStr, y, m, d) {
  if (typeof timeStr !== "string") return null;
  const hm = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!hm) return null;
  const offset = parseUtcOffsetMinutes(timeStr);
  // No numeric zone (e.g. "(EDT)"): read it as browser time.
  const zone = offset === null ? SYSTEM_ZONE : fixedZone(offset);
  return toEpoch(
    { year: y, month: m, day: d, hour: Number(hm[1]), minute: Number(hm[2]) },
    zone,
  );
}

// Merged Aladhan days -> { "YYYY-MM-DD": { Fajr: epochMs, ... } } (API dates).
export function buildSchedule(days) {
  const schedule = {};
  for (const [key, cell] of Object.entries(days)) {
    const [y, m, d] = key.split("-").map(Number);
    const instants = {};
    let prev = -Infinity;
    for (const name of SCHEDULE_NAMES) {
      let t = parseInstant(cell.timings[name], y, m, d);
      if (t === null) continue;
      // Earlier than the previous entry: it is on the next date (e.g. Midnight).
      if (t <= prev) t = parseInstant(cell.timings[name], y, m, d + 1);
      instants[name] = t;
      prev = t;
    }
    schedule[key] = instants;
  }
  return schedule;
}

// Every loaded instant in time order: what the countdown and dial read.
export function buildTimeline(schedule) {
  const timeline = [];
  for (const cell of Object.values(schedule)) {
    for (const [name, t] of Object.entries(cell)) timeline.push({ name, t });
  }
  return timeline.sort((a, b) => a.t - b.t);
}

// Nearest API days first; ±2 covers a zone shift plus a marker's next-date roll.
const NEIGHBOURS = [0, -1, 1, -2, 2];

// Each prayer's instant on `date` in `zone`; null if that day isn't loaded.
export function prayersOnDay(schedule, date, zone) {
  const target = dayKey(date);
  const own = schedule[target];
  if (!own) return null;

  const cells = NEIGHBOURS.map((k) => schedule[dayKey(addDays(date, k))]);
  const onDay = {};
  for (const name of SCHEDULE_NAMES) {
    let pick = own[name];
    for (const cell of cells) {
      const t = cell?.[name];
      if (t !== undefined && wallDayKey(toWall(t, zone)) === target) {
        pick = t;
        break;
      }
    }
    if (pick !== undefined) onDay[name] = pick;
  }
  return onDay;
}

// { Fajr: epochMs } -> { Fajr: "HH:MM" } in `zone`.
export function formatPrayers(instants, zone) {
  const out = {};
  for (const [name, t] of Object.entries(instants)) {
    out[name] = formatHHMM(toWall(t, zone));
  }
  return out;
}
