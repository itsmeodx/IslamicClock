import assert from "node:assert/strict";
import test from "node:test";
import {
  UTC_OFFSETS,
  formatUtcOffset,
  isValidUtcOffset,
  nearestUtcOffset,
  zoneFromSettings,
} from "./utcOffsets.js";
import { SYSTEM_ZONE } from "./zonedTime.js";

test("UTC_OFFSETS is sorted, unique and covers the real extremes", () => {
  assert.equal(UTC_OFFSETS.length, 38);
  assert.deepEqual(
    UTC_OFFSETS,
    [...new Set(UTC_OFFSETS)].sort((a, b) => a - b),
  );
  assert.equal(UTC_OFFSETS[0], -720);
  assert.equal(UTC_OFFSETS.at(-1), 840);
  for (const odd of [-570, -210, 210, 270, 330, 345, 390, 525, 570, 630, 765]) {
    assert.ok(UTC_OFFSETS.includes(odd), `missing ${odd}`);
  }
});

test("isValidUtcOffset accepts only listed offsets", () => {
  assert.equal(isValidUtcOffset(0), true);
  assert.equal(isValidUtcOffset(330), true);
  assert.equal(isValidUtcOffset(61), false);
  assert.equal(isValidUtcOffset(null), false);
  assert.equal(isValidUtcOffset("60"), false);
});

test("nearestUtcOffset snaps to a listed offset", () => {
  assert.equal(nearestUtcOffset(60), 60);
  assert.equal(nearestUtcOffset(75), 60);
  assert.equal(nearestUtcOffset(100), 120);
  assert.equal(nearestUtcOffset(5000), 840);
  assert.equal(nearestUtcOffset(-5000), -720);
});

test("formatUtcOffset renders signed HH:MM", () => {
  assert.equal(formatUtcOffset(0), "UTC+00:00");
  assert.equal(formatUtcOffset(330), "UTC+05:30");
  assert.equal(formatUtcOffset(345), "UTC+05:45");
  assert.equal(formatUtcOffset(-570), "UTC−09:30");
  assert.equal(formatUtcOffset(-720), "UTC−12:00");
});

test("zoneFromSettings needs the switch on and a listed offset", () => {
  assert.deepEqual(
    zoneFromSettings({ clockOffsetEnabled: true, clockOffset: 60 }),
    {
      type: "fixed",
      minutes: 60,
    },
  );
  assert.equal(
    zoneFromSettings({ clockOffsetEnabled: false, clockOffset: 60 }),
    SYSTEM_ZONE,
  );
  assert.equal(
    zoneFromSettings({ clockOffsetEnabled: true, clockOffset: 61 }),
    SYSTEM_ZONE,
  );
  assert.equal(
    zoneFromSettings({ clockOffsetEnabled: true, clockOffset: null }),
    SYSTEM_ZONE,
  );
  assert.equal(zoneFromSettings({}), SYSTEM_ZONE);
  assert.equal(zoneFromSettings(), SYSTEM_ZONE);
});
