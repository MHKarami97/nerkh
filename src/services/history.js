export const HISTORY_RANGES = ['week', 'month', 'quarter', 'halfYear', 'year', 'all'];

export const HISTORY_RANGE_LABELS = {
  week: 'هفته',
  month: 'ماه',
  quarter: '۳ ماه',
  halfYear: '۶ ماه',
  year: 'سال',
  all: 'همه',
};

const CHANGES_BASE_URL = 'https://raw.githubusercontent.com/MHKarami97/nerkh/data/changes';
const RANGE_DAYS = { week: 7, month: 30, quarter: 90, halfYear: 182, year: 365, all: Infinity };
const DAY_MS = 86_400_000;
const FETCH_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CONCURRENT_FETCHES = 12;

const dayCache = new Map();
const inFlightDays = new Map();
let indexCache = { dates: null, fetchedAt: 0 };
let inFlightIndex = null;
let todayCache = { dateKey: '', prices: null, fetchedAt: 0 };

export function toTehranDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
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

async function getAvailableDates() {
  if (indexCache.dates && Date.now() - indexCache.fetchedAt < CACHE_TTL_MS) {
    return indexCache.dates;
  }
  if (inFlightIndex) return inFlightIndex;

  inFlightIndex = (async () => {
    const data = await fetchJson(`${CHANGES_BASE_URL}/index.json?ts=${Date.now()}`, { noStore: true });
    const dates = Array.isArray(data) ? data.filter((d) => typeof d === 'string').sort() : [];
    if (dates.length > 0) {
      indexCache = { dates, fetchedAt: Date.now() };
    }
    return dates;
  })();

  try {
    return await inFlightIndex;
  } finally {
    inFlightIndex = null;
  }
}

async function getDayPrices(dateKey, todayKey) {
  const isCurrentOrFuture = dateKey >= todayKey;

  if (!isCurrentOrFuture && dayCache.has(dateKey)) {
    return dayCache.get(dateKey);
  }
  if (
    isCurrentOrFuture &&
    todayCache.dateKey === dateKey &&
    todayCache.prices &&
    Date.now() - todayCache.fetchedAt < CACHE_TTL_MS
  ) {
    return todayCache.prices;
  }

  if (inFlightDays.has(dateKey)) return inFlightDays.get(dateKey);

  const promise = (async () => {
    const url = isCurrentOrFuture
      ? `${CHANGES_BASE_URL}/${dateKey}.json?ts=${Date.now()}`
      : `${CHANGES_BASE_URL}/${dateKey}.json`;
    const payload = await fetchJson(url, { noStore: isCurrentOrFuture });
    const prices = payload?.prices && typeof payload.prices === 'object' ? payload.prices : null;

    if (isCurrentOrFuture) {
      if (prices) todayCache = { dateKey, prices, fetchedAt: Date.now() };
    } else if (prices) {
      dayCache.set(dateKey, prices);
    }
    return prices;
  })();

  inFlightDays.set(dateKey, promise);
  try {
    return await promise;
  } finally {
    inFlightDays.delete(dateKey);
  }
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  }

  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, runWorker));
  return results;
}

export async function getSymbolHistory(symbol, range = 'month', now = new Date()) {
  if (!symbol) return [];

  const dates = await getAvailableDates();
  if (dates.length === 0) return [];

  const days = RANGE_DAYS[range] ?? RANGE_DAYS.month;
  const fromDateKey = Number.isFinite(days)
    ? toTehranDateKey(new Date(now.getTime() - (days - 1) * DAY_MS))
    : null;

  const targetDates = fromDateKey ? dates.filter((dateKey) => dateKey >= fromDateKey) : dates;
  if (targetDates.length === 0) return [];

  const todayKey = toTehranDateKey(now);
  const dayPricesList = await mapWithConcurrency(
    targetDates,
    MAX_CONCURRENT_FETCHES,
    (dateKey) => getDayPrices(dateKey, todayKey),
  );

  const points = [];
  for (let i = 0; i < targetDates.length; i += 1) {
    const dateKey = targetDates[i];
    const price = dayPricesList[i]?.[symbol];
    if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
      points.push({
        date: dateKey,
        t: new Date(`${dateKey}T12:00:00+03:30`).getTime(),
        p: price,
      });
    }
  }

  return points;
}
