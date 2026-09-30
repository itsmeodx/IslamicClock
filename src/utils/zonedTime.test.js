import assert from "node:assert/strict";
import test from "node:test";
import { dayKey } from "./hijriWindow.js";
import { UTC_OFFSETS } from "./utcOffsets.js";
import {
  SYSTEM_ZONE,
  civilDate,
  fixedZone,
  formatHHMM,
  formatWall,
  offsetAt,
  toEpoch,
  toWall,
  wallDayKey,
} from "./zonedTime.js";

// 2026-09-30 07:54:26.250 UTC
const T = Date.UTC(2026, 8, 30, 7, 54, 26, 250);

test("toWall reads the wall clock of a fixed offset", () => {
  assert.deepEqual(toWall(T, fixedZone(0)), {
    year: 2026,
    month: 9,
    day: 30,
    hour: 7,
    minute: 54,
    second: 26,
    millisecond: 250,
  });
  const plus14 = toWall(T, fixedZone(840));
  assert.equal(formatHHMM(plus14), "21:54");
  assert.equal(plus14.day, 30);
  const kolkata = toWall(T, fixedZone(330));
  assert.equal(formatHHMM(kolkata), "13:24");
});

test("toWall crosses date boundaries both ways", () => {
  const late = Date.UTC(2026, 8, 30, 23, 30);
  const next = toWall(late, fixedZone(60));
  assert.deepEqual([next.month, next.day, next.hour], [10, 1, 0]);
  const prev = toWall(Date.UTC(2026, 0, 1, 3, 0), fixedZone(-300));
  assert.deepEqual(
    [prev.year, prev.month, prev.day, prev.hour],
    [2025, 12, 31, 22],
  );
});

test("toEpoch inverts toWall for every listed offset", () => {
  for (const minutes of UTC_OFFSETS) {
    const zone = fixedZone(minutes);
    assert.equal(toEpoch(toWall(T, zone), zone), T, `offset ${minutes}`);
  }
});

test("toEpoch defaults omitted time fields to 0", () => {
  assert.equal(
    toEpoch({ year: 2026, month: 9, day: 30 }, fixedZone(60)),
    Date.UTC(2026, 8, 29, 23, 0),
  );
});

test("the system zone follows the runtime's local time", () => {
  const w = toWall(T, SYSTEM_ZONE);
  const d = new Date(T);
  assert.deepEqual(
    [w.year, w.month, w.day, w.hour, w.minute, w.second],
    [
      d.getFullYear(),
      d.getMonth() + 1,
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      d.getSeconds(),
    ],
  );
  assert.equal(offsetAt(SYSTEM_ZONE, T), -d.getTimezoneOffset());
  assert.equal(toEpoch(w, SYSTEM_ZONE), T);
});

test("offsetAt returns the fixed offset regardless of the instant", () => {
  assert.equal(offsetAt(fixedZone(-570), 0), -570);
  assert.equal(offsetAt(fixedZone(-570), T), -570);
});

test("wallDayKey matches hijriWindow's dayKey", () => {
  const wall = toWall(T, fixedZone(0));
  assert.equal(wallDayKey(wall), "2026-09-30");
  assert.equal(wallDayKey(wall), dayKey(civilDate(wall)));
  assert.equal(wallDayKey({ year: 2026, month: 1, day: 5 }), "2026-01-05");
});

test("formatHHMM pads hour and minute", () => {
  assert.equal(formatHHMM({ hour: 5, minute: 7 }), "05:07");
  assert.equal(formatHHMM(toWall(T, fixedZone(840))), "21:54");
});

test("formatWall prints the wall fields, not a re-shifted instant", () => {
  const wall = toWall(T, fixedZone(840));
  assert.equal(
    formatWall(wall, "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
    "21:54",
  );
  assert.equal(
    formatWall(wall, "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    "30 September 2026",
  );
});
