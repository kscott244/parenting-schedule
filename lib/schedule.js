export const SCHEDULE_START  = '2026-03-27';
export const START_PARENT    = 'b'; // Mom
export const CYCLE_START_DOW = 5;   // Friday
export const FIRST_MONTH     = 3;
export const FIRST_YEAR      = 2026;
export const JUDGMENT_DATE   = '2026-08-12';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// Historical pre-judgment exception (before Aug 12, 2026 decree)
export const EXCEPTIONS = {
  '2026-04-05':
    "Easter Sunday — Mom picks kids up from Dad's home in the morning. Mom drops kids back to Dad at 2PM. Not at daycare.",
};

// Standard US (NY/CT) calendar dates for Holi & Diwali (2026–2035),
// pre-populated as Mom's holiday and editable in the app when Mom gives 30 days' notice.
export const DEFAULT_HOLI_DIWALI = {
  2026: { diwali: '2026-11-08' }, // Post-Aug 12 judgment
  2027: { holi: '2027-03-22', diwali: '2027-10-28' },
  2028: { holi: '2028-03-11', diwali: '2028-10-17' },
  2029: { holi: '2029-02-28', diwali: '2029-11-05' },
  2030: { holi: '2030-03-19', diwali: '2030-10-26' },
  2031: { holi: '2031-03-09', diwali: '2031-10-14' },
  2032: { holi: '2032-03-27', diwali: '2032-11-02' },
  2033: { holi: '2033-03-16', diwali: '2033-10-22' },
  2034: { holi: '2034-03-05', diwali: '2034-11-10' },
  2035: { holi: '2035-03-24', diwali: '2035-10-30' },
};

const DAY_MS = 86400000;
const [START_YR, START_MO, START_DAY] = SCHEDULE_START.split('-').map(Number);
const START_UTC = Date.UTC(START_YR, START_MO - 1, START_DAY);
const DAYS_BACK = (new Date(START_UTC).getUTCDay() - CYCLE_START_DOW + 7) % 7;
const ANCHOR_UTC = START_UTC - DAYS_BACK * DAY_MS;
const CYCLE_OWNER = DAYS_BACK <= 2
  ? START_PARENT
  : DAYS_BACK <= 4
    ? (START_PARENT === 'a' ? 'b' : 'a')
    : START_PARENT;

export function otherParent(p) {
  return p === 'a' ? 'b' : 'a';
}

export function parentName(p) {
  return p === 'a' ? 'Dad' : 'Mom';
}

export function isoFromParts(yr, mo, day) {
  return `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isoFromUTC(utc) {
  const d = new Date(utc);
  return isoFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function utcFromIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function monthToIndex(yr, mo) {
  return yr * 12 + (mo - 1);
}

export function indexToMonth(index) {
  return { yr: Math.floor(index / 12), mo: (index % 12) + 1 };
}

export const FIRST_MONTH_INDEX = monthToIndex(FIRST_YEAR, FIRST_MONTH);

export function getDefaultRange(yr, mo) {
  const start = Math.max(FIRST_MONTH_INDEX, monthToIndex(yr, mo));
  let end = start + 11;
  const endParts = indexToMonth(end);
  if (endParts.mo >= 9) {
    end = monthToIndex(endParts.yr, 12);
  }
  return { start, end };
}

export function formatMonthRange(startIdx, endIdx) {
  const s = indexToMonth(startIdx);
  const e = indexToMonth(endIdx);
  if (startIdx === endIdx) return `${SHORT_MONTHS[s.mo - 1]} ${s.yr}`;
  if (s.yr === e.yr) return `${SHORT_MONTHS[s.mo - 1]} – ${SHORT_MONTHS[e.mo - 1]} ${s.yr}`;
  return `${SHORT_MONTHS[s.mo - 1]} ${s.yr} – ${SHORT_MONTHS[e.mo - 1]} ${e.yr}`;
}

export function formatKeyDate(iso) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatFullDate(iso) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatTimestamp(isoTs) {
  if (!isoTs) return '';
  try {
    return new Date(isoTs).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return isoTs;
  }
}

function ownerAtIdx(idx, threeNight) {
  if (idx <= 2) return threeNight;
  if (idx <= 4) return otherParent(threeNight);
  return threeNight;
}

export function getRegularNightOwnerUTC(utc) {
  const i = Math.round((utc - ANCHOR_UTC) / DAY_MS);
  if (i < 0) return null;
  const idx = i % 7;
  const cycleNum = Math.floor(i / 7);
  const threeNight = cycleNum % 2 === 0 ? CYCLE_OWNER : otherParent(CYCLE_OWNER);
  return ownerAtIdx(idx, threeNight);
}

// Anonymous Gregorian algorithm for Easter Sunday
export function getEasterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoFromParts(year, mo, day);
}

export function nthWeekdayIso(year, month, dow, n) {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const offset = (dow - firstDow + 7) % 7;
  return isoFromParts(year, month, 1 + offset + (n - 1) * 7);
}

// Compute the Agreement p. 8 "no 3 weekends in a row" override for a given December holiday season (yr -> yr+1)
function getWinterP8Override(seasonYear) {
  if (seasonYear < 2026) return null;
  const p1 = seasonYear % 2 === 0 ? 'a' : 'b';
  const p2 = otherParent(p1);

  function xmasOwner(utc) {
    const d = new Date(utc);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    if (y === seasonYear && m === 12 && day >= 24) {
      if (day === 24) return p1;
      if (day >= 25 && day <= 28) return p2;
      return p1;
    }
    if (y === seasonYear + 1 && m === 1 && day === 1) {
      return p1;
    }
    return getRegularNightOwnerUTC(utc);
  }

  function weekendMajority(friUtc) {
    const f = xmasOwner(friUtc);
    const s = xmasOwner(friUtc + DAY_MS);
    const u = xmasOwner(friUtc + 2 * DAY_MS);
    const aCount = (f === 'a' ? 1 : 0) + (s === 'a' ? 1 : 0) + (u === 'a' ? 1 : 0);
    return aCount >= 2 ? 'a' : 'b';
  }

  const fridays = [];
  for (let off = 0; off <= 35; off++) {
    const utc = Date.UTC(seasonYear, 11, 10 + off);
    if (new Date(utc).getUTCDay() === 5) fridays.push(utc);
  }

  const owners = fridays.map(weekendMajority);
  for (let i = 2; i < fridays.length; i++) {
    if (owners[i - 2] === owners[i - 1] && owners[i - 1] === owners[i]) {
      const streakParent = owners[i];
      const overrideParent = otherParent(streakParent);
      return {
        friUtc: fridays[i],
        friIso: isoFromUTC(fridays[i]),
        satIso: isoFromUTC(fridays[i] + DAY_MS),
        sunIso: isoFromUTC(fridays[i] + 2 * DAY_MS),
        monIso: isoFromUTC(fridays[i] + 3 * DAY_MS),
        prev1Range: `${formatKeyDate(isoFromUTC(fridays[i - 2]))} – ${formatKeyDate(isoFromUTC(fridays[i - 2] + 2 * DAY_MS))}`,
        prev2Range: `${formatKeyDate(isoFromUTC(fridays[i - 1]))} – ${formatKeyDate(isoFromUTC(fridays[i - 1] + 2 * DAY_MS))}`,
        streakParent,
        overrideParent,
      };
    }
  }
  return null;
}

// Build a map of decree holiday overrides/annotations for a given year (and spillovers from previous December into Jan)
export function getYearHolidayMap(yr, customHolidays = {}) {
  const map = {};

  function setHol(iso, entry) {
    if (iso < JUDGMENT_DATE) return; // Agreement signed Aug 12, 2026
    map[iso] = entry;
  }

  // 1. Previous year's Winter Break spillover into Jan 1–2 (and p. 8 weekend override if applicable)
  if (yr >= 2027) {
    const prevYr = yr - 1;
    const p1 = prevYr % 2 === 0 ? 'a' : 'b';
    const p1Name = parentName(p1);
    const p8 = getWinterP8Override(prevYr);

    const jan1Iso = isoFromParts(yr, 1, 1);
    setHol(jan1Iso, {
      id: `newyear-${yr}`,
      badge: 'NEW YR',
      title: "New Year's Day (Winter Break)",
      owner: p1,
      detail: `${p1Name} (Dec 29 noon – ${
        p8 && p8.friIso === jan1Iso
          ? `Mon, Jan 4 morning per Agreement p. 8 "no 3 weekends in a row" rule`
          : 'return to daycare/school or Jan 2 at noon'
      }).`,
      keyGroup: p8 && p8.friIso === jan1Iso ? `p8-${yr}` : `winter-end-${yr}`,
    });

    const p8Dates = p8 ? [p8.friIso, p8.satIso, p8.sunIso] : [];

    if (p8) {
      const p8Name = parentName(p8.overrideParent);
      const streakName = parentName(p8.streakParent);
      for (const dIso of p8Dates) {
        if (!dIso.startsWith(`${yr}-`)) continue;
        const isNewYr = dIso === jan1Iso;
        setHol(dIso, {
          id: isNewYr ? `newyear-p8-${yr}` : `p8-wknd-${dIso}`,
          badge: isNewYr ? 'NEW YR' : 'P.8 WKND',
          title: isNewYr ? "New Year's Day + No-3-Weekends Rule" : 'No-3-Weekends Rule (Agreement p. 8)',
          owner: p8.overrideParent,
          detail: `${p8Name} has ${formatKeyDate(p8.friIso)} – ${formatKeyDate(p8.sunIso)} because ${streakName} had two weekends in a row (${p8.prev1Range} and ${p8.prev2Range}). Regular schedule resumes ${formatKeyDate(p8.monIso)} morning.`,
          keyGroup: `p8-${yr}`,
          keyDateLabel: `${formatKeyDate(p8.friIso)} – ${formatKeyDate(p8.sunIso)}`,
        });
      }
    }

    const jan2Iso = isoFromParts(yr, 1, 2);
    if (!p8Dates.includes(jan2Iso)) {
      // Check if Jan 2 has a handoff back to the other parent when Winter Break ends
      const jan2Utc = utcFromIso(jan2Iso);
      const regJan2 = getRegularNightOwnerUTC(jan2Utc);
      const jan2Dow = new Date(jan2Utc).getUTCDay();
      const isWeekend = jan2Dow === 0 || jan2Dow === 6;
      if (regJan2 && regJan2 !== p1) {
        setHol(jan2Iso, {
          id: `winter-resume-${yr}`,
          badge: 'RESUME',
          title: 'Winter Break Ends',
          owner: regJan2,
          detail: `${p1Name} → ${parentName(regJan2)} at ${
            isWeekend ? '12:00 PM noon (Market 32 midpoint)' : 'return to daycare/school or 12:00 PM noon, whichever comes first'
          }; Regular schedule resumes.`,
          keyGroup: `winter-resume-${yr}`,
        });
      }
    }
  }

  // 2. Easter Sunday (2027+; 2026-04-05 is preserved in EXCEPTIONS)
  if (yr >= 2027) {
    const easterIso = getEasterDate(yr);
    const owner = yr % 2 === 1 ? 'a' : 'b';
    const parity = yr % 2 === 1 ? 'Odd Year' : 'Even Year';
    setHol(easterIso, {
      id: `easter-${yr}`,
      badge: 'EASTER',
      title: `Easter Sunday (${parity})`,
      owner,
      detail: `${parentName(owner)} from 10:00 AM Sunday overnight to Monday morning at start of daycare/school (or 8:00 AM if closed). Non-daycare exchanges at Market 32, Bristol.`,
    });
  }

  // 3. Mother's Day (2nd Sunday of May, 2027+)
  if (yr >= 2027) {
    const momsIso = nthWeekdayIso(yr, 5, 0, 2);
    setHol(momsIso, {
      id: `mothers-day-${yr}`,
      badge: "MOM'S",
      title: "Mother's Day",
      owner: 'b',
      detail: "Mom every year from 10:00 AM Sunday overnight to Monday morning at start of daycare/school (or 8:00 AM if closed). Non-daycare exchanges at Market 32, Bristol.",
    });
  }

  // 4. Father's Day (3rd Sunday of June, 2027+)
  if (yr >= 2027) {
    const dadsIso = nthWeekdayIso(yr, 6, 0, 3);
    setHol(dadsIso, {
      id: `fathers-day-${yr}`,
      badge: "DAD'S",
      title: "Father's Day",
      owner: 'a',
      detail: "Dad every year from 10:00 AM Sunday overnight to Monday morning at start of daycare/school (or 8:00 AM if closed). Non-daycare exchanges at Market 32, Bristol.",
    });
  }

  // 5. Holi & Diwali (Mom 1 day each per year, subject to 30 days' notice — editable!)
  const defaults = DEFAULT_HOLI_DIWALI[yr] || {};
  for (const kind of ['holi', 'diwali']) {
    const key = `${yr}-${kind}`;
    const custom = customHolidays[key];
    const defaultDate = defaults[kind] || null;
    const activeDate = custom ? custom.date : defaultDate;
    if (!activeDate || activeDate < JUDGMENT_DATE) continue;

    const label = kind === 'holi' ? 'Holi' : 'Diwali';
    const badge = kind === 'holi' ? 'HOLI' : 'DIWALI';
    const dow = new Date(utcFromIso(activeDate)).getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    const isCustom = !!custom;

    setHol(activeDate, {
      id: `${kind}-${yr}`,
      badge,
      title: isCustom ? `${label} (Confirmed)` : `${label} (Est. — 30-day notice)`,
      owner: 'b',
      isTentative: !isCustom,
      customHoliday: custom ? { ...custom, kind, label, defaultDate } : null,
      detail: isCustom
        ? `Mom's ${label} holiday (${isWeekend ? 'noon to 8:00 AM next day' : 'pickup from daycare/school overnight to next morning, or noon if closed'}). Updated by ${custom.by}${custom.note ? ` — "${custom.note}"` : ''}.`
        : `Mom gets 1 day of ${label} each year (${isWeekend ? 'noon to 8:00 AM next day' : 'pickup from daycare/school overnight to next morning, or noon if closed'}). Pre-populated with standard US date; subject to Mom's 30-day notice (editable in app).`,
    });
  }

  // 6. Thanksgiving (4th Thursday of Nov) + Day After + Saturday 10:30 AM Resume
  if (yr >= 2026) {
    const tgIso = nthWeekdayIso(yr, 11, 4, 4);
    const tgUtc = utcFromIso(tgIso);
    const friIso = isoFromUTC(tgUtc + DAY_MS);
    const satIso = isoFromUTC(tgUtc + 2 * DAY_MS);
    const tgParent = yr % 2 === 0 ? 'b' : 'a';
    const friParent = otherParent(tgParent);
    const parity = yr % 2 === 0 ? 'Even Year' : 'Odd Year';

    setHol(tgIso, {
      id: `thanksgiving-${yr}`,
      badge: 'THXGIV',
      title: `Thanksgiving Day (${parity})`,
      owner: tgParent,
      detail: `${parentName(tgParent)} from 10:30 AM Thursday through 10:30 AM Friday (Market 32 midpoint).`,
    });
    setHol(friIso, {
      id: `thanksgiving-after-${yr}`,
      badge: 'DAY AFTER',
      title: 'Day After Thanksgiving',
      owner: friParent,
      detail: `${parentName(friParent)} from 10:30 AM Friday through 10:30 AM Saturday (Market 32 midpoint).`,
    });

    const satReg = getRegularNightOwnerUTC(tgUtc + 2 * DAY_MS);
    if (satReg && satReg !== friParent) {
      setHol(satIso, {
        id: `thanksgiving-resume-${yr}`,
        badge: 'RESUME',
        title: 'Regular Schedule Resumes (10:30 AM)',
        owner: satReg,
        detail: `${parentName(friParent)} → ${parentName(satReg)} at 10:30 AM Saturday (Market 32 midpoint); Regular weekend schedule resumes.`,
      });
    }
  }

  // 7. Christmas Eve / Christmas Day / Winter Break (Dec 24 – Dec 31)
  if (yr >= 2026) {
    const p1 = yr % 2 === 0 ? 'a' : 'b';
    const p2 = otherParent(p1);
    const parity = yr % 2 === 0 ? 'Even Year' : 'Odd Year';
    const p8Next = getWinterP8Override(yr);
    const nextJan1 = isoFromParts(yr + 1, 1, 1);
    const p1EndText = p8Next && p8Next.friIso === nextJan1
      ? `${formatKeyDate(p8Next.monIso)} morning (includes Jan 1–3 per Agreement p. 8 no-3-weekends rule)`
      : 'return to daycare/school or Jan 2 at noon';

    setHol(isoFromParts(yr, 12, 24), {
      id: `xmas-eve-${yr}`,
      badge: 'XMAS EVE',
      title: `Christmas Eve (${parity})`,
      owner: p1,
      detail: `${parentName(p1)} from Dec 24 at 12:00 PM noon to Dec 25 at 12:00 PM noon (Market 32 midpoint if no daycare).`,
    });
    setHol(isoFromParts(yr, 12, 25), {
      id: `xmas-day-${yr}`,
      badge: 'XMAS',
      title: `Christmas Day (${parity})`,
      owner: p2,
      detail: `${parentName(p1)} until 12:00 PM noon; ${parentName(p2)} from Dec 25 at 12:00 PM noon through Dec 29 at 12:00 PM noon (Market 32 midpoint).`,
    });
    for (const d of [26, 27, 28]) {
      setHol(isoFromParts(yr, 12, d), {
        id: `winter-p2-${yr}-${d}`,
        badge: 'WINTER',
        title: 'Winter Break',
        owner: p2,
        detail: `${parentName(p2)} (Dec 25 noon – Dec 29 noon).`,
        keyGroup: `winter-p2-${yr}`,
        keyDateLabel: `Dec 26 – Dec 28`,
      });
    }
    setHol(isoFromParts(yr, 12, 29), {
      id: `winter-switch-${yr}`,
      badge: 'WINTER',
      title: `Winter Break Switch (${parity})`,
      owner: p1,
      detail: `${parentName(p2)} until 12:00 PM noon; ${parentName(p1)} from Dec 29 at 12:00 PM noon until ${p1EndText} (Market 32 midpoint).`,
    });
    for (const d of [30, 31]) {
      setHol(isoFromParts(yr, 12, d), {
        id: `winter-p1-${yr}-${d}`,
        badge: 'WINTER',
        title: 'Winter Break',
        owner: p1,
        detail: `${parentName(p1)} (Dec 29 noon – ${p1EndText}).`,
        keyGroup: `winter-p1-${yr}`,
        keyDateLabel: `Dec 30 – Dec 31`,
      });
    }
  }

  return map;
}

// Compute decree night owner for any UTC date, accounting for holidays
function getDecreeNightOwnerUTC(utc, holidayCache, customHolidays) {
  const i = Math.round((utc - ANCHOR_UTC) / DAY_MS);
  if (i < 0) return null;
  const d = new Date(utc);
  const yr = d.getUTCFullYear();
  if (!holidayCache[yr]) {
    holidayCache[yr] = getYearHolidayMap(yr, customHolidays);
  }
  const iso = isoFromUTC(utc);
  const hol = holidayCache[yr][iso];
  if (hol && hol.owner) return hol.owner;
  return getRegularNightOwnerUTC(utc);
}

export function describeSchedule(owner, dropper, exception) {
  if (exception) return 'Exception';
  if (!owner) return 'Not scheduled';
  if (!dropper || dropper === owner) {
    return `${parentName(owner)} full day`;
  }
  return `${parentName(dropper)} drops / ${parentName(owner)} picks up`;
}

export function getDecreeDayInfo(yr, mo, day, customHolidays = {}, holidayCache = {}) {
  const utc = Date.UTC(yr, mo - 1, day);
  const i = Math.round((utc - ANCHOR_UTC) / DAY_MS);
  if (i < 0) return null;

  if (!holidayCache[yr]) {
    holidayCache[yr] = getYearHolidayMap(yr, customHolidays);
  }
  const iso = isoFromParts(yr, mo, day);
  const hol = holidayCache[yr][iso] || null;
  const exception = EXCEPTIONS[iso] || null;

  const owner = hol && hol.owner ? hol.owner : getRegularNightOwnerUTC(utc);
  const prevOwner = i === 0
    ? otherParent(owner) // March 27, 2026 starts with Dad dropping / Mom picking up
    : getDecreeNightOwnerUTC(utc - DAY_MS, holidayCache, customHolidays);

  const dropper = prevOwner && prevOwner !== owner ? prevOwner : null;

  // Check if yesterday was a single-day holiday (Holi/Diwali) causing a non-regular drop-off today
  let postHolidayNote = null;
  if (!hol && i > 0) {
    const prevUtc = utc - DAY_MS;
    const prevYr = new Date(prevUtc).getUTCFullYear();
    if (!holidayCache[prevYr]) {
      holidayCache[prevYr] = getYearHolidayMap(prevYr, customHolidays);
    }
    const prevHol = holidayCache[prevYr][isoFromUTC(prevUtc)];
    const regPrevOwner = getRegularNightOwnerUTC(prevUtc);
    if (prevHol && (prevHol.badge === 'HOLI' || prevHol.badge === 'DIWALI') && dropper && prevOwner !== regPrevOwner) {
      const dow = new Date(utc).getUTCDay();
      const isWeekend = dow === 0 || dow === 6;
      postHolidayNote = {
        badge: 'RETURN',
        title: `After ${prevHol.badge === 'HOLI' ? 'Holi' : 'Diwali'}`,
        detail: `Mom drops off ${isWeekend ? 'at 8:00 AM (Market 32 midpoint)' : 'at daycare/school (or 8:00 AM if closed)'}; Dad picks up per regular schedule.`,
      };
    }
  }

  return {
    iso,
    owner,
    dropper,
    exception,
    holiday: hol,
    postHolidayNote,
    summary: describeSchedule(owner, dropper, exception),
  };
}

export function applyModeToOwnerDropper(mode, fallbackOwner, fallbackDropper) {
  switch (mode) {
    case 'dad': return { owner: 'a', dropper: null };
    case 'mom': return { owner: 'b', dropper: null };
    case 'dad-mom': return { owner: 'b', dropper: 'a' };
    case 'mom-dad': return { owner: 'a', dropper: 'b' };
    default: return { owner: fallbackOwner, dropper: fallbackDropper };
  }
}

export function getEffectiveDayInfo(yr, mo, day, overrides = {}, holidayCache = {}) {
  const { closures = {}, edits = {}, customHolidays = {} } = overrides;
  const base = getDecreeDayInfo(yr, mo, day, customHolidays, holidayCache);
  if (!base) return null;

  const iso = base.iso;
  const rawClosure = closures[iso];
  const closure = rawClosure
    ? (typeof rawClosure === 'string' ? { note: rawClosure } : rawClosure)
    : null;
  const edit = edits[iso] || null;
  const isCustomHoliday = !!(base.holiday && base.holiday.customHoliday);

  let owner = base.owner;
  let dropper = base.dropper;
  let exception = base.exception;

  if (edit && edit.mode && edit.mode !== 'keep') {
    const applied = applyModeToOwnerDropper(edit.mode, owner, dropper);
    owner = applied.owner;
    dropper = applied.dropper;
    exception = null; // manual edit overrides historical exception
  }

  const isEdited = !!edit || isCustomHoliday;

  return {
    ...base,
    owner,
    dropper,
    exception,
    closure,
    edit,
    isCustomHoliday,
    isEdited,
    originalSummary: base.summary,
    effectiveSummary: describeSchedule(owner, dropper, exception),
  };
}

export function getMonthHolidayKeyItems(yr, mo, customHolidays = {}, holidayCache = {}) {
  if (!holidayCache[yr]) {
    holidayCache[yr] = getYearHolidayMap(yr, customHolidays);
  }
  const prefix = `${yr}-${String(mo).padStart(2, '0')}-`;
  const entries = Object.entries(holidayCache[yr])
    .filter(([iso]) => iso.startsWith(prefix))
    .sort((a, b) => a[0].localeCompare(b[0]));

  const seenGroups = new Set();
  const items = [];
  for (const [iso, hol] of entries) {
    if (hol.keyGroup) {
      if (seenGroups.has(hol.keyGroup)) continue;
      seenGroups.add(hol.keyGroup);
      items.push({
        key: hol.keyGroup,
        dateLabel: hol.keyDateLabel || formatKeyDate(iso),
        title: hol.title,
        detail: hol.detail,
        isTentative: !!hol.isTentative,
        isCustomHoliday: !!hol.customHoliday,
      });
    } else {
      items.push({
        key: iso,
        dateLabel: formatKeyDate(iso),
        title: hol.title,
        detail: hol.detail,
        isTentative: !!hol.isTentative,
        isCustomHoliday: !!hol.customHoliday,
      });
    }
  }
  return items;
}
