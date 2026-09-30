# Configuration

All user settings live in one object, persisted to `localStorage["heritage-settings"]`
and edited through the [SettingsPanel](../src/components/SettingsPanel.jsx). The
defaults are defined in [ClockContext.jsx](../src/context/ClockContext.jsx):

```js
{
  language: "ar",            // "ar" | "en"
  calculationMethod: 21,     // Aladhan method id (21 = Morocco)
  clockOffsetEnabled: false, // true = use clockOffset instead of the browser's zone
  clockOffset: null,         // minutes from UTC, e.g. 330; null until first set
  hijriOffset: 0,            // days:  -2 … +2
  prayerOffsets: {           // minutes per prayer, -60 … +60
    Fajr: 0, Sunrise: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0,
  },
  clockMode: "analog",       // "analog" | "digital"
}
```

## Settings reference

| Setting             | Values                        | Effect                                                                                                                                                   |
| :------------------ | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language`          | `ar`, `en`                    | Selects the [translations](../src/utils/translations.js) bundle, sets page `dir` (RTL for Arabic), and switches numerals to Arabic-Indic in Arabic mode. |
| `clockMode`         | `analog`, `digital`           | Chooses the [dial](./prayer-dial.md) or the [digital display](../src/components/DigitalClock.jsx).                                                       |
| `calculationMethod` | Aladhan method id             | Which authority's angles are used to compute prayer times (see below).                                                                                   |
| `clockOffset`       | minutes from UTC              | Fixed UTC offset for the clock and prayer times, used while `clockOffsetEnabled` is on (see [Time zone](#time-zone)).                                    |
| `hijriOffset`       | `-2` … `+2`                   | Day shift on the Hijri date, for moon-sighting differences between regions.                                                                              |
| `prayerOffsets`     | `-60` … `+60` min, per prayer | Fine-tunes each prayer's time. Sent to Aladhan as the `tune` parameter.                                                                                  |

## How offsets are applied

The three offset types are applied at different stages:

- **`prayerOffsets`** are pushed _up to the API_. They are assembled into
  Aladhan's `tune` parameter in [usePrayerTimes.js](../src/hooks/usePrayerTimes.js)
  in this fixed order:

  ```text
  tune = Imsak,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Sunset,Isha,Midnight
       =   0  ,Fajr,Sunrise,Dhuhr,Asr,Maghrib,  0   ,Isha,  0
  ```

  Only the six configurable prayers carry values; the rest are `0`. Because the
  `tune` string is part of the query key, changing an offset transparently fetches
  a freshly-tuned month.

- **The time zone** is applied _after_ fetching, when the prayer instants are
  formatted for display. It does not change the API request.

- **`hijriOffset`** is applied _after_ fetching to the Hijri day number only
  (`adjustHijriDate`), zero-padded back to two digits.

## Time zone

By default the clock shows the **browser's** time. The "Time Zone" section of the
settings panel has a **Set manually** switch; when it is on, a picker chooses a
fixed UTC offset and the clock uses that instead. It exists for browsers whose
time-zone data is out of date (for example, showing `GMT+0100` for Morocco after
it moved to UTC+0), which would otherwise make the clock disagree with the API.

- The picker lists 38 fixed offsets, `UTC−12:00` … `UTC+14:00` (including the
  half- and quarter-hour ones), not city or IANA zones. Defined in
  [utcOffsets.js](../src/utils/utcOffsets.js).
- The first time the switch is turned on, it starts at the browser's current
  offset (snapped to the nearest listed one). After that it remembers the last
  pick, even while the switch is off.
- The saved offset is checked on load; a value that is not in the list falls back
  to the browser's zone. Settings saved before this existed (`dstOffset`) are
  ignored.
- **Prayer times are always moved into the clock's zone**, manual or not. Aladhan
  returns times in the location's own zone, so a clock in another zone shows the
  same instants as its own wall time, and a prayer that lands on the previous or
  next date there is taken from that API day.

## Calculation methods

The method id is the Aladhan `method` query parameter. The human-readable labels
are defined per language in [translations.js](../src/utils/translations.js)
(`calculationMethods`). The ids the UI exposes, with the English labels as shipped:

|  id | Method                                        |
| --: | :-------------------------------------------- |
|   0 | Shia Ithna-Ashari, Leva Institute, Qum        |
|   1 | University of Islamic Sciences, Karachi       |
|   2 | Islamic Society of North America (ISNA)       |
|   3 | Muslim World League                           |
|   4 | Umm Al-Qura University, Makkah                |
|   5 | Egyptian General Authority of Survey          |
|   7 | Institute of Geophysics, University of Tehran |
|   8 | Gulf Region                                   |
|   9 | Kuwait                                        |
|  10 | Qatar                                         |
|  11 | Majlis Ugama Islam Singapura, Singapore       |
|  12 | Union Organization Islamic de France          |
|  13 | Diyanet İşleri Başkanlığı, Turkey             |
|  14 | Spiritual Administration of Muslims of Russia |
|  15 | Moonsighting Committee Worldwide              |
|  16 | Dubai (experimental)                          |
|  17 | Jabatan Kemajuan Islam Malaysia (JAKIM)       |
|  18 | Tunisia                                       |
|  19 | Algeria                                       |
|  20 | Kementerian Agama Republik Indonesia          |
|  21 | **Morocco** (default)                         |
|  22 | Comunidade Islamica de Lisboa                 |
|  23 | Ministry of Awqaf, Jordan                     |

> Method id `6` is not exposed in the UI. The canonical, always-current list of
> method ids is maintained by Aladhan; this table reflects the labels in
> `translations.js`. If Aladhan adds or renumbers methods, update that file.

## Resetting

- **Reset location** (`resetLocation`) clears `last-known-location` and returns to
  the location-request screen, keeping other settings.
- **Reset** (`resetSettings`) clears **all** `localStorage` and reloads, restoring
  every default above.
