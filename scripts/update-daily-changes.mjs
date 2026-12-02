#!/usr/bin/env node
/**
 * Updates daily maximum price snapshots in `<outDir>/<YYYY-MM-DD>.json`
 * and maintains `<outDir>/index.json`.
 *
 * For each item, only updates the stored daily price if the new price is
 * strictly greater than the previously recorded price for that day.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CATEGORY } from '../src/services/categories.js'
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
const DATE_FILE_RE = /^(\d{4}-\d{2}-\d{2})\.json$/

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

async function readJsonOrNull(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf-8'))
  } catch {
    return null
  }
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

function sortObjectKeys(record) {
  const sorted = {}
  for (const key of Object.keys(record).sort()) {
    sorted[key] = record[key]
  }
  return sorted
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

  await mkdir(outDir, { recursive: true })

  const dayPath = join(outDir, `${dateKey}.json`)
  const existingDay = await readJsonOrNull(dayPath)
  const prices = { ...(existingDay?.prices && typeof existingDay.prices === 'object' ? existingDay.prices : {}) }

  let updatedCount = 0
  for (const asset of assets) {
    if (!asset?.symbol || typeof asset.price !== 'number' || !Number.isFinite(asset.price) || asset.price <= 0) {
      continue
    }
    const prev = prices[asset.symbol]
    if (prev === undefined || asset.price > prev) {
      prices[asset.symbol] = asset.price
      updatedCount += 1
    }
  }

  let dayWritten = false
  if (updatedCount > 0 || !existingDay) {
    const payload = { date: dateKey, prices: sortObjectKeys(prices) }
    await writeFile(dayPath, JSON.stringify(payload), 'utf-8')
    dayWritten = true
  }

  const entries = await readdir(outDir)
  const dates = entries
    .map((name) => DATE_FILE_RE.exec(name)?.[1])
    .filter(Boolean)
    .sort()

  const indexPath = join(outDir, 'index.json')
  const existingIndex = await readJsonOrNull(indexPath)
  const indexChanged =
    !Array.isArray(existingIndex) ||
    existingIndex.length !== dates.length ||
    existingIndex.some((d, i) => d !== dates[i])

  if (indexChanged) {
    await writeFile(indexPath, JSON.stringify(dates), 'utf-8')
  }

  return { dateKey, updatedCount, dayWritten, indexChanged, totalAssets: assets.length }
}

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
        `[update-daily-changes] date=${result.dateKey} sources=${sources} scanned=${result.totalAssets} updated=${result.updatedCount} dayWritten=${result.dayWritten} indexChanged=${result.indexChanged}`,
      )
    })
    .catch((err) => {
      console.error('[update-daily-changes] failed:', err)
      process.exitCode = 1
    })
}
