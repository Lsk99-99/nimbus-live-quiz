import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { BoardRow } from '../lib/types'
import { fmtTime } from '../lib/time'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`glass rounded-3xl p-5 ${className}`}>{children}</div>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'ghost' | 'danger' | 'good'; big?: boolean }
export function Button({ tone = 'primary', big, className = '', ...p }: BtnProps) {
  const tones = {
    primary: 'bg-gradient-to-r from-brand to-[#5b8cff] text-white btn-glow',
    good: 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/25',
    danger: 'bg-rose-600 text-white hover:bg-rose-500',
    ghost: 'bg-panel2/80 text-slate-100 hover:bg-line border border-line',
  }
  return (
    <button
      {...p}
      className={`rounded-2xl font-bold transition duration-150 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand2 ${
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
    <div role="alert" className="shake rounded-2xl border border-rose-500/60 bg-rose-950/50 p-4 text-rose-100">
      <p>{message}</p>
      {onRetry && <Button tone="ghost" className="mt-3" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line p-6 text-center text-slate-400">{children}</p>
}

export function ConnectionDot({ connected }: { connected: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm" role="status" aria-live="polite">
      <span className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-pulse'}`} />
      <span className="text-slate-300">{connected ? 'Live' : 'Reconnecting…'}</span>
    </span>
  )
}

/* ---------- identity ---------- */

function hue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
  return h
}

export function Avatar({ name, size = 40, className = '' }: { name: string; size?: number; className?: string }) {
  const h = hue(name)
  const initial = (name.trim()[0] ?? '?').toUpperCase()
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full font-black text-white ${className}`}
      style={{
        width: size, height: size, fontSize: size * 0.46,
        background: `linear-gradient(135deg, hsl(${h} 80% 58%), hsl(${(h + 50) % 360} 80% 45%))`,
        boxShadow: `0 4px 14px hsl(${h} 80% 40% / .5)`,
      }}
    >
      {initial}
    </span>
  )
}

export function LogoMark({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c5cff" /><stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#lg)" />
      <path d="M22 44V20l22 24V20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function BackgroundShapes() {
  return <div className="bg-shapes" aria-hidden><i /><i /><i /><i /></div>
}

/* ---------- celebration ---------- */

const COLORS = ['#7c5cff', '#22d3ee', '#fbbf24', '#34d399', '#f472b6', '#60a5fa']

/** CSS-only confetti. Pieces are generated once per mount; the container is purely decorative. */
export function Confetti({ count = 44 }: { count?: number }) {
  const pieces = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      dx: (Math.random() - 0.5) * 220,
      rot: 360 + Math.random() * 540,
      d: 2.4 + Math.random() * 2.2,
      delay: Math.random() * 0.8,
      color: COLORS[i % COLORS.length],
    })),
    [count],
  )
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <span key={i} style={{
          left: p.left + '%', background: p.color,
          ['--dx' as string]: p.dx + 'px', ['--rot' as string]: p.rot + 'deg',
          ['--d' as string]: p.d + 's', ['--delay' as string]: p.delay + 's',
        }} />
      ))}
    </div>
  )
}

export function CountUp({ to, ms = 700 }: { to: number; ms?: number }) {
  const [v, setV] = useState(0)
  const raf = useRef(0)
  useEffect(() => {
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms)
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [to, ms])
  return <>{v}</>
}

export const MEDALS = ['🥇', '🥈', '🥉']

export function Leaderboard({ rows, highlightId, showTime }: { rows: BoardRow[]; highlightId?: number; showTime?: boolean }) {
  if (rows.length === 0) return <Empty>No scores yet</Empty>
  return (
    <ol className="space-y-2">
      {rows.map((r, i) => (
        <li
          key={r.playerId}
          style={{ ['--i' as string]: i }}
          className={`rise flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${
            r.playerId === highlightId ? 'border-brand2 bg-brand2/10 shadow-[0_0_18px_rgba(34,211,238,.25)]' : 'border-line bg-panel2/60'
          }`}
        >
          <span className="w-9 text-center text-xl font-black text-brand2">{r.rank <= 3 ? MEDALS[r.rank - 1] : r.rank}</span>
          <Avatar name={r.name} size={34} />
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
        <div className={`h-full rounded-full ${low ? 'bg-rose-500' : 'bg-gradient-to-r from-brand to-brand2'}`} style={{ width: pct + '%', transition: 'width .2s linear' }} />
      </div>
      <p className={`mt-1 text-right text-2xl font-black tabular-nums ${low ? 'text-rose-400' : ''}`}>{Math.ceil(remainingMs / 1000)}s</p>
    </div>
  )
}

/** Circular countdown for the player screen. */
export function TimerRing({ remainingMs, totalMs, size = 84 }: { remainingMs: number; totalMs: number; size?: number }) {
  const r = 38
  const c = 2 * Math.PI * r
  const frac = totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0
  const low = remainingMs <= 10_000
  return (
    <div role="timer" aria-label={`${Math.ceil(remainingMs / 1000)} seconds left`} className={`relative shrink-0 ${low ? 'shake' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 90 90" width={size} height={size} className="-rotate-90">
        <circle cx="45" cy="45" r={r} fill="none" stroke="#1c2547" strokeWidth="8" />
        <circle cx="45" cy="45" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
          stroke={low ? '#f43f5e' : '#22d3ee'} strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset .2s linear, stroke .3s' }} />
      </svg>
      <span className={`absolute inset-0 grid place-items-center text-2xl font-black tabular-nums ${low ? 'text-rose-400' : ''}`}>
        {Math.ceil(remainingMs / 1000)}
      </span>
    </div>
  )
}

export const OPTION_STYLES = [
  { shape: '▲', cls: 'bg-rose-600 text-white', sel: 'ring-4 ring-white scale-[1.02]' },
  { shape: '◆', cls: 'bg-blue-600 text-white', sel: 'ring-4 ring-white scale-[1.02]' },
  { shape: '●', cls: 'bg-amber-400 text-slate-950', sel: 'ring-4 ring-white scale-[1.02]' },
  { shape: '■', cls: 'bg-emerald-500 text-slate-950', sel: 'ring-4 ring-white scale-[1.02]' },
]
