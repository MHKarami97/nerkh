import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { toTehranDateKey, updateDailyChanges } from './update-daily-changes.mjs'

test('toTehranDateKey formats YYYY-MM-DD in Asia/Tehran', () => {
  // 2026-12-01T21:00:00Z is 2026-12-02 00:30:00 in Asia/Tehran (+03:30)
  const key = toTehranDateKey(new Date('2026-12-01T21:00:00Z'))
  assert.equal(key, '2026-12-02')
})

test('updateDailyChanges stores max daily price and maintains index.json', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nerkh-daily-test-'))
  const dataDir = join(root, 'data')
  const outDir = join(root, 'changes')

  try {
    await import('node:fs/promises').then((fs) => fs.mkdir(dataDir, { recursive: true }))

    await writeFile(
      join(dataDir, 'latest.json'),
      JSON.stringify({
        assets: [
          { symbol: 'price_dollar_rl', price: 1000000 },
          { symbol: 'geram18', price: 50000000 },
          { symbol: 'invalid_zero', price: 0 },
        ],
      }),
      'utf-8',
    )

    const first = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-02' })
    assert.equal(first.updatedCount, 2)
    assert.equal(first.dayWritten, true)
    assert.equal(first.indexChanged, true)

    let day = JSON.parse(await readFile(join(outDir, '2026-12-02.json'), 'utf-8'))
    assert.deepEqual(day, {
      date: '2026-12-02',
      prices: {
        geram18: 50000000,
        price_dollar_rl: 1000000,
      },
    })

    // Second run: dollar goes UP (should update), geram18 goes DOWN (should NOT overwrite)
    await writeFile(
      join(dataDir, 'latest.json'),
      JSON.stringify({
        assets: [
          { symbol: 'price_dollar_rl', price: 1050000 },
          { symbol: 'geram18', price: 48000000 },
        ],
      }),
      'utf-8',
    )

    const second = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-02' })
    assert.equal(second.updatedCount, 1)
    assert.equal(second.dayWritten, true)
    assert.equal(second.indexChanged, false)

    day = JSON.parse(await readFile(join(outDir, '2026-12-02.json'), 'utf-8'))
    assert.deepEqual(day.prices, {
      geram18: 50000000,
      price_dollar_rl: 1050000,
    })

    // Third run: same/lower prices -> no write
    const third = await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-02' })
    assert.equal(third.updatedCount, 0)
    assert.equal(third.dayWritten, false)
    assert.equal(third.indexChanged, false)

    // New day -> index.json sorted ascending
    await updateDailyChanges({ outDir, dataDir, sources: 'market', dateKey: '2026-12-03' })
    const index = JSON.parse(await readFile(join(outDir, 'index.json'), 'utf-8'))
    assert.deepEqual(index, ['2026-12-02', '2026-12-03'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
