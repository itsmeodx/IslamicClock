import assert from "node:assert/strict";
import test from "node:test";
import { getCurrentPrayerProgress, PRAYER_POSITIONS } from "./timeMath.js";
import { buildSchedule, buildTimeline } from "./prayerSchedule.js";

// Classic dataset used by the original tests.
const classic = {
  Fajr: "05:00",
  Sunrise: "06:30",
  Dhuhr: "13:00",
  Asr: "16:30",
  Maghrib: "19:30",
  Isha: "21:00",
  Firstthird: "23:00",
  Midnight: "00:30",
  Lastthird: "02:00",
};

// Real prayer times from the night-bug screenshots (Ben Guerir, Morocco).
const night = {
  Fajr: "04:41",
  Sunrise: "06:26",
  Dhuhr: "13:35",
  Asr: "17:11",
  Maghrib: "20:38",
  Isha: "22:06",
  Firstthird: "23:51",
  Midnight: "01:30",
  Lastthird: "03:08",
};

// The same HH:MM times every day from May 30 to Jun 3 (UTC), as a timeline.
const timelines = new Map();
const timelineOf = (times) => {
  if (!timelines.has(times)) {
    const days = {};
    for (let d = 30; d <= 34; d++) {
      const date = new Date(Date.UTC(2026, 4, d));
      const key = date.toISOString().slice(0, 10);
      days[key] = {
        timings: Object.fromEntries(
          Object.entries(times).map(([k, v]) => [k, `${v} (+00)`]),
        ),
      };
    }
    timelines.set(times, buildTimeline(buildSchedule(days)));
  }
  return timelines.get(times);
};
const progress = (times, nowMs) =>
  getCurrentPrayerProgress(times && timelineOf(times), nowMs);

// Jun 1 2026 at h:m:s (UTC), inside the timeline above.
const at = (h, m, s = 0) => Date.UTC(2026, 5, 1, h, m, s);
const approx = (actual, expected, eps = 0.01) =>
  assert.ok(
    Math.abs(actual - expected) < eps,
    `expected ~${expected}, got ${actual}`,
  );

// --- degenerate inputs -----------------------------------------------------

test("returns null for a missing timeline", () => {
  assert.equal(progress(null, at(10, 0)), null);
});

test("returns null for an empty timeline", () => {
  assert.equal(progress({}, at(10, 0)), null);
});

test("returns null when the loaded days run out", () => {
  const timeline = timelineOf(night);
  assert.equal(getCurrentPrayerProgress(timeline, Date.UTC(2026, 5, 20)), null);
  assert.equal(getCurrentPrayerProgress(timeline, Date.UTC(2026, 4, 1)), null);
});

test("handles a single prayer safely", () => {
  const p = progress({ Dhuhr: "13:00" }, at(10, 0));
  assert.equal(p.nextPrayer, "Dhuhr");
  assert.equal(p.remainingTime, "03:00:00");
  assert.equal(p.degree, 0);
});

// --- days that differ (real Aladhan data, Casablanca, method 21) -----------

const NAMES = Object.keys(night);
const apiDay = (times) => ({
  timings: Object.fromEntries(
    times.split(" ").map((v, i) => [NAMES[i], `${v} (+00)`]),
  ),
});
// Fajr Sunrise Dhuhr Asr Maghrib Isha Firstthird Midnight Lastthird
const realTimeline = buildTimeline(
  buildSchedule({
    "2026-09-29": apiDay("04:56 06:23 12:26 15:45 18:23 19:35 22:19 00:20 02:21"),
    "2026-09-30": apiDay("04:56 06:24 12:25 15:44 18:21 19:34 22:19 00:20 02:21"),
    "2026-10-01": apiDay("04:57 06:25 12:25 15:43 18:20 19:32 22:18 00:19 02:21"),
  }),
);

test("counts down to the real next instant, not today's time repeated", () => {
  // Sep 30 21:00: tomorrow's Fajr is 04:57, today's would give 04:56.
  const p = getCurrentPrayerProgress(
    realTimeline,
    Date.UTC(2026, 8, 30, 21, 0),
  );
  assert.equal(p.nextPrayer, "Fajr");
  assert.equal(p.remainingTime, "07:57:00");
});

test("the countdown does not depend on the zone shown", () => {
  // Same instant as a +14 clock reading 21:54; Dhuhr is at 12:25 UTC.
  const p = getCurrentPrayerProgress(
    realTimeline,
    Date.UTC(2026, 8, 30, 7, 54, 26),
  );
  assert.equal(p.nextPrayer, "Dhuhr");
  assert.equal(p.remainingTime, "04:30:34");
});

// --- exact golden values ---------------------------------------------------

test("golden: 01:11 sits between Firstthird and Midnight", () => {
  const p = progress(night, at(1, 11));
  approx(p.degree, 174.2424);
  assert.equal(p.percentage, 81);
  assert.equal(p.nextPrayer, "Fajr");
  assert.equal(p.remainingTime, "03:30:00");
  assert.equal(p.isGracePeriod, false);
  assert.equal(p.prevName, "Firstthird");
});

test("golden: 09:00 crosses the Sunrise->Dhuhr (0 deg) seam", () => {
  const p = progress(night, at(9, 0));
  approx(p.degree, 302.3077); // 270 (Sunrise) heading to 360/0 (Dhuhr)
  assert.equal(p.percentage, 36);
  assert.equal(p.nextPrayer, "Dhuhr");
  assert.equal(p.remainingTime, "04:35:00");
  assert.equal(p.prevName, "Sunrise");
  assert.equal(p.isGracePeriod, false);
});

test("golden: 22:30 grace just after Isha shows elapsed time", () => {
  const p = progress(night, at(22, 30));
  approx(p.degree, 126.857);
  assert.equal(p.percentage, 23);
  assert.equal(p.isGracePeriod, true);
  assert.equal(p.nextPrayer, "Isha"); // grace keeps the just-started prayer
  assert.equal(p.remainingTime, "00:24:00"); // elapsed, not remaining
  assert.equal(p.prevName, "Isha");
});

// --- boundary exactness (now == a node) ------------------------------------

test("boundary: exactly at Isha -> degree 120, grace starts", () => {
  const p = progress(night, at(22, 6));
  assert.equal(p.degree, 120);
  assert.equal(p.percentage, 0);
  assert.equal(p.isGracePeriod, true);
  assert.equal(p.nextPrayer, "Isha");
  assert.equal(p.remainingTime, "00:00:00");
});

test("boundary: exactly at Sunrise (minor) -> degree 270, no grace", () => {
  const p = progress(night, at(6, 26));
  assert.equal(p.degree, 270);
  assert.equal(p.percentage, 0);
  assert.equal(p.isGracePeriod, false);
  assert.equal(p.nextPrayer, "Dhuhr");
});

// --- grace period rules ----------------------------------------------------

test("grace: within 30 min of a major prayer (Dhuhr)", () => {
  const p = progress(classic, at(13, 10, 15));
  assert.equal(p.isGracePeriod, true);
  assert.equal(p.nextPrayer, "Dhuhr");
  assert.equal(p.remainingTime, "00:10:15"); // elapsed incl. seconds
});

test("grace: not triggered after Sunrise (minor)", () => {
  const p = progress(classic, at(6, 40, 5));
  assert.equal(p.isGracePeriod, false);
  assert.equal(p.nextPrayer, "Dhuhr");
});

test("grace: expires exactly at 30 min", () => {
  const p = progress(night, at(22, 36)); // Isha 22:06 + 30
  assert.equal(p.isGracePeriod, false);
  assert.equal(p.nextPrayer, "Fajr");
});

// --- midnight crossing (classic dataset) -----------------------------------

test("23:30 points to next-day Fajr, hand between Firstthird and Midnight", () => {
  const p = progress(classic, at(23, 30));
  assert.equal(p.nextPrayer, "Fajr");
  assert.ok(p.degree > 150 && p.degree < 180, `degree ${p.degree}`);
  assert.ok(p.percentage >= 0 && p.percentage <= 100);
});

// --- invariants across the whole day (property guards) ---------------------

test("invariants hold every minute of the day", () => {
  const hms = /^\d{2}:\d{2}:\d{2}$/;
  for (let m = 0; m < 1440; m++) {
    const p = progress(night, at(Math.floor(m / 60), m % 60));
    assert.ok(p, `null at minute ${m}`);
    assert.ok(p.degree >= 0 && p.degree < 360, `degree ${p.degree} at ${m}`);
    assert.ok(
      p.percentage >= 0 && p.percentage <= 100,
      `percentage ${p.percentage} at ${m}`,
    );
    assert.match(p.remainingTime, hms, `remainingTime "${p.remainingTime}" at ${m}`);
  }
});

test("hand only ever moves forward, never jumps (full cycle)", () => {
  let prev = progress(night, at(0, 0)).degree;
  let wraps = 0;
  for (let m = 1; m <= 1440; m++) {
    const cur = progress(night, at(Math.floor(m / 60) % 24, m % 60)).degree;
    const delta = (cur - prev + 360) % 360; // forward distance, handles 360->0
    assert.ok(
      delta >= 0 && delta < 10,
      `jump of ${delta.toFixed(2)} deg at minute ${m} (${prev} -> ${cur})`,
    );
    if (delta > 0 && cur < prev) wraps++;
    prev = cur;
  }
  // Over a full day the hand wraps the 360/0 seam exactly once.
  assert.equal(wraps, 1);
});

test("night sweep is strictly monotonic Isha -> Fajr", () => {
  const samples = [
    [22, 30],
    [23, 0],
    [23, 51],
    [0, 0],
    [1, 0],
    [1, 30],
    [2, 0],
    [3, 8],
    [4, 0],
    [4, 41],
  ];
  let prev = -Infinity;
  for (const [h, m] of samples) {
    const p = progress(night, at(h, m));
    assert.ok(p.degree > prev, `${h}:${m} degree ${p.degree} <= ${prev}`);
    assert.ok(p.percentage >= 0 && p.percentage <= 100);
    prev = p.degree;
  }
});

// --- positions sanity ------------------------------------------------------

test("every PRAYER_POSITIONS node lands on its own degree at its exact time", () => {
  // Map degree -> a clean HH:MM that increases with the day cycle.
  for (const node of PRAYER_POSITIONS) {
    if (!night[node.name]) continue;
    const p = progress(night, atFromHHMM(night[node.name]));
    assert.equal(
      Math.round(p.degree),
      node.degree,
      `${node.name} expected ${node.degree}, got ${p.degree}`,
    );
    assert.equal(p.percentage, 0, `${node.name} should be at 0% at its time`);
  }
});

function atFromHHMM(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return at(h, m);
}
