# Architecture

Islamic Clock is a single-page React application with no backend of its own. It
fetches prayer data from public APIs, caches it aggressively in `localStorage`,
and renders a continuous astronomical dial. The same build ships three ways:

- A **web app / PWA** hosted on GitHub Pages.
- A **Chrome/Edge/Brave extension** that overrides the New Tab page.
- A **Firefox extension** (signed via AMO) that does the same.

## Tech stack

| Layer                 | Choice                                                                   |
| :-------------------- | :----------------------------------------------------------------------- |
| UI                    | React 19                                                                 |
| Build                 | Vite 8 + `@vitejs/plugin-react`                                          |
| Styling               | Tailwind CSS v4 (`@tailwindcss/vite`) with custom `@theme` tokens        |
| Data fetching / cache | TanStack Query v5, persisted to `localStorage`                           |
| Animation             | Framer Motion (modals) + `requestAnimationFrame` (the dial hand)         |
| Icons                 | `lucide-react`                                                           |
| Dates                 | `date-fns` (available; most formatting uses native `toLocaleDateString`) |
| PWA                   | `vite-plugin-pwa` (Workbox, `autoUpdate`)                                |
| Package manager       | pnpm                                                                     |

## Component / data-flow diagram

```text
main.jsx
 ├─ QueryClientProvider          ← TanStack Query, persisted to localStorage
 │   └─ persistQueryClient        (key: REACT_QUERY_OFFLINE_CACHE)
 └─ ErrorBoundary
     └─ ClockProvider            ← settings + live clock
         │   ├─ useZonedClock()  ← 1s tick → zone, wall clock, civil date
         │   └─ usePrayerTimes() ← location state + Aladhan monthly fetch
         │                          → schedule of prayer instants
         └─ App
             ├─ LocationRequest  (shown until a location is set)
             ├─ AnalogClock | DigitalClock
             ├─ NextPrayerCard
             ├─ DateDisplay
             └─ SettingsPanel
```

Every consumer reads shared state through the [`useClock`](../src/hooks/useClock.js)
hook, which is a thin wrapper over `useContext(ClockContext)` that throws if used
outside the provider.

## State management

State is split across two layers by concern:

### `ClockContext` — settings and the clock

[src/context/ClockContext.jsx](../src/context/ClockContext.jsx) owns:

- **`settings`** — language, clock mode, calculation method, the time zone, and
  the offset values (see [Configuration](./configuration.md)). Initialized from
  `localStorage["heritage-settings"]` and written back on every change via a
  `useEffect`.
- **The clock** — delegated to [`useZonedClock(settings)`](../src/hooks/useZonedClock.js),
  the only place that ticks. Once a second it stores `nowMs` (epoch ms) and derives
  the **zone**, the **wall clock** (`wall`, the clock's fields in that zone) and
  the **civil date** (`date`, stable between midnights so it can key queries).
- **`updateSettings(partial)`** — shallow-merges into settings.
- **`resetSettings()`** — clears `localStorage` and reloads the page.

It passes `settings`, `date` and `zone` to `usePrayerTimes` and re-exposes that
hook's return values next to `zone`, `wall` and `nowMs` on the same context
object, so consumers see one flat API.

### `usePrayerTimes` — location and prayer data

[src/hooks/usePrayerTimes.js](../src/hooks/usePrayerTimes.js) takes
`(settings, date, zone)` and owns:

- **`location`** — `{ lat, lng, name }`, initialized from
  `localStorage["last-known-location"]`.
- **`permissionStatus`** — `"prompt" | "granted" | "denied"`. Drives whether
  `App` shows the location request screen or the clock.
- The **TanStack Query** that fetches a full month of prayer times from Aladhan
  (see [External APIs](./external-apis.md)), plus the neighbouring month when the
  displayed day is close to a month edge.
- **`schedule`** and **`timeline`** — the fetched days turned into absolute
  instants (see [Time model](#time-model)). `prayerTimes` (today's `HH:MM`
  strings, in the clock's zone) and `hijriDate` are derived from them.

The hook exposes `requestLocation` (browser geolocation), `setManualLocation`
(from city search), `resetLocation`, and `refresh` (refetch).

## Time model

Time is kept in one representation end to end: an **instant** (epoch ms) plus a
**zone**. Nothing shifts a `Date` to fake another zone.

- A zone is either `{ type: "system" }` (the browser's own zone) or
  `{ type: "fixed", minutes }` (a UTC offset). Fixed zones ignore the browser's
  tz database, which matters when it is stale (e.g. Morocco's move to UTC+0
  reaching browsers late).
- [zonedTime.js](../src/utils/zonedTime.js) converts between instants and wall
  fields (`toWall`, `toEpoch`) and formats wall fields for display.
- [prayerSchedule.js](../src/utils/prayerSchedule.js) turns each Aladhan day into
  instants. Every time string is parsed with its own `(+00)`-style offset, and
  the night markers (Midnight, last third) roll to the following date when they
  fall past midnight. `prayersOnDay` then picks, per prayer, the instant whose
  wall date in the displayed zone is the displayed day — so with a large offset
  a wrapped prayer comes from its real API day.
- [timeMath.js](../src/utils/timeMath.js) works on the flat, sorted `timeline` of
  instants: the countdown is `next prayer instant − nowMs`, independent of the
  zone shown.

The zone shown is the manual UTC offset when set, otherwise the browser's; prayer
times are always moved into it (see [Configuration](./configuration.md#time-zone)).

## Persistence

Three independent `localStorage` keys:

| Key                         | Owner                | Contents                                            |
| :-------------------------- | :------------------- | :-------------------------------------------------- |
| `heritage-settings`         | `ClockContext`       | The full settings object.                           |
| `last-known-location`       | `usePrayerTimes`     | `{ lat, lng, name }`.                               |
| `REACT_QUERY_OFFLINE_CACHE` | `persistQueryClient` | The serialized query cache (fetched prayer months). |

Because the query cache is persisted and prayer data has a 24-hour `staleTime`,
the app renders instantly and works **fully offline** after the first successful
fetch for a given month and location.

## Offline & freshness strategy

- **Monthly fetches, not daily.** One Aladhan call returns the whole month, so
  navigating days never refetches.
- **`staleTime: 24h`** on the prayer query (and 1h default for everything else,
  set in [main.jsx](../src/main.jsx)).
- **Prefetch.** After the 20th of the month, `usePrayerTimes` prefetches next
  month so the rollover is seamless. Within two days of a month edge the
  neighbouring month is also loaded, so the countdown, wrapped prayers and the
  Hijri offset can read across the boundary.
- **Workbox precache.** `vite-plugin-pwa` precaches the JS/CSS/HTML/icons so the
  shell loads with no network.

## PWA & extension packaging

- **PWA:** configured in [vite.config.js](../vite.config.js) — `registerType:
"autoUpdate"`, a web manifest, and Workbox `globPatterns` covering the build
  output. `base` is `/IslamicClock/` for GitHub Pages.
- **Extensions:** [scripts/build-extension.sh](../scripts/build-extension.sh)
  rebuilds with `--base ./` (relative paths, required for the extension origin),
  then writes a Manifest V3 `manifest.json` for Chrome and Firefox that overrides
  `newtab`. Both declare **zero permissions**; Firefox additionally declares
  `data_collection_permissions: none`. See [Development](./development.md) for the
  build commands and [Firefox Signing](./firefox-signing.md) for AMO.

## Project layout

```text
src/
├── main.jsx                  App bootstrap: providers, persistence, error boundary
├── App.jsx                   Layout + routing between location screen and clock
├── index.css                 Tailwind v4 @theme tokens + heritage-* utility classes
├── context/
│   └── ClockContext.jsx      Settings + clock state provider
├── hooks/
│   ├── useClock.js           Context accessor (throws if outside provider)
│   ├── useZonedClock.js      1s tick → zone, wall clock, civil date
│   └── usePrayerTimes.js     Location + Aladhan monthly query + schedule
├── components/
│   ├── AnalogClock.jsx       The astronomical dial (SVG)
│   ├── DigitalClock.jsx      24h time + 5 prayer cards
│   ├── NextPrayerCard.jsx    Next prayer + countdown
│   ├── DateDisplay.jsx       Hijri + Gregorian dates
│   ├── SettingsPanel.jsx     Slide-in settings drawer
│   ├── LocationRequest.jsx   Geolocation prompt + city search
│   ├── ConfirmationModal.jsx Reusable confirm dialog (Framer Motion)
│   ├── ErrorBoundary.jsx     Top-level crash guard
│   ├── common/HoverTooltip.jsx
│   └── icons/GitHubIcon.jsx
└── utils/
    ├── zonedTime.js          Instant ↔ wall-clock fields for a zone (+ tests)
    ├── utcOffsets.js         Selectable UTC offsets, settings → zone (+ tests)
    ├── prayerSchedule.js     Aladhan days → prayer instants, per-day picking (+ tests)
    ├── timeMath.js           Prayer→angle math, countdown, grace period
    ├── timeMath.test.js      Tests for the above (node --test)
    ├── numberUtils.js        Western↔Arabic numeral localization
    └── translations.js       en/ar strings + calculation-method labels
```

See [Components](./components.md) for a per-file breakdown and
[Prayer Dial](./prayer-dial.md) for the math in `timeMath.js`.
