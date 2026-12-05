import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, parseSettings } from "./settingsStorage.js";

describe("parseSettings", () => {
  it("returns defaults when raw is null or empty", () => {
    assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
    assert.deepEqual(parseSettings(""), DEFAULT_SETTINGS);
  });

  it("returns defaults when JSON is malformed", () => {
    assert.deepEqual(parseSettings("{broken"), DEFAULT_SETTINGS);
  });

  it("returns defaults when parsed JSON is not a plain object", () => {
    assert.deepEqual(parseSettings("null"), DEFAULT_SETTINGS);
    assert.deepEqual(parseSettings("[]"), DEFAULT_SETTINGS);
    assert.deepEqual(parseSettings("123"), DEFAULT_SETTINGS);
    assert.deepEqual(parseSettings('"hello"'), DEFAULT_SETTINGS);
  });

  it("fills missing fields when stored settings are partial", () => {
    const result = parseSettings(
      JSON.stringify({ language: "en", prayerOffsets: { Fajr: -5 } }),
    );
    assert.equal(result.language, "en");
    assert.equal(result.calculationMethod, DEFAULT_SETTINGS.calculationMethod);
    assert.deepEqual(result.prayerOffsets, {
      ...DEFAULT_SETTINGS.prayerOffsets,
      Fajr: -5,
    });
  });

  it("falls back to defaults for unsupported language, clockMode, or non-object prayerOffsets", () => {
    const result = parseSettings(
      JSON.stringify({
        language: "xx",
        clockMode: "invalid",
        prayerOffsets: null,
      }),
    );
    assert.equal(result.language, DEFAULT_SETTINGS.language);
    assert.equal(result.clockMode, DEFAULT_SETTINGS.clockMode);
    assert.deepEqual(result.prayerOffsets, DEFAULT_SETTINGS.prayerOffsets);
  });
});
