import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../lib/api'
import type { HistoryItem } from '../../lib/types'
import { Avatar, BackgroundShapes, Card, Empty, ErrorBox, MEDALS, Spinner } from '../../components/ui'

export default function History() {
  const [items, setItems] = useState<HistoryItem[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    adminApi<HistoryItem[]>('/api/admin/history').then(setItems).catch((e: Error) => setError(e.message))
  }, [])

  // Hall of fame: counted by display name across finished games (names are not accounts).
  const hall = useMemo(() => {
    const m = new Map<string, { name: string; wins: number; podiums: number; points: number }>()
    for (const g of items ?? []) {
      for (const t of g.top) {
        const e = m.get(t.name) ?? { name: t.name, wins: 0, podiums: 0, points: 0 }
        e.podiums += 1
        e.points += t.score
        if (t.rank === 1) e.wins += 1
        m.set(t.name, e)
      }
    }
    return [...m.values()].sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || b.points - a.points).slice(0, 8)
  }, [items])

  return (
    <>
      <BackgroundShapes />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <Link to="/admin" className="text-brand2">← Dashboard</Link>
        <h1 className="mb-6 mt-2 text-3xl font-black">Winners <span className="grad-text">history</span></h1>
        {error && <ErrorBox message={error} />}
        {!items && !error && <Spinner />}
        {items && items.length === 0 && <Empty>No finished games yet. Winners appear here after a game ends.</Empty>}

        {items && items.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            <Card className="h-fit">
              <h2 className="mb-3 text-xl font-bold">🏆 Hall of fame</h2>
              <ol className="space-y-2">
                {hall.map((h, i) => (
                  <li key={h.name} style={{ ['--i' as string]: i }} className="rise flex items-center gap-3 rounded-2xl bg-panel2/60 px-3 py-2">
                    <span className="w-7 text-center text-lg">{i < 3 ? MEDALS[i] : i + 1}</span>
                    <Avatar name={h.name} size={32} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{h.name}</span>
                    <span className="text-sm text-amber-300">{h.wins} win{h.wins === 1 ? '' : 's'}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-slate-500">Counted by display name across your finished games.</p>
            </Card>

            <ul className="space-y-4">
              {items.map((g, i) => (
                <li key={g.id} style={{ ['--i' as string]: i }} className="rise">
                  <Card>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-lg font-bold">{g.title}</p>
                        <p className="text-sm text-slate-400">
                          {g.at ? new Date(g.at).toLocaleString() : ''} · {g.playerCount} players · code {g.joinCode}
                        </p>
                      </div>
                      <Link to={'/admin/sessions/' + g.id} className="rounded-xl border border-line bg-panel2 px-3 py-1.5 text-sm text-brand2">Full results</Link>
                    </div>
                    <ol className="grid gap-2 sm:grid-cols-3">
                      {g.top.map((t) => (
                        <li key={t.rank} className="flex items-center gap-2 rounded-2xl bg-panel2/60 px-3 py-2">
                          <span className="text-xl">{MEDALS[t.rank - 1] ?? t.rank}</span>
                          <Avatar name={t.name} size={28} />
                          <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                          <span className="text-sm tabular-nums text-slate-300">{t.score}</span>
                        </li>
                      ))}
                    </ol>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </>
  )
}
