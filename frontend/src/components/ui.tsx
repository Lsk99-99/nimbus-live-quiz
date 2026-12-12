import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { BoardRow } from '../lib/types'
import { fmtTime } from '../lib/time'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-panel/90 p-5 shadow-lg ${className}`}>{children}</div>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'ghost' | 'danger' | 'good'; big?: boolean }
export function Button({ tone = 'primary', big, className = '', ...p }: BtnProps) {
  const tones = {
    primary: 'bg-brand text-white hover:bg-[#6a49f0]',
    good: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400',
    danger: 'bg-rose-600 text-white hover:bg-rose-500',
    ghost: 'bg-panel2 text-slate-100 hover:bg-line border border-line',
  }
  return (
    <button
      {...p}
      className={`rounded-xl font-bold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand2 ${
        big ? 'px-6 py-4 text-lg' : 'px-4 py-2.5'
      } ${tones[tone]} ${className}`}
    />
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-16 text-slate-300">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-line border-t-brand2" />
      <span>{label}…</span>
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-rose-500/60 bg-rose-950/50 p-4 text-rose-100">
      <p>{message}</p>
      {onRetry && <Button tone="ghost" className="mt-3" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line p-6 text-center text-slate-400">{children}</p>
}

export function ConnectionDot({ connected }: { connected: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm" role="status" aria-live="polite">
      <span className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
      <span className="text-slate-300">{connected ? 'Live' : 'Reconnecting…'}</span>
    </span>
  )
}

export function Leaderboard({ rows, highlightId, showTime }: { rows: BoardRow[]; highlightId?: number; showTime?: boolean }) {
  if (rows.length === 0) return <Empty>No scores yet</Empty>
  return (
    <ol className="space-y-2">
      {rows.map((r) => (
        <li
          key={r.playerId}
          className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
            r.playerId === highlightId ? 'border-brand2 bg-brand2/10' : 'border-line bg-panel2/60'
          }`}
        >
          <span className="w-8 text-center text-lg font-black text-brand2">{r.rank}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
          {showTime && <span className="text-xs text-slate-400">{fmtTime(r.totalTimeMs)}</span>}
          <span className="font-black tabular-nums">{r.score}</span>
        </li>
      ))}
    </ol>
  )
}

export function TimerBar({ remainingMs, totalMs }: { remainingMs: number; totalMs: number }) {
  const pct = totalMs > 0 ? Math.min(100, (remainingMs / totalMs) * 100) : 0
  const low = remainingMs <= 10_000
  return (
    <div role="timer" aria-label={`${Math.ceil(remainingMs / 1000)} seconds left`}>
      <div className="h-3 overflow-hidden rounded-full bg-panel2">
        <div className={`h-full ${low ? 'bg-rose-500' : 'bg-brand2'}`} style={{ width: pct + '%', transition: 'width .2s linear' }} />
      </div>
      <p className={`mt-1 text-right text-2xl font-black tabular-nums ${low ? 'text-rose-400' : ''}`}>{Math.ceil(remainingMs / 1000)}s</p>
    </div>
  )
}

export const OPTION_STYLES = [
  { shape: '▲', cls: 'bg-rose-600 text-white', sel: 'ring-4 ring-white' },
  { shape: '◆', cls: 'bg-blue-600 text-white', sel: 'ring-4 ring-white' },
  { shape: '●', cls: 'bg-amber-400 text-slate-950', sel: 'ring-4 ring-white' },
  { shape: '■', cls: 'bg-emerald-500 text-slate-950', sel: 'ring-4 ring-white' },
]
