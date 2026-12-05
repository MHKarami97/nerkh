#!/usr/bin/env node
/**
 * Records daily price changes under a year/month/source layout:
 *
 *   <outDir>/<YYYY>/<MM>/<source>.json
 *   {
 *     "source": "tgju",
 *     "month": "2026-12",
 *     "days": {
 *       "2026-12-02": { "geram18": 50000000, "price_dollar_rl": 1000000 },
 *       "2026-12-03": { "geram18": 51000000 }
 *     }
 *   }
 *
 * A day only stores the symbols whose price differs from the last stored value
 * (the previous day's effective price). Unchanged prices are omitted, so the
 * files stay small. `<outDir>/index.json` lists every observed date and
 * `<outDir>/sources.json` lists the sources that currently have files.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CATEGORY } from '../src/services/categories.js'
import { toChangeSourceId } from '../src/services/changeSources.js'
import {
  normalizeBeansPayload,
  normalizeDriedFruitsPayload,
  normalizeProducePayload,
  normalizeProteinPayload,
} from '../src/services/foodNormalizer.js'
import { normalizeServicePayload } from '../src/services/serviceNormalizer.js'
import { SERVICE_SOURCES } from '../src/services/serviceSources.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DEFAULT_DATA_DIR = join(__dirname, '..', 'public', 'data')
const LEGACY_DATE_FILE_RE = /^\d{4}-\d{2}-\d{2}$/
const YEAR_DIR_RE = /^\d{4}$/
const MONTH_DIR_RE = /^\d{2}$/

const PROTEIN_SOURCES = [
  { fileName: 'protein-sheep.json', category: CATEGORY.FOOD_SHEEP, prefix: 'sheep' },
  { fileName: 'protein-veal.json', category: CATEGORY.FOOD_VEAL, prefix: 'veal' },
  { fileName: 'protein-chicken.json', category: CATEGORY.FOOD_CHICKEN, prefix: 'chicken' },
  { fileName: 'protein-aquatic.json', category: CATEGORY.FOOD_AQUATIC, prefix: 'aquatic' },
  { fileName: 'protein-poultry.json', category: CATEGORY.FOOD_POULTRY, prefix: 'poultry' },
]

export function toTehranDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function isValidPrice(price) {
  return typeof price === 'number' && Number.isFinite(price) && price > 0
}

async function readJsonOrNull(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf-8'))
  } catch {
    return null
  }
}

function monthKeyOf(dateKey) {
  return dateKey.slice(0, 7)
}

function monthFilePath(outDir, dateKey, sourceId) {
  const [year, month] = dateKey.split('-')
  return join(outDir, year, month, `${sourceId}.json`)
}

function compareDateKeys(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function sortObjectKeys(record) {
  const sorted = {}
  for (const key of Object.keys(record).sort()) {
    sorted[key] = record[key]
  }
  return sorted
}

function sortDays(days) {
  const sorted = {}
  for (const key of Object.keys(days).sort(compareDateKeys)) {
    sorted[key] = sortObjectKeys(days[key])
  }
  return sorted
}

/** All YYYY-MM folders that currently exist under outDir, ascending. */
async function listMonthKeys(outDir) {
  const months = []
  try {
    for (const yearEntry of await readdir(outDir, { withFileTypes: true })) {
      if (!yearEntry.isDirectory() || !YEAR_DIR_RE.test(yearEntry.name)) continue
      const yearDir = join(outDir, yearEntry.name)
      for (const monthEntry of await readdir(yearDir, { withFileTypes: true })) {
        if (!monthEntry.isDirectory() || !MONTH_DIR_RE.test(monthEntry.name)) continue
        months.push(`${yearEntry.name}-${monthEntry.name}`)
      }
    }
  } catch {
    return []
  }
  return months.sort()
}

/**
 * Last stored price per symbol before `dateKey`, walking current-month days
 * first and then previous months backwards. Symbols never recorded before are
 * simply absent from the returned map.
 */
async function loadPreviousValues(outDir, sourceId, dateKey, symbols) {
  const prev = {}
  const currentMonth = monthKeyOf(dateKey)

  const current = await readJsonOrNull(monthFilePath(outDir, dateKey, sourceId))
  const currentDays = current?.days && typeof current.days === 'object' ? current.days : {}
  for (const dayKey of Object.keys(currentDays).filter((key) => key < dateKey).sort(compareDateKeys)) {
    const delta = currentDays[dayKey]
    if (!delta || typeof delta !== 'object') continue
    for (const symbol of symbols) {
      if (typeof delta[symbol] === 'number') prev[symbol] = delta[symbol]
    }
  }

  let remaining = new Set(symbols.filter((symbol) => prev[symbol] === undefined))
  if (remaining.size === 0) return prev

  const previousMonths = (await listMonthKeys(outDir)).filter((month) => month < currentMonth).reverse()
  for (const month of previousMonths) {
    const filePath = join(outDir, month.slice(0, 4), month.slice(5, 7), `${sourceId}.json`)
    const payload = await readJsonOrNull(filePath)
    const days = payload?.days && typeof payload.days === 'object' ? payload.days : {}

    for (const dayKey of Object.keys(days).sort(compareDateKeys).reverse()) {
      const delta = days[dayKey]
      if (!delta || typeof delta !== 'object') continue
      for (const symbol of [...remaining]) {
        if (typeof delta[symbol] === 'number') {
          prev[symbol] = delta[symbol]
          remaining.delete(symbol)
        }
      }
      if (remaining.size === 0) break
    }
    if (remaining.size === 0) break
  }

  return prev
}

/**
 * Upserts one source's delta for a single day. Prices equal to the previous
 * stored value are removed from the day instead of written.
 */
export async function recordSourceDay({ outDir, dateKey, sourceId, prices }) {
  const month = monthKeyOf(dateKey)
  const filePath = monthFilePath(outDir, dateKey, sourceId)
  const existing = await readJsonOrNull(filePath)

  const days = existing?.days && typeof existing.days === 'object' ? { ...existing.days } : {}
  const today = days[dateKey] && typeof days[dateKey] === 'object' ? { ...days[dateKey] } : {}

  const symbols = Object.keys(prices).filter((symbol) => isValidPrice(prices[symbol]))
  const prev = await loadPreviousValues(outDir, sourceId, dateKey, symbols)

  let changedSymbolCount = 0
  for (const symbol of symbols) {
    const price = prices[symbol]
    if (prev[symbol] !== undefined && prev[symbol] === price) {
      if (symbol in today) {
        delete today[symbol]
        changedSymbolCount += 1
      }
      continue
    }
    if (today[symbol] !== price) {
      today[symbol] = price
      changedSymbolCount += 1
    }
  }

  // Symbols absent from this refresh (e.g. one sanjagh group at a time) keep
  // whatever today's file already recorded.
  if (Object.keys(today).length > 0) days[dateKey] = sortObjectKeys(today)
  else delete days[dateKey]

  const nextPayload = { source: sourceId, month, days: sortDays(days) }
  const nextJson = JSON.stringify(nextPayload)
  const previousJson = existing
    ? JSON.stringify({
        source: existing.source ?? sourceId,
        month: existing.month ?? month,
        days: sortDays(existing.days && typeof existing.days === 'object' ? existing.days : {}),
      })
    : null

  if (nextJson === previousJson) {
    return { changed: false, changedSymbolCount }
  }

  if (Object.keys(days).length === 0) {
    await rm(filePath, { force: true })
    return { changed: true, changedSymbolCount }
  }

  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, nextJson, 'utf-8')
  return { changed: true, changedSymbolCount }
}

/** Rebuilds index.json (all dates) and sources.json (all source files). */
export async function refreshIndexes({ outDir, extraDates = [] } = {}) {
  const months = await listMonthKeys(outDir)
  const dates = new Set(extraDates)
  const sources = new Set()

  const existingIndex = await readJsonOrNull(join(outDir, 'index.json'))
  if (Array.isArray(existingIndex)) {
    for (const dateKey of existingIndex) {
      if (typeof dateKey === 'string') dates.add(dateKey)
    }
  }

  for (const month of months) {
    const dir = join(outDir, month.slice(0, 4), month.slice(5, 7))
    const files = await readdir(dir, { withFileTypes: true })
    for (const file of files) {
      if (!file.isFile() || !file.name.endsWith('.json')) continue
      const fileNameSource = file.name.slice(0, -'.json'.length)
      const payload = await readJsonOrNull(join(dir, file.name))
      if (!payload?.days || typeof payload.days !== 'object') continue
      sources.add(payload.source ?? fileNameSource)
      for (const dateKey of Object.keys(payload.days)) dates.add(dateKey)
    }
  }

  const sortedDates = [...dates].sort(compareDateKeys)
  const sortedSources = [...sources].sort()

  const indexPath = join(outDir, 'index.json')
  const existingDates = await readJsonOrNull(indexPath)
  const indexChanged =
    !Array.isArray(existingDates) ||
    existingDates.length !== sortedDates.length ||
    existingDates.some((dateKey, index) => dateKey !== sortedDates[index])

  if (indexChanged) {
    await writeFile(indexPath, JSON.stringify(sortedDates), 'utf-8')
  }

  const sourcesPath = join(outDir, 'sources.json')
  const existingSources = await readJsonOrNull(sourcesPath)
  const sourcesChanged =
    !Array.isArray(existingSources) ||
    existingSources.length !== sortedSources.length ||
    existingSources.some((sourceId, index) => sourceId !== sortedSources[index])

  if (sourcesChanged) {
    await writeFile(sourcesPath, JSON.stringify(sortedSources), 'utf-8')
  }

  return { dates: sortedDates, sources: sortedSources, indexChanged, sourcesChanged }
}

async function loadAssetsForGroup(dataDir, group) {
  const assets = []

  if (group === 'market' || group === 'all') {
    const latest = await readJsonOrNull(join(dataDir, 'latest.json'))
    if (Array.isArray(latest?.assets)) assets.push(...latest.assets)
  }

  if (group === 'produce' || group === 'all') {
    const produce = await readJsonOrNull(join(dataDir, 'produce.json'))
    if (produce) assets.push(...normalizeProducePayload(produce))
  }

  if (group === 'food' || group === 'all') {
    const beans = await readJsonOrNull(join(dataDir, 'beans.json'))
    if (beans) assets.push(...normalizeBeansPayload(beans))

    const driedFruits = await readJsonOrNull(join(dataDir, 'dried-fruits.json'))
    if (driedFruits) assets.push(...normalizeDriedFruitsPayload(driedFruits))

    for (const source of PROTEIN_SOURCES) {
      const payload = await readJsonOrNull(join(dataDir, source.fileName))
      if (payload) assets.push(...normalizeProteinPayload(payload, source.category, source.prefix))
    }
  }

  if (group === 'sanjagh' || group === 'all') {
    for (const source of SERVICE_SOURCES) {
      const payload = await readJsonOrNull(join(dataDir, source.fileName))
      if (payload) assets.push(...normalizeServicePayload(payload, source.category, source.prefix))
    }
  }

  return assets
}

export async function updateDailyChanges({
  outDir,
  dataDir = DEFAULT_DATA_DIR,
  sources = 'all',
  dateKey = toTehranDateKey(),
} = {}) {
  if (!outDir) throw new Error('outDir is required')

  const groups = Array.isArray(sources)
    ? sources
    : String(sources)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

  const assets = []
  for (const group of groups) {
    assets.push(...(await loadAssetsForGroup(dataDir, group)))
  }

  const pricesBySource = new Map()
  for (const asset of assets) {
    if (!asset?.symbol || !isValidPrice(asset.price)) continue
    const sourceId = toChangeSourceId(asset.source, asset.symbol)
    if (!pricesBySource.has(sourceId)) pricesBySource.set(sourceId, {})
    pricesBySource.get(sourceId)[asset.symbol] = asset.price
  }

  await mkdir(outDir, { recursive: true })

  let updatedCount = 0
  let filesWritten = 0
  for (const [sourceId, prices] of [...pricesBySource.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const result = await recordSourceDay({ outDir, dateKey, sourceId, prices })
    updatedCount += result.changedSymbolCount
    if (result.changed) filesWritten += 1
  }

  const indexes = await refreshIndexes({ outDir, extraDates: [dateKey] })

  return {
    dateKey,
    updatedCount,
    dayWritten: filesWritten > 0,
    indexChanged: indexes.indexChanged || indexes.sourcesChanged,
    totalAssets: assets.length,
    sourceIds: [...pricesBySource.keys()].sort(),
  }
}

export { LEGACY_DATE_FILE_RE }

function parseArg(prefix, fallback) {
  const match = process.argv.find((arg) => arg.startsWith(prefix))
  return match ? match.slice(prefix.length) : fallback
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const outDir = parseArg('--out-dir=', join(__dirname, '..', 'changes'))
  const dataDir = parseArg('--data-dir=', DEFAULT_DATA_DIR)
  const sources = parseArg('--sources=', 'all')
  const dateKey = parseArg('--date=', toTehranDateKey())

  updateDailyChanges({ outDir, dataDir, sources, dateKey })
    .then((result) => {
      console.log(
        `[update-daily-changes] date=${result.dateKey} sources=${sources} scanned=${result.totalAssets} updated=${result.updatedCount} filesWritten=${result.dayWritten} indexChanged=${result.indexChanged} wrote=[${result.sourceIds.join(', ')}]`,
      )
    })
    .catch((err) => {
      console.error('[update-daily-changes] failed:', err)
      process.exitCode = 1
    })
}
