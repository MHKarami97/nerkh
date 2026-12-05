#!/usr/bin/env node
/**
 * Syncs daily price changes into the `data` branch
 * (`changes/<YYYY>/<MM>/<source>.json`, plus `changes/index.json` and
 * `changes/sources.json`). Only prices that differ from the previous stored
 * day are written, so the files stay small.
 *
 * Uses an isolated temporary git worktree so the `main` working tree is never touched.
 * Safe under concurrent workflow jobs: if `git push` loses a race against another job,
 * it fetches `origin/data`, resets the worktree, re-merges prices, and retries.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { updateDailyChanges } from './update-daily-changes.mjs'

const MAX_PUSH_ATTEMPTS = 3
const BOT_NAME = 'github-actions[bot]'
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com'
// `FETCH_HEAD` is a per-worktree file, so it cannot be read from the temporary
// worktree after fetching in the main clone. Always fetch into a shared
// remote-tracking ref instead.
const REMOTE_DATA_REF = 'refs/remotes/origin/data'

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function tryGit(args, cwd) {
  try {
    execFileSync('git', args, { cwd, stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

function remoteBranchExists(repoRoot, branch) {
  const out = git(['ls-remote', '--heads', 'origin', branch], repoRoot)
  return out.length > 0
}

export async function syncDataBranch({ repoRoot, sources = 'all' }) {
  const worktreeDir = mkdtempSync(join(tmpdir(), 'nerkh-data-'))
  const changesDir = join(worktreeDir, 'changes')

  const fetchRemoteData = (cwd) => git(['fetch', '--depth=1', 'origin', `+data:${REMOTE_DATA_REF}`], cwd)

  try {
    const hasRemoteData = remoteBranchExists(repoRoot, 'data')
    if (hasRemoteData) {
      fetchRemoteData(repoRoot)
      git(['worktree', 'add', '-B', 'data', worktreeDir, REMOTE_DATA_REF], repoRoot)
    } else {
      git(['worktree', 'add', '--orphan', '-b', 'data', worktreeDir], repoRoot)
    }

    git(['config', 'user.name', BOT_NAME], worktreeDir)
    git(['config', 'user.email', BOT_EMAIL], worktreeDir)

    for (let attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt += 1) {
      const result = await updateDailyChanges({ outDir: changesDir, sources })
      git(['add', '-A', 'changes'], worktreeDir)

      if (tryGit(['diff', '--cached', '--quiet'], worktreeDir)) {
        console.log(`[sync-data-branch] no changes for ${result.dateKey} (${sources}); skipping push.`)
        return
      }

      git(['commit', '-m', `chore(data): update daily price changes (${result.dateKey}) [skip ci]`], worktreeDir)

      try {
        git(['push', 'origin', 'data'], worktreeDir)
        console.log(
          `[sync-data-branch] pushed ${result.dateKey} (${sources}, updated=${result.updatedCount}) on attempt ${attempt}`,
        )
        return
      } catch (err) {
        if (attempt === MAX_PUSH_ATTEMPTS) throw err
        console.warn(`[sync-data-branch] push conflict on attempt ${attempt}, rebasing against origin/data...`)
        fetchRemoteData(worktreeDir)
        git(['reset', '--hard', REMOTE_DATA_REF], worktreeDir)
      }
    }
  } finally {
    tryGit(['worktree', 'remove', '--force', worktreeDir], repoRoot)
    rmSync(worktreeDir, { recursive: true, force: true })
    tryGit(['worktree', 'prune'], repoRoot)
  }
}

function parseArg(prefix, fallback) {
  const match = process.argv.find((arg) => arg.startsWith(prefix))
  return match ? match.slice(prefix.length) : fallback
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
  const sources = parseArg('--sources=', 'all')

  syncDataBranch({ repoRoot, sources }).catch((err) => {
    console.error('[sync-data-branch] failed:', err.stderr || err.message || err)
    process.exitCode = 1
  })
}
