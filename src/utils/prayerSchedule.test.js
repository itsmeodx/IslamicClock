import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSchedule,
  formatPrayers,
  parseUtcOffsetMinutes,
  prayersOnDay,
} from "./prayerSchedule.js";
import { SYSTEM_ZONE, fixedZone } from "./zonedTime.js";

// Real Aladhan data (Casablanca, method 21). Morocco is UTC+0 from 2026-09-20.
const NAMES = [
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
const day = (times) => ({
  timings: Object.fromEntries(
    times.split(" ").map((v, i) => [NAMES[i], `${v} (+00)`]),
  ),
});
const days = {
  "2026-09-28": day("04:55 06:23 12:26 15:46 18:24 19:37 22:20 00:21 02:21"),
  "2026-09-29": day("04:56 06:23 12:26 15:45 18:23 19:35 22:19 00:20 02:21"),
  "2026-09-30": day("04:56 06:24 12:25 15:44 18:21 19:34 22:19 00:20 02:21"),
};
const sep = (d) => new Date(2026, 8, d); // civil date
const schedule = buildSchedule(days);
const shown = (d, zone, from = schedule) =>
  formatPrayers(prayersOnDay(from, sep(d), zone), zone);

test("parseUtcOffsetMinutes reads numeric zone suffixes", () => {
  assert.equal(parseUtcOffsetMinutes("04:56 (+00)"), 0);
  assert.equal(parseUtcOffsetMinutes("04:56 (+01)"), 60);
  assert.equal(parseUtcOffsetMinutes("04:56 (-05)"), -300);
  assert.equal(parseUtcOffsetMinutes("04:56 (+05:30)"), 330);
  assert.equal(parseUtcOffsetMinutes("04:56 (+0545)"), 345);
});

test("parseUtcOffsetMinutes gives null without a numeric zone", () => {
  assert.equal(parseUtcOffsetMinutes("04:56 (EDT)"), null);
  assert.equal(parseUtcOffsetMinutes("04:56"), null);
  assert.equal(parseUtcOffsetMinutes(undefined), null);
});

test("buildSchedule stores absolute instants", () => {
  const s = schedule["2026-09-30"];
  assert.equal(s.Fajr, Date.UTC(2026, 8, 30, 4, 56));
  assert.equal(s.Isha, Date.UTC(2026, 8, 30, 19, 34));
  assert.equal(s.Firstthird, Date.UTC(2026, 8, 30, 22, 19));
});

test("buildSchedule moves after-midnight markers to the next date", () => {
  const s = schedule["2026-09-30"];
  assert.equal(s.Midnight, Date.UTC(2026, 9, 1, 0, 20));
  assert.equal(s.Lastthird, Date.UTC(2026, 9, 1, 2, 21));
});

test("buildSchedule uses each string's own zone (DST change day)", () => {
  const s = buildSchedule({
    "2026-03-29": { timings: { Fajr: "05:00 (+00)", Dhuhr: "13:00 (+01)" } },
  });
  assert.equal(s["2026-03-29"].Fajr, Date.UTC(2026, 2, 29, 5, 0));
  assert.equal(s["2026-03-29"].Dhuhr, Date.UTC(2026, 2, 29, 12, 0));
});

test("buildSchedule reads a zone-less string as browser time", () => {
  const s = buildSchedule({
    "2026-09-30": { timings: { Fajr: "05:00 (EDT)" } },
  });
  assert.equal(s["2026-09-30"].Fajr, new Date(2026, 8, 30, 5, 0).getTime());
});

test("buildSchedule skips unparseable entries and keeps going", () => {
  const s = buildSchedule({
    "2026-09-30": {
      timings: { Fajr: "--:--", Sunrise: "06:24 (+00)", Dhuhr: undefined },
    },
  });
  assert.deepEqual(Object.keys(s["2026-09-30"]), ["Sunrise"]);
});

test("same zone as the API: prayers are unchanged", () => {
  const p = shown(30, fixedZone(0));
  assert.equal(p.Fajr, "04:56");
  assert.equal(p.Dhuhr, "12:25");
  assert.equal(p.Isha, "19:34");
  assert.equal(p.Firstthird, "22:19");
});

test("zone-less strings shown in browser time stay as written", () => {
  const s = buildSchedule({
    "2026-09-29": { timings: { Fajr: "05:00 (EDT)" } },
    "2026-09-30": { timings: { Fajr: "05:01 (EDT)" } },
    "2026-10-01": { timings: { Fajr: "05:02 (EDT)" } },
  });
  assert.equal(shown(30, SYSTEM_ZONE, s).Fajr, "05:01");
});

test("+1 hour shifts every prayer and pulls night markers from the day before", () => {
  const p = shown(30, fixedZone(60));
  assert.equal(p.Fajr, "05:56");
  assert.equal(p.Dhuhr, "13:25");
  assert.equal(p.Isha, "20:34");
  assert.equal(p.Firstthird, "23:19");
  // Midnight and Lastthird of the night that started on Sep 29.
  assert.equal(p.Midnight, "01:20");
  assert.equal(p.Lastthird, "03:21");
});

test("+14: prayers that cross midnight come from the previous API day", () => {
  const p = shown(30, fixedZone(840));
  assert.equal(p.Fajr, "18:56");
  assert.equal(p.Sunrise, "20:24");
  // Sep 29 values (12:26, 15:45, 18:23, 19:35), not Sep 30's (12:25, ...).
  assert.equal(p.Dhuhr, "02:26");
  assert.equal(p.Asr, "05:45");
  assert.equal(p.Maghrib, "08:23");
  assert.equal(p.Isha, "09:35");
  assert.equal(p.Firstthird, "12:19");
  assert.equal(p.Midnight, "14:20");
  assert.equal(p.Lastthird, "16:21");
});

test("-12: prayers that land on the previous date come from the next day", () => {
  const p = shown(29, fixedZone(-720));
  assert.equal(p.Fajr, "16:56"); // Sep 30's Fajr is Sep 29 in UTC-12
  assert.equal(p.Dhuhr, "00:26");
  assert.equal(p.Isha, "07:35");
});

test("a missing neighbour day falls back to the day's own entry", () => {
  const p = shown(28, fixedZone(840)); // Sep 27 is not loaded
  assert.equal(p.Dhuhr, "02:26"); // own 12:26 + 14h
  assert.equal(p.Fajr, "18:55");
});

test("unknown day gives null", () => {
  assert.equal(prayersOnDay(schedule, sep(1), fixedZone(0)), null);
});

test("prayersOnDay returns instants that fall on the requested date", () => {
  const zone = fixedZone(840);
  const onDay = prayersOnDay(schedule, sep(30), zone);
  assert.equal(onDay.Dhuhr, Date.UTC(2026, 8, 29, 12, 26));
  assert.equal(onDay.Fajr, Date.UTC(2026, 8, 30, 4, 56));
});
