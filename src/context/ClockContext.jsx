import { createContext, useState, useEffect, useCallback } from "react";
import { usePrayerTimes } from "../hooks/usePrayerTimes";
import { useZonedClock } from "../hooks/useZonedClock";

// eslint-disable-next-line react-refresh/only-export-components
export const ClockContext = createContext();

export function ClockProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem("heritage-settings");
    return saved
      ? JSON.parse(saved)
      : {
          language: "ar",
          calculationMethod: 21,
          clockOffsetEnabled: false,
          clockOffset: null,
          hijriOffset: 0,
          prayerOffsets: {
            Fajr: 0,
            Sunrise: 0,
            Dhuhr: 0,
            Asr: 0,
            Maghrib: 0,
            Isha: 0,
          },
          clockMode: "analog",
        };
  });

  const { zone, wall, date, nowMs } = useZonedClock(settings);

  const {
    prayerTimes,
    timeline,
    hijriDate,
    locationName,
    coords,
    error,
    permissionStatus,
    isLocating,
    locationError,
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
    isLocating,
    locationError,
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
