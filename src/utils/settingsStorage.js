export const DEFAULT_SETTINGS = {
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

const VALID_LANGUAGES = new Set(["ar", "en"]);
const VALID_CLOCK_MODES = new Set(["analog", "digital"]);

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Safely parses stored settings JSON and merges with defaults so corrupted,
 * non-object, or partial/legacy payloads never crash the app.
 */
export function parseSettings(raw) {
  if (typeof raw !== "string" || !raw) {
    return {
      ...DEFAULT_SETTINGS,
      prayerOffsets: { ...DEFAULT_SETTINGS.prayerOffsets },
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      prayerOffsets: { ...DEFAULT_SETTINGS.prayerOffsets },
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ...DEFAULT_SETTINGS,
      prayerOffsets: { ...DEFAULT_SETTINGS.prayerOffsets },
    };
  }

  const merged = {
    ...DEFAULT_SETTINGS,
    ...parsed,
    prayerOffsets: {
      ...DEFAULT_SETTINGS.prayerOffsets,
      ...(isPlainObject(parsed.prayerOffsets) ? parsed.prayerOffsets : {}),
    },
  };

  if (!VALID_LANGUAGES.has(merged.language)) {
    merged.language = DEFAULT_SETTINGS.language;
  }
  if (!VALID_CLOCK_MODES.has(merged.clockMode)) {
    merged.clockMode = DEFAULT_SETTINGS.clockMode;
  }

  return merged;
}
