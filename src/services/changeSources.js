/**
 * Shared (browser + Node safe) mapping used by the data-branch writer and the
 * history reader. It keeps the per-source file layout stable: every symbol
 * always belongs to the same data-source file, whichever provider filled it.
 */

/** Maps a stored symbol to the site it was fetched from. */
export function inferChangeSource(symbol) {
  if (symbol.startsWith('food:produce:')) return 'avalkeshavarz'
  if (symbol.startsWith('food:')) return 'stdt'
  if (symbol.startsWith('service:')) return 'sanjagh'
  return 'tgju'
}

/** Provider ids collapse into one file per data-source site (stdt-protein -> stdt). */
export function toChangeSourceId(source, symbol) {
  const normalized = String(source ?? '').trim().toLowerCase()
  if (
    normalized === 'tgju' ||
    normalized === 'gerdali' ||
    normalized === 'avalkeshavarz' ||
    normalized === 'sanjagh' ||
    normalized === 'stdt'
  ) {
    return normalized
  }
  if (normalized.startsWith('stdt')) return 'stdt'
  return inferChangeSource(symbol)
}

/**
 * Sources worth fetching for a symbol. Market providers are interchangeable
 * fallbacks, so both are checked; other domains only have one source.
 */
export function changeSourcesForSymbol(symbol) {
  const primary = inferChangeSource(symbol)
  return primary === 'tgju' ? ['tgju', 'gerdali'] : [primary]
}
