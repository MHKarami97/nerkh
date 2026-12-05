#!/usr/bin/env node
/**
 * One-off migration for the `data` branch:
 *
 *   changes/2026-12-02.json  (legacy full daily prices)
 *     ->
 *   changes/2026/12/<source>.json  (per-source daily deltas)
 *
 * Legacy days are replayed in chronological order through recordSourceDay, so
 * only values that differ from the previous day survive. Legacy files are
 * removed afterwards and index.json / sources.json are rebuilt.
 */
import { readdir, readFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  LEGACY_DATE_FILE_RE,
  recordSourceDay,
  refreshIndexes,
} from './update-daily-changes.mjs'
import { inferChangeSource } from '../src/services/changeSources.js'

export async function migrateChangesLayout({ outDir }) {
  const entries = await readdir(outDir)
  const legacyDates = entries
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .filter((name) => LEGACY_DATE_FILE_RE.test(name))
    .sort()

  if (legacyDates.length === 0) {
    return { legacyDates, migratedDays: 0, sources: [], dates: [] }
  }

  let migratedDays = 0
  for (const dateKey of legacyDates) {
    const payload = JSON.parse(await readFile(join(outDir, `${dateKey}.json`), 'utf-8'))
    const prices = payload?.prices
    if (!prices || typeof prices !== 'object') continue

    const pricesBySource = new Map()
    for (const [symbol, price] of Object.entries(prices)) {
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) continue
      const sourceId = inferChangeSource(symbol)
      if (!pricesBySource.has(sourceId)) pricesBySource.set(sourceId, {})
      pricesBySource.get(sourceId)[symbol] = price
    }

    for (const [sourceId, sourcePrices] of [...pricesBySource.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      await recordSourceDay({ outDir, dateKey, sourceId, prices: sourcePrices })
    }
    migratedDays += 1
  }

  for (const dateKey of legacyDates) {
    await rm(join(outDir, `${dateKey}.json`), { force: true })
  }

  const indexes = await refreshIndexes({ outDir, extraDates: legacyDates })
  return { legacyDates, migratedDays, sources: indexes.sources, dates: indexes.dates }
}

function parseArg(prefix, fallback) {
  const match = process.argv.find((arg) => arg.startsWith(prefix))
  return match ? match.slice(prefix.length) : fallback
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const outDir = parseArg('--out-dir=', join(fileURLToPath(new URL('..', import.meta.url)), 'changes'))

  migrateChangesLayout({ outDir })
    .then((result) => {
      console.log(
        `[migrate-changes-layout] migratedDays=${result.migratedDays} legacy=${result.legacyDates.length} sources=[${result.sources.join(', ')}] dates=${result.dates.length}`,
      )
    })
    .catch((err) => {
      console.error('[migrate-changes-layout] failed:', err)
      process.exitCode = 1
    })
}
