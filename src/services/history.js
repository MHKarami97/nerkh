export const HISTORY_RANGES = ['week', 'month', 'quarter', 'halfYear', 'year', 'all'];

export const HISTORY_RANGE_LABELS = {
  week: 'هفته',
  month: 'ماه',
  quarter: '۳ ماه',
  halfYear: '۶ ماه',
  year: 'سال',
  all: 'همه',
};

// Data branch layout:
//   changes/index.json                 -> ["2026-12-02", "2026-12-03"]
//   changes/<YYYY>/<MM>/<source>.json  -> { source, month, days: { "YYYY-MM-DD": { symbol: price } } }
// Each day only contains prices that changed versus the previous stored day,
// so a symbol's value on a date is the last recorded value at or before it.
import { changeSourcesForSymbol } from './changeSources.js';

const CHANGES_BASE_URL = 'https://raw.githubusercontent.com/MHKarami97/nerkh/data/changes';
const RANGE_DAYS = { week: 7, month: 30, quarter: 90, halfYear: 182, year: 365, all: Infinity };
const DAY_MS = 86_400_000;
const FETCH_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const CURRENT_MONTH_TTL_MS = 60 * 1000;

const monthCache = new Map();
const inFlightMonths = new Map();
let indexCache = { dates: null, fetchedAt: 0 };
let inFlightIndex = null;

export function toTehranDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function currentMonthKey(now = new Date()) {
  return toTehranDateKey(now).slice(0, 7);
}

async function fetchJson(url, { noStore = false } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      ...(noStore ? { cache: 'no-store' } : {}),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getIndex() {
  if (indexCache.dates && Date.now() - indexCache.fetchedAt < CACHE_TTL_MS) {
    return indexCache;
  }
  if (inFlightIndex) return inFlightIndex;

  inFlightIndex = (async () => {
    const rawDates = await fetchJson(`${CHANGES_BASE_URL}/index.json?ts=${Date.now()}`, { noStore: true });
    const dates = Array.isArray(rawDates) ? rawDates.filter((d) => typeof d === 'string').sort() : [];
    if (dates.length > 0) {
      indexCache = { dates, fetchedAt: Date.now() };
    }
    return { dates };
  })();

  try {
    return await inFlightIndex;
  } finally {
    inFlightIndex = null;
  }
}

async function getMonthDays(source, monthKey) {
  const key = `${source}/${monthKey}`;
  const isCurrent = monthKey >= currentMonthKey();
  const cached = monthCache.get(key);
  if (cached) {
    if (!isCurrent || Date.now() - cached.fetchedAt < CURRENT_MONTH_TTL_MS) return cached.days;
  }
  if (inFlightMonths.has(key)) return inFlightMonths.get(key);

  const promise = (async () => {
    const [year, month] = monthKey.split('-');
    const url = `${CHANGES_BASE_URL}/${year}/${month}/${encodeURIComponent(source)}.json${
      isCurrent ? `?ts=${Date.now()}` : ''
    }`;
    const payload = await fetchJson(url, { noStore: isCurrent });
    const days = payload?.days && typeof payload.days === 'object' ? payload.days : null;
    monthCache.set(key, { days, fetchedAt: Date.now() });
    return days;
  })();

  inFlightMonths.set(key, promise);
  try {
    return await promise;
  } finally {
    inFlightMonths.delete(key);
  }
}

async function getDayDelta(dateKey, sources) {
  const monthKey = dateKey.slice(0, 7);
  const daysList = await Promise.all(sources.map((source) => getMonthDays(source, monthKey)));

  let delta = null;
  for (const days of daysList) {
    const dayDelta = days?.[dateKey];
    if (!dayDelta || typeof dayDelta !== 'object') continue;
    for (const [symbol, price] of Object.entries(dayDelta)) {
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
        if (!delta) delta = {};
        delta[symbol] = price;
      }
    }
  }
  return delta;
}

async function findValueBefore(symbol, beforeDateKey, dates, sources) {
  const monthKeys = [...new Set(dates.filter((d) => d < beforeDateKey).map((d) => d.slice(0, 7)))]
    .sort()
    .reverse();

  for (const monthKey of monthKeys) {
    const daysList = await Promise.all(sources.map((source) => getMonthDays(source, monthKey)));

    const dayKeys = new Set();
    for (const days of daysList) {
      if (!days) continue;
      for (const dayKey of Object.keys(days)) {
        if (dayKey < beforeDateKey) dayKeys.add(dayKey);
      }
    }

    for (const dayKey of [...dayKeys].sort().reverse()) {
      for (const days of daysList) {
        const price = days?.[dayKey]?.[symbol];
        if (typeof price === 'number' && Number.isFinite(price) && price > 0) return price;
      }
    }
  }

  return undefined;
}

export async function getSymbolHistory(symbol, range = 'month', now = new Date()) {
  if (!symbol) return [];

  const { dates } = await getIndex();
  if (dates.length === 0) return [];

  const sources = changeSourcesForSymbol(symbol);

  const days = RANGE_DAYS[range] ?? RANGE_DAYS.month;
  const fromDateKey = Number.isFinite(days)
    ? toTehranDateKey(new Date(now.getTime() - (days - 1) * DAY_MS))
    : null;

  const targetDates = fromDateKey ? dates.filter((dateKey) => dateKey >= fromDateKey) : dates;
  if (targetDates.length === 0) return [];

  let value = await findValueBefore(symbol, targetDates[0], dates, sources);

  const points = [];
  for (const dateKey of targetDates) {
    const delta = await getDayDelta(dateKey, sources);
    const changedPrice = delta?.[symbol];
    if (typeof changedPrice === 'number' && Number.isFinite(changedPrice) && changedPrice > 0) {
      value = changedPrice;
    }
    if (value !== undefined) {
      points.push({
        date: dateKey,
        t: new Date(`${dateKey}T12:00:00+03:30`).getTime(),
        p: value,
      });
    }
  }

  return points;
}
