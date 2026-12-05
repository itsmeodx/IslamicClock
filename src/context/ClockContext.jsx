import { createContext, useState, useEffect, useCallback } from "react";
import { usePrayerTimes } from "../hooks/usePrayerTimes";
import { useZonedClock } from "../hooks/useZonedClock";
import { parseSettings } from "../utils/settingsStorage";

// eslint-disable-next-line react-refresh/only-export-components
export const ClockContext = createContext();

export function ClockProvider({ children }) {
  const [settings, setSettings] = useState(() =>
    parseSettings(localStorage.getItem("heritage-settings")),
  );

  const { zone, wall, date, nowMs } = useZonedClock(settings);

  const {
    prayerTimes,
    timeline,
    hijriDate,
    locationName,
    coords,
    error,
    permissionStatus,
    requestLocation,
    resetLocation,
    setManualLocation,
    refresh,
    loading,
  } = usePrayerTimes(settings, date, zone);

  useEffect(() => {
    localStorage.setItem("heritage-settings", JSON.stringify(settings));
  }, [settings]);

  const updateSettings = useCallback((newSettings) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  }, []);

  const resetSettings = useCallback(() => {
    localStorage.clear();
    window.location.reload();
  }, []);

  const value = {
    settings,
    updateSettings,
    zone,
    wall,
    nowMs,
    prayerTimes,
    timeline,
    hijriDate,
    locationName,
    coords,
    error,
    permissionStatus,
    requestLocation,
    resetLocation,
    setManualLocation,
    refresh,
    loading,
    setSettings, // For backward compatibility
    resetSettings,
  };

  return (
    <ClockContext.Provider value={value}>{children}</ClockContext.Provider>
  );
}
