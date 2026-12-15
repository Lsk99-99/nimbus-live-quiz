/** A player's own results, kept in this browser only (players have no accounts). */
export interface HistoryEntry {
  code: string
  title: string
  name: string
  rank: number
  score: number
  totalPlayers: number
  at: number
}

const KEY = 'quiz.history.v1'

function valid(e: unknown): e is HistoryEntry {
  if (typeof e !== 'object' || e === null) return false
  const o = e as Record<string, unknown>
  return typeof o.code === 'string' && typeof o.title === 'string' && typeof o.name === 'string' &&
    typeof o.rank === 'number' && typeof o.score === 'number' && typeof o.totalPlayers === 'number' && typeof o.at === 'number'
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(valid) : []
  } catch { return [] }
}

/** Saves one finished game; the same game code is never stored twice. */
export function saveResult(entry: HistoryEntry): HistoryEntry[] {
  const list = loadHistory().filter((e) => e.code !== entry.code)
  list.unshift(entry)
  const capped = list.slice(0, 50)
  try { localStorage.setItem(KEY, JSON.stringify(capped)) } catch { /* storage blocked: history just won't persist */ }
  return capped
}

export interface Stats { games: number; wins: number; podiums: number; bestRank: number; totalPoints: number }

export function stats(list: HistoryEntry[]): Stats {
  return {
    games: list.length,
    wins: list.filter((e) => e.rank === 1).length,
    podiums: list.filter((e) => e.rank <= 3).length,
    bestRank: list.length ? Math.min(...list.map((e) => e.rank)) : 0,
    totalPoints: list.reduce((a, e) => a + e.score, 0),
  }
}
