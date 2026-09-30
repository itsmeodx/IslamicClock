export const PRAYER_POSITIONS = [
  { name: "Dhuhr", degree: 0 },
  { name: "Asr", degree: 60 },
  { name: "Maghrib", degree: 90 },
  { name: "Isha", degree: 120 },
  { name: "Firstthird", degree: 150, isMinor: true, isMarker: true },
  { name: "Midnight", degree: 180, isMinor: true, isMarker: true },
  { name: "Lastthird", degree: 210, isMinor: true, isMarker: true },
  { name: "Fajr", degree: 240 },
  { name: "Sunrise", degree: 270, isMinor: true },
];

const MS_PER_MINUTE = 60000;
const GRACE_MS = 30 * MS_PER_MINUTE;

const POSITION = new Map(PRAYER_POSITIONS.map((node) => [node.name, node]));

// Index of the first entry after `time` in a timeline sorted by `t`.
function firstAfter(timeline, time) {
  let lo = 0;
  let hi = timeline.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid].t > time) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

const pad = (n) => n.toString().padStart(2, "0");
const formatDuration = (seconds) =>
  `${pad(Math.floor(seconds / 3600))}:` +
  `${pad(Math.floor((seconds % 3600) / 60))}:` +
  `${pad(seconds % 60)}`;

// timeline: [{ name, t }] sorted by t (epoch ms), see buildTimeline.
export function getCurrentPrayerProgress(timeline, nowMs) {
  if (!timeline || timeline.length === 0) return null;

  // The hand steps once per wall-clock minute; the countdown is exact.
  const minuteMs = Math.floor(nowMs / MS_PER_MINUTE) * MS_PER_MINUTE;
  const nextIndex = firstAfter(timeline, minuteMs);

  // Markers included, so the hand moves monotonically.
  const prevAnchor = timeline[nextIndex - 1];
  const nextAnchor = timeline[nextIndex];
  if (!prevAnchor || !nextAnchor) return null;

  const percentage = (minuteMs - prevAnchor.t) / (nextAnchor.t - prevAnchor.t);
  const prevPos = POSITION.get(prevAnchor.name);
  const nextPos = POSITION.get(nextAnchor.name);
  const diff = (nextPos.degree - prevPos.degree + 360) % 360;
  const currentDegree = (prevPos.degree + diff * percentage) % 360;

  // Countdown targets the next real prayer, skipping the night markers.
  const afterNow = firstAfter(timeline, nowMs);
  let nextPrayerEntry = null;
  for (let i = afterNow; i < timeline.length; i++) {
    if (!POSITION.get(timeline[i].name).isMarker) {
      nextPrayerEntry = timeline[i];
      break;
    }
  }
  if (!nextPrayerEntry) return null;

  let displayNextName = nextPrayerEntry.name;
  let countdownStr = formatDuration(
    Math.floor((nextPrayerEntry.t - nowMs) / 1000),
  );

  // Grace period: keep a just-started major prayer active for 30 minutes.
  let isGracePeriod = false;
  for (let i = afterNow - 1; i >= 0; i--) {
    const pos = POSITION.get(timeline[i].name);
    if (pos.isMarker || pos.isMinor) continue;
    const elapsed = nowMs - timeline[i].t;
    if (elapsed < GRACE_MS) {
      isGracePeriod = true;
      displayNextName = timeline[i].name;
      countdownStr = formatDuration(Math.floor(elapsed / 1000));
    }
    break;
  }

  return {
    degree: currentDegree,
    nextPrayer: displayNextName,
    remainingTime: countdownStr,
    percentage: Math.round(percentage * 100),
    prevName: prevAnchor.name,
    isGracePeriod,
  };
}
