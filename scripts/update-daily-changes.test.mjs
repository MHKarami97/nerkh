import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { migrateChangesLayout } from './migrate-changes-layout.mjs'
import { toTehranDateKey, updateDailyChanges } from './update-daily-changes.mjs'

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf-8'))
}

test('toTehranDateKey formats YYYY-MM-DD in Asia/Tehran', () => {
  // 2026-12-01T21:00:00Z is 2026-12-02 00:30:00 in Asia/Tehran (+03:30)
  const key = toTehranDateKey(new Date('2026-12-01T21:00:00Z'))
  assert.equal(key, '2026-12-02')
})

test('updateDailyChanges stores only changed prices under <year>/<month>/<source>.json', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nerkh-daily-test-'))
  const dataDir = join(root, 'data')
  const outDir = join(root, 'changes')

  try {
    await mkdir(dataDir, { recursive: true })

    await writeFile(
      join(dataDir, 'latest.json'),
      JSON.stringify({
        assets: [
          { symbol: 'price_dollar_rl', price: 1000000, source: 'tgju' },
          { symbol: 'geram18', price: 50000000, source: 'tgju' },
          { symbol: 'invalid_zero', price: 0, source: 'tgju' },
        ],
      }),
      'utf-8',
    )

    const first = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-02' })
    assert.equal(first.updatedCount, 2)
    assert.equal(first.dayWritten, true)
    assert.equal(first.indexChanged, true)
    assert.deepEqual(first.sourceIds, ['tgju'])

    const monthPath = join(outDir, '2026', '12', 'tgju.json')
    let month = await readJson(monthPath)
    assert.deepEqual(month, {
      source: 'tgju',
      month: '2026-12',
      days: {
        '2026-12-02': {
          geram18: 50000000,
          price_dollar_rl: 1000000,
        },
      },
    })
    assert.deepEqual(await readJson(join(outDir, 'index.json')), ['2026-12-02'])
    assert.deepEqual(await readJson(join(outDir, 'sources.json')), ['tgju'])

    // Same day: dollar goes UP and geram18 goes DOWN. The stored day follows
    // the latest price instead of keeping the daily maximum.
    await writeFile(
      join(dataDir, 'latest.json'),
      JSON.stringify({
        assets: [
          { symbol: 'price_dollar_rl', price: 1050000, source: 'tgju' },
          { symbol: 'geram18', price: 48000000, source: 'tgju' },
        ],
      }),
      'utf-8',
    )

    const second = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-02' })
    assert.equal(second.updatedCount, 2)
    assert.equal(second.dayWritten, true)

    month = await readJson(monthPath)
    assert.deepEqual(month.days['2026-12-02'], {
      geram18: 48000000,
      price_dollar_rl: 1050000,
    })

    // Same day, identical prices -> no rewrite.
    const third = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-02' })
    assert.equal(third.updatedCount, 0)
    assert.equal(third.dayWritten, false)
    assert.equal(third.indexChanged, false)

    // Next day: dollar is unchanged (omitted), geram18 is lower (stored).
    await writeFile(
      join(dataDir, 'latest.json'),
      JSON.stringify({
        assets: [
          { symbol: 'price_dollar_rl', price: 1050000, source: 'tgju' },
          { symbol: 'geram18', price: 47000000, source: 'tgju' },
        ],
      }),
      'utf-8',
    )

    const fourth = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-03' })
    assert.equal(fourth.updatedCount, 1)
    assert.equal(fourth.dayWritten, true)

    month = await readJson(monthPath)
    assert.deepEqual(month.days['2026-12-03'], { geram18: 47000000 })

    // A day where nothing changed gets no day entry, but stays in index.json
    // so charts can still render a flat line.
    const fifth = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-04' })
    assert.equal(fifth.updatedCount, 0)
    assert.equal(fifth.dayWritten, false)
    assert.equal(fifth.indexChanged, true)

    month = await readJson(monthPath)
    assert.equal(month.days['2026-12-04'], undefined)
    assert.deepEqual(await readJson(join(outDir, 'index.json')), [
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('updateDailyChanges keeps one file per data source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nerkh-daily-sources-'))
  const dataDir = join(root, 'data')
  const outDir = join(root, 'changes')

  try {
    await mkdir(dataDir, { recursive: true })

    await writeFile(
      join(dataDir, 'latest.json'),
      JSON.stringify({ assets: [{ symbol: 'geram18', price: 50000000, source: 'tgju' }] }),
      'utf-8',
    )
    await writeFile(
      join(dataDir, 'produce.json'),
      JSON.stringify({
        generatedAt: '2026-12-02T08:00:00Z',
        items: [{ title: 'گوجه فرنگی', averagePrice: 10000, minPrice: 9000, maxPrice: 11000, changePercent: 0 }],
      }),
      'utf-8',
    )
    await writeFile(
      join(dataDir, 'beans.json'),
      JSON.stringify({
        generatedAt: '2026-12-02T08:00:00Z',
        items: [{ title: 'عدس', price: 2000, date: '2026-12-02', unit: 'کیلوگرم' }],
      }),
      'utf-8',
    )

    const result = await updateDailyChanges({ outDir, dataDir, sources: 'all', dateKey: '2026-12-02' })
    assert.deepEqual(result.sourceIds, ['avalkeshavarz', 'stdt', 'tgju'])
    assert.deepEqual(await readJson(join(outDir, 'sources.json')), ['avalkeshavarz', 'stdt', 'tgju'])

    const produce = await readJson(join(outDir, '2026', '12', 'avalkeshavarz.json'))
    assert.deepEqual(produce.days['2026-12-02'], { 'food:produce:0:گوجه فرنگی': 130000 })

    const food = await readJson(join(outDir, '2026', '12', 'stdt.json'))
    assert.deepEqual(food.days['2026-12-02'], { 'food:beans:0:عدس': 20000 })

    const market = await readJson(join(outDir, '2026', '12', 'tgju.json'))
    assert.deepEqual(market.days['2026-12-02'], { geram18: 50000000 })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('migrateChangesLayout converts legacy daily files into per-source deltas', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nerkh-migrate-test-'))
  const outDir = join(root, 'changes')

  try {
    await mkdir(outDir, { recursive: true })

    await writeFile(
      join(outDir, '2026-12-02.json'),
      JSON.stringify({
        date: '2026-12-02',
        prices: {
          geram18: 50000000,
          price_dollar_rl: 1000000,
          'food:beans:0:عدس': 20000,
          'service:car-repair:oil-change:1': 3000000,
        },
      }),
      'utf-8',
    )
    await writeFile(
      join(outDir, '2026-12-03.json'),
      JSON.stringify({
        date: '2026-12-03',
        prices: {
          geram18: 51000000,
          price_dollar_rl: 1000000,
          'food:beans:0:عدس': 20000,
          'service:car-repair:oil-change:1': 3100000,
        },
      }),
      'utf-8',
    )
    await writeFile(join(outDir, 'index.json'), JSON.stringify(['2026-12-02', '2026-12-03']), 'utf-8')

    const result = await migrateChangesLayout({ outDir })
    assert.equal(result.migratedDays, 2)
    assert.deepEqual(result.sources, ['sanjagh', 'stdt', 'tgju'])

    const market = await readJson(join(outDir, '2026', '12', 'tgju.json'))
    assert.deepEqual(market.days, {
      '2026-12-02': { geram18: 50000000, price_dollar_rl: 1000000 },
      '2026-12-03': { geram18: 51000000 },
    })

    const food = await readJson(join(outDir, '2026', '12', 'stdt.json'))
    assert.deepEqual(food.days, { '2026-12-02': { 'food:beans:0:عدس': 20000 } })

    const services = await readJson(join(outDir, '2026', '12', 'sanjagh.json'))
    assert.deepEqual(services.days, {
      '2026-12-02': { 'service:car-repair:oil-change:1': 3000000 },
      '2026-12-03': { 'service:car-repair:oil-change:1': 3100000 },
    })

    // Legacy day files are gone, indexes stay valid.
    await assert.rejects(readFile(join(outDir, '2026-12-02.json'), 'utf-8'))
    assert.deepEqual(await readJson(join(outDir, 'index.json')), ['2026-12-02', '2026-12-03'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
