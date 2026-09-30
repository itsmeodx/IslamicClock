import { useEffect, useMemo, useState } from "react";
import { civilDate, toWall } from "../utils/zonedTime";
import { zoneFromSettings } from "../utils/utcOffsets";

// The app's single clock, read in the zone the settings select.
export function useZonedClock(settings) {
  const { clockOffsetEnabled, clockOffset } = settings;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const zone = useMemo(
    () => zoneFromSettings({ clockOffsetEnabled, clockOffset }),
    [clockOffsetEnabled, clockOffset],
  );

  const wall = toWall(nowMs, zone);

  // Stable between ticks so date-keyed memos and queries don't churn.
  const { year, month, day } = wall;
  const date = useMemo(
    () => civilDate({ year, month, day }),
    [year, month, day],
  );

  return { zone, wall, date, nowMs };
}
