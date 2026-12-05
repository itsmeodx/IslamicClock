import { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Settings, ChevronDown, Check, MapPin, RefreshCw } from "lucide-react";
import { translations } from "../utils/translations";
import { MAX_HIJRI_OFFSET } from "../utils/hijriWindow";
import {
  UTC_OFFSETS,
  formatUtcOffset,
  isValidUtcOffset,
  nearestUtcOffset,
} from "../utils/utcOffsets";
import { SYSTEM_ZONE, offsetAt } from "../utils/zonedTime";
import { useClock } from "../hooks/useClock";
import ConfirmationModal from "./ConfirmationModal";
import Stepper from "./common/Stepper";
import SettingLabel from "./common/SettingLabel";

const TIMEZONE_OPTIONS = UTC_OFFSETS.map((minutes) => ({
  value: minutes,
  label: formatUtcOffset(minutes),
  dir: "ltr",
}));

function CustomSelect({ label, hint, value, options, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Instant scroll into view when opening (no smooth animation on mobile)
  useEffect(() => {
    if (isOpen && dropdownRef.current) {
      dropdownRef.current.scrollIntoView({ block: "nearest" });
      // Center the selected option (offsets: the open animation scales rects)
      const list = dropdownRef.current;
      const selected = list.querySelector("[data-selected]");
      if (selected) {
        const top =
          selected.offsetTop + (selected.offsetParent?.offsetTop ?? 0);
        list.scrollTop = top - (list.clientHeight - selected.offsetHeight) / 2;
      }
    }
  }, [isOpen]);

  const selectedOption =
    options.find((opt) => opt.value === value) || options[0];

  return (
    <div
      className={`space-y-3 relative ${isOpen ? "z-50" : "z-10"}`}
      ref={containerRef}
    >
      {label && <SettingLabel hint={hint}>{label}</SettingLabel>}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="heritage-input w-full flex items-center justify-between group active:scale-[0.98] transition-all"
        >
          <span
            dir={selectedOption.dir}
            className="truncate pr-4 text-white font-medium"
          >
            {selectedOption.label}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-heritage-amber transition-transform duration-300 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={dropdownRef}
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full mt-2 w-full max-h-64 bg-slate-950/94 border border-white/20 rounded-xl shadow-2xl z-100 overflow-y-auto custom-scrollbar backdrop-blur-3xl overflow-hidden"
              style={{ transform: "translateZ(0)" }}
            >
              <div className="geometric-bg opacity-10" />
              <div className="p-1 relative z-10">
                {options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    data-selected={opt.value === value ? "" : undefined}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-lg text-sm transition-all duration-200 ${
                      opt.value === value
                        ? "bg-heritage-amber/20 text-white font-bold"
                        : "text-white/60 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span dir={opt.dir} className="truncate">
                      {opt.label}
                    </span>
                    {opt.value === value && (
                      <Check className="w-4 h-4 text-heritage-gold" />
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function TimeZoneSetting({ t, settings, zone, onUpdate }) {
  const manual = zone.type === "fixed";

  const toggle = () => {
    if (manual) return onUpdate({ ...settings, clockOffsetEnabled: false });
    // First time: browser offset; afterwards the last pick.
    const start = isValidUtcOffset(settings.clockOffset)
      ? settings.clockOffset
      : nearestUtcOffset(offsetAt(SYSTEM_ZONE, Date.now()));
    onUpdate({ ...settings, clockOffsetEnabled: true, clockOffset: start });
  };

  return (
    <div className="space-y-3">
      <SettingLabel hint={t.timezoneHint}>{t.timezone}</SettingLabel>
      <button
        type="button"
        role="switch"
        aria-checked={manual}
        onClick={toggle}
        className="w-full flex items-center justify-between gap-3 px-1 py-2 text-sm text-white/90 cursor-pointer"
      >
        <span>{t.timezoneManual}</span>
        <span
          dir="ltr"
          aria-hidden="true"
          className={`relative w-10 h-5 shrink-0 rounded-full transition-colors ${manual ? "bg-heritage-amber" : "bg-white/20"}`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${manual ? "translate-x-5" : ""}`}
          />
        </span>
      </button>
      {manual && (
        <CustomSelect
          value={settings.clockOffset}
          options={TIMEZONE_OPTIONS}
          onChange={(val) => onUpdate({ ...settings, clockOffset: val })}
        />
      )}
    </div>
  );
}

export default function SettingsPanel({ isOpen, onClose }) {
  const {
    settings,
    zone,
    setSettings,
    refresh,
    isFetching,
    resetSettings,
    locationName,
    coords,
    resetLocation,
  } = useClock();
  const onUpdate = setSettings;
  const onRefresh = refresh;
  const onReset = resetSettings;

  const t = translations[settings.language];
  const [isOffsetsExpanded, setIsOffsetsExpanded] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'resetAll' | 'resetLocation' }
  const [refreshState, setRefreshState] = useState("idle"); // "idle" | "refreshing" | "done"
  const refreshTimerRef = useRef(null);

  useEffect(() => {
    return () => clearTimeout(refreshTimerRef.current);
  }, []);

  const handleRefresh = async () => {
    clearTimeout(refreshTimerRef.current);
    setRefreshState("refreshing");
    const minSpin = new Promise((resolve) => {
      refreshTimerRef.current = setTimeout(resolve, 600);
    });
    try {
      await Promise.all([onRefresh(), minSpin]);
      setRefreshState("done");
      refreshTimerRef.current = setTimeout(() => setRefreshState("idle"), 1500);
    } catch {
      setRefreshState("idle");
    }
  };

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  const handleConfirm = () => {
    if (confirmAction.type === "resetAll") {
      onReset(); // calls resetSettings
    } else {
      resetLocation();
      onClose();
    }
    setConfirmAction(null);
  };

  const handleChange = (key, value) => {
    onUpdate({ ...settings, [key]: value });
  };

  const handleOffsetChange = (prayer, value) => {
    let numValue = parseInt(value) || 0;
    // Enforce a sensible limit of +/- 60 minutes
    numValue = Math.max(-60, Math.min(60, numValue));

    onUpdate({
      ...settings,
      prayerOffsets: {
        ...settings.prayerOffsets,
        [prayer]: numValue,
      },
    });
  };

  // Prepare options
  const calcMethodOptions = t.calculationMethods;

  const hijriOffset = settings.hijriOffset || 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/10 z-40 cursor-default"
          />

          <motion.div
            initial={{ x: settings.language === "ar" ? "-100%" : "100%" }}
            animate={{ x: 0 }}
            exit={{ x: settings.language === "ar" ? "-100%" : "100%" }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className={`fixed ${settings.language === "ar" ? "left-0" : "right-0"} top-0 h-full w-full max-w-sm bg-slate-950/40 backdrop-blur-3xl z-50 border-heritage-gold/30 flex flex-col overflow-hidden ${settings.language === "ar" ? "border-r-2 shadow-[20px_0_60px_rgba(0,0,0,0.5)]" : "border-l-2 shadow-[-20px_0_60px_rgba(0,0,0,0.5)]"}`}
            dir={settings.language === "ar" ? "rtl" : "ltr"}
            style={{ transform: "translateZ(0)" }}
          >
            <div className="geometric-bg opacity-5" />

            {/* 1. FIXED HEADER */}
            <div className="flex justify-between items-center p-6 border-b border-white/10 z-10">
              <h2 className="text-2xl font-bold flex items-center gap-3 text-white">
                <Settings className="w-8 h-8 text-heritage-amber" />
                {t.settings}
              </h2>
              <button
                onClick={onClose}
                className="text-white/40 hover:text-white transition-colors text-3xl leading-none"
              >
                ×
              </button>
            </div>

            {/* 2. SCROLLABLE BODY */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 relative z-10 custom-scrollbar">
              {/* Location Management */}
              <div className="space-y-3">
                <label className="block text-xs text-heritage-amber uppercase font-bold tracking-widest px-1 mb-2">
                  {t.locationName}
                </label>
                <div className="p-4 bg-white/5 border border-white/10 rounded-xl space-y-4">
                  <div className="flex items-center gap-3">
                    <MapPin className="w-5 h-5 text-heritage-amber" />
                    <div>
                      <p className="text-sm font-bold text-white leading-tight">
                        {locationName || "..."}
                      </p>
                      <p className="text-[10px] text-white/40 uppercase tracking-widest mt-0.5">
                        {coords.lat && coords.lng
                          ? `${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)}`
                          : t.manualSearch}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirmAction({ type: "resetLocation" })}
                    className="w-full py-2.5 px-4 rounded-lg bg-white/5 hover:bg-red-500/10 border border-white/10 hover:border-red-500/30 text-white/80 hover:text-red-400 transition-all text-xs font-bold uppercase tracking-widest"
                  >
                    {t.resetLocation}
                  </button>
                </div>
              </div>

              {/* Language */}
              <div className="space-y-3">
                <SettingLabel>{t.language}</SettingLabel>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handleChange("language", "en")}
                    className={`py-2 px-3 rounded-lg border-2 transition-all font-bold text-sm ${settings.language === "en" ? "bg-heritage-amber/20 border-heritage-amber text-white shadow-[0_0_15px_rgba(255,159,28,0.2)]" : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"}`}
                  >
                    English
                  </button>
                  <button
                    onClick={() => handleChange("language", "ar")}
                    className={`py-2 px-3 rounded-lg border-2 font-main transition-all text-sm ${settings.language === "ar" ? "bg-heritage-amber/20 border-heritage-amber text-white shadow-[0_0_15px_rgba(255,159,28,0.2)]" : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"}`}
                  >
                    العربية
                  </button>
                </div>
              </div>

              {/* Clock Mode */}
              <div className="space-y-3">
                <SettingLabel>{t.clockMode}</SettingLabel>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handleChange("clockMode", "analog")}
                    className={`py-2 px-3 rounded-lg border-2 transition-all font-bold text-sm ${settings.clockMode === "analog" ? "bg-heritage-amber/20 border-heritage-amber text-white shadow-[0_0_15px_rgba(255,159,28,0.2)]" : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"}`}
                  >
                    {t.analog}
                  </button>
                  <button
                    onClick={() => handleChange("clockMode", "digital")}
                    className={`py-2 px-3 rounded-lg border-2 transition-all font-bold text-sm ${settings.clockMode === "digital" ? "bg-heritage-amber/20 border-heritage-amber text-white shadow-[0_0_15px_rgba(255,159,28,0.2)]" : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"}`}
                  >
                    {t.digital}
                  </button>
                </div>
              </div>

              {/* Custom Dropdowns */}
              <CustomSelect
                label={t.calculationMethod}
                hint={t.calculationMethodHint}
                value={settings.calculationMethod}
                options={calcMethodOptions}
                onChange={(val) => handleChange("calculationMethod", val)}
              />

              <TimeZoneSetting
                t={t}
                settings={settings}
                zone={zone}
                onUpdate={onUpdate}
              />

              {/* Prayer Settings Accordion */}
              <div className="space-y-3">
                <SettingLabel hint={t.prayerTimeAdjustmentsHint}>
                  {t.prayerTimeAdjustments}
                </SettingLabel>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsOffsetsExpanded(!isOffsetsExpanded)}
                    className="heritage-input w-full flex items-center justify-between group active:scale-[0.98] transition-all"
                  >
                    <span className="truncate pr-4 text-white font-medium">
                      {isOffsetsExpanded ? t.hide : t.show}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-heritage-amber transition-transform duration-500 ${isOffsetsExpanded ? "rotate-180" : ""}`}
                    />
                  </button>

                  <AnimatePresence>
                    {isOffsetsExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                        className="overflow-hidden"
                        style={{ transform: "translateZ(0)" }}
                      >
                        <div className="pt-4 grid grid-cols-2 gap-3">
                          {Object.keys(settings.prayerOffsets).map((p) => (
                            <div key={p} className="flex flex-col gap-1.5">
                              <label className="text-[10px] text-heritage-amber/60 uppercase font-bold tracking-widest px-1">
                                {t.prayers[p]}
                              </label>
                              <input
                                type="number"
                                min="-60"
                                max="60"
                                value={settings.prayerOffsets[p]}
                                onChange={(e) =>
                                  handleOffsetChange(p, e.target.value)
                                }
                                className="heritage-input py-2.5! px-3! text-center font-bold text-sm bg-white/5 border-white/10 focus:border-heritage-amber/50"
                              />
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Hijri Date Adjustment */}
              <Stepper
                label={t.hijriOffset}
                hint={t.hijriOffsetHint}
                value={hijriOffset}
                min={-MAX_HIJRI_OFFSET}
                max={MAX_HIJRI_OFFSET}
                unit={t.daysUnit}
                offLabel={t.hijriOffsetOff}
                ariaLabel={t.hijriOffset}
                onChange={(val) => handleChange("hijriOffset", val)}
              />
            </div>

            {/* 3. FIXED FOOTER */}
            <div className="p-6 border-t border-white/10 flex flex-row gap-3 relative z-10">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isFetching || refreshState === "refreshing"}
                className="flex-1 py-3 px-4 rounded-lg font-bold bg-heritage-amber text-heritage-indigo hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-heritage-amber/20 text-sm uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-60 disabled:pointer-events-none"
              >
                {(isFetching || refreshState === "refreshing") && (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                )}
                {refreshState === "done" && !isFetching && (
                  <Check className="w-4 h-4" />
                )}
                {isFetching || refreshState === "refreshing"
                  ? t.refreshing
                  : refreshState === "done"
                    ? t.refreshed
                    : t.refresh}
              </button>
              <button
                onClick={() => setConfirmAction({ type: "resetAll" })}
                className="flex-1 py-3 px-4 rounded-lg font-bold bg-white/10 text-white hover:bg-white/20 active:scale-95 transition-all text-sm uppercase tracking-wider"
              >
                {t.reset}
              </button>
            </div>

            {/* Confirmation Overlay */}
            <ConfirmationModal
              isOpen={!!confirmAction}
              onClose={() => setConfirmAction(null)}
              onConfirm={handleConfirm}
              isArabic={settings.language === "ar"}
              title={
                confirmAction?.type === "resetAll" ? t.reset : t.resetLocation
              }
              message={
                confirmAction?.type === "resetAll"
                  ? t.confirmReset
                  : t.confirmResetLocation
              }
              confirmText={
                confirmAction?.type === "resetAll" ? t.reset : t.resetLocation
              }
              cancelText={t.hide}
            />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
