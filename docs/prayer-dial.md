# The Prayer Dial

This is what makes Islamic Clock different from a normal clock. Instead of a
12-hour face, the analog mode is a **continuous astronomical dial**: a single
cyclical track on which the prayer markers sit at fixed angles, and a hand sweeps
through them following the day's progression from one prayer to the next.

All of the logic lives in [src/utils/timeMath.js](../src/utils/timeMath.js); the
rendering lives in [src/components/AnalogClock.jsx](../src/components/AnalogClock.jsx).
The instants it works on come from [src/utils/prayerSchedule.js](../src/utils/prayerSchedule.js)
(see [Time model](./architecture.md#time-model)).

## Fixed positions on the track

The dial is **not** drawn to scale with real elapsed time — the markers are at
fixed, evenly-spaced-ish angles, and the hand interpolates between them. The
single source of truth is `PRAYER_POSITIONS`:

| Node       | Degree | Kind         |
| :--------- | :----- | :----------- |
| Dhuhr      | 0      | major        |
| Asr        | 60     | major        |
| Maghrib    | 90     | major        |
| Isha       | 120    | major        |
| Firstthird | 150    | minor marker |
| Midnight   | 180    | minor marker |
| Lastthird  | 210    | minor marker |
| Fajr       | 240    | major        |
| Sunrise    | 270    | minor        |

Degrees increase clockwise. The hand angle is computed as `degree − 90` (in
[AnalogClock.jsx](../src/components/AnalogClock.jsx)) so that **Dhuhr (0°) points
straight up** and the day reads clockwise from there. The arc from Sunrise (270°)
back to Dhuhr (360°/0°) is the empty quadrant of "daytime before noon".

Two flags shape behavior:

- **`isMarker`** (the night thirds + Midnight) — these are reference points, not
  prayers. The "next prayer" search skips them so the hand always counts down to
  an actual prayer.
- **`isMinor`** (markers + Sunrise) — rendered smaller, and never eligible for the
  grace period.

## Computing progress: `getCurrentPrayerProgress`

`getCurrentPrayerProgress(timeline, nowMs)` returns everything the UI needs for
the current instant. `timeline` is a list of `{ name, t }` entries sorted by `t`
(epoch ms), built by `buildTimeline` from the loaded days, so it spans several
days and already contains tomorrow's Fajr, last night's Isha, and so on:

```js
{
  degree,         // where the hand should point (0–360)
  nextPrayer,     // name to display (may be the *previous* prayer during grace)
  remainingTime,  // "HH:MM:SS" countdown (or elapsed, during grace)
  percentage,     // 0–100 progress between prev and next node
  prevName,       // the node just passed
  isGracePeriod,  // true while a just-started prayer is still "active"
}
```

The algorithm:

1. **Degenerate cases.** A missing or empty timeline → `null`. So is a timeline
   that has run out around `now` (offline with the neighbouring month not
   loaded): there is no previous or next entry, and the UI shows a placeholder.
2. **Bracket the minute.** Binary-search the timeline for the latest entry at or
   before the start of the current minute (`prevAnchor`) and the first after it
   (`nextAnchor`). Markers are included, so the hand moves smoothly through the
   night thirds. Using the minute, not the second, makes the hand step once per
   wall-clock minute.
3. **Interpolate the angle.** `percentage = (minute − prev.t) / (next.t − prev.t)`,
   then `currentDegree = prevDegree + angularDiff × percentage`, with the angular
   diff normalized to a forward (clockwise) sweep so the Sunrise→Dhuhr crossing
   of 0° is handled. Because the entries are real instants there is no midnight
   special case.
4. **Compute the countdown.** The first non-`isMarker` entry after `now` is the
   next prayer; the countdown is `next.t − nowMs`, floored to seconds and
   formatted as zero-padded `HH:MM:SS`. It is an exact difference of instants, so
   it does not depend on the zone the clock is showing.

## The grace period

A prayer's time is the _start_ of its window, so showing "0:00 until Asr" the
instant Asr begins is wrong — Asr just started. To handle this, for **30 minutes
after a major prayer begins**:

- `isGracePeriod` is `true`.
- The displayed name flips to the prayer that just started, not the next one.
- The timer shows **elapsed** time since it started ("Since"), instead of
  remaining time ("Until").

The grace period only applies to major prayers (`!isMarker && !isMinor`), so
Sunrise and the night-third markers never trigger it: the most recent major
prayer is the one checked, and it counts only if it began less than 30 minutes
ago.
[NextPrayerCard.jsx](../src/components/NextPrayerCard.jsx) reads `isGracePeriod`
to switch its "Since"/"Until" label.

## Smooth hand animation

The target angle changes only once per wall-clock minute, which would make the
hand jump. [AnalogClock.jsx](../src/components/AnalogClock.jsx) smooths this with
a `requestAnimationFrame` loop that eases the displayed angle toward the target:

- `shortestAngleDelta` picks the shorter rotation direction and `normalizeAngle`
  keeps values in `[0, 360)`, so the hand never spins the long way around the
  360°/0° seam.
- Each frame moves `10%` of the remaining delta (`delta * 0.1`), an exponential
  ease-out, and stops once within `0.05°`.

## Tests

[src/utils/timeMath.test.js](../src/utils/timeMath.test.js) covers this module
with the built-in Node test runner, including real Aladhan data whose days
differ. Run them with `pnpm test`. If you change the positions, the timeline
handling, or the grace period, update these tests alongside.
