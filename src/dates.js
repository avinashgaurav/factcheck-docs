// Finding dates in text.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY_RE = "(mon|tue|wed|thu|fri|sat|sun)[a-z]*";
export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const PATTERNS = [
  // Monday, 3 March 2026 / 3 March / 3rd March 2026
  new RegExp(`(?:\\b${DAY_RE},?\\s+)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\b\\.?(?:,?\\s+(\\d{4}))?`, "gi"),
  // Monday, March 3, 2026 / March 3rd
  new RegExp(`(?:\\b${DAY_RE},?\\s+)?\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, "gi"),
  // 2026-03-03
  /\b(\d{4})-(\d{2})-(\d{2})\b/g,
  // 12/22/2026 (US) or 22/12/2026: read as day/month only when the first part can't be a month
  /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g,
];

/** Dates in a sentence: { raw, day, month (1-12), year|null, weekday|null, index }. */
export function findDates(sentence) {
  const out = [];
  const seen = new Set();
  PATTERNS.forEach((re, p) => {
    for (const m of sentence.matchAll(re)) {
      let weekday = null, day, month, year, alt = null;
      if (p === 0) {
        [, weekday, day, month, year] = m;
      } else if (p === 1) {
        [, weekday, month, day, year] = m;
      } else if (p === 2) {
        [, year, month, day] = m;
        month = MONTHS[+month - 1] ?? "x";
      } else {
        const [a, b] = [+m[1], +m[2]];
        [month, day] = a > 12 ? [b, a] : [a, b];
        if (a <= 12 && b <= 12 && a !== b) alt = { day: a, month: b }; // 3/4/2026: 4 March (US) or 3 April
        year = m[3];
        month = MONTHS[month - 1] ?? "x";
      }
      const mi = MONTHS.indexOf(String(month).slice(0, 3).toLowerCase());
      if (mi < 0) continue;
      // "may" is also a verb: only accept it next to a day number.
      if (seen.has(m.index)) continue;
      seen.add(m.index);
      out.push({
        raw: m[0].trim().replace(/[.,]$/, ""),
        day: +day,
        month: mi + 1,
        year: year ? +year : null,
        weekday: weekday ? weekday.slice(0, 3).toLowerCase() : null,
        index: m.index,
        ...(alt ? { alt } : {}),
      });
    }
  });
  return out;
}

export function daysInMonth(month, year) {
  return new Date(Date.UTC(year ?? 2024, month, 0)).getUTCDate(); // 2024: leap year, so 29 Feb is allowed without a year
}

export function weekdayOf(day, month, year) {
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()].slice(0, 3);
}

export function dateKey(d) {
  return `${d.month}-${d.day}`;
}
