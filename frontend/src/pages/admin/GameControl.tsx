import { copyText } from '../../lib/clipboard'
import { useFirstQuestionSound, useLeaderboardSound } from '../../lib/sound'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { adminApi, adminToken } from '../../lib/api'
import type { AdminState } from '../../lib/types'
import { useGameSocket, type GameEvent } from '../../lib/socket'
import { useCountdown } from '../../lib/time'
import { Avatar, BackgroundShapes, Button, Card, ConnectionDot, Confetti, Empty, ErrorBox, Leaderboard, OPTION_STYLES, Spinner, TimerBar } from '../../components/ui'

export default function GameControl() {
  const { id } = useParams()
  const [s, setS] = useState<AdminState | null>(null)
  const [offset, setOffset] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    try {
      const st = await adminApi<AdminState>('/api/admin/sessions/' + id)
      setOffset(st.serverNowMs - Date.now())
      setS(st); setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load game') }
  }, [id])
  useEffect(() => { void load() }, [load])

  // Coalesce bursts of events into one refetch; the admin is a single client so this is cheap.
  const refresh = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { void load() }, 120)
  }, [load])

  const code = s?.joinCode
  const connected = useGameSocket(!!code, {
    headers: { Authorization: 'Bearer ' + (adminToken.get() ?? '') },
    topics: code ? [`/topic/session/${code}`, `/topic/session/${code}/admin`] : [],
    userQueue: false,
    onConnect: () => { void load() },
    onEvent: (e: GameEvent) => {
      if (e.type === 'ANSWER_SUBMITTED') {
        setS((prev) => (prev ? { ...prev, answered: Number(e.answered) } : prev))
      } else refresh()
    },
  })

  // Safety net: resync if the end-of-question event was missed, and when the tab wakes up.
  const latest = useRef({ s, offset })
  latest.current = { s, offset }
  useEffect(() => {
    const id = window.setInterval(() => {
      const { s: cur, offset: o } = latest.current
      if (document.visibilityState === 'visible' && cur?.status === 'QUESTION_ACTIVE' && cur.deadlineMs && Date.now() + o > cur.deadlineMs + 1500) void load()
    }, 1500)
    const wake = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', wake)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', wake) }
  }, [load])

  const sound = useLeaderboardSound(s?.status === 'QUESTION_COMPLETED')
  useFirstQuestionSound(s?.status === 'QUESTION_ACTIVE' && s.position === 0 ? s.startedAtMs : undefined, offset)
  const remainingRaw = useCountdown(s?.status === 'QUESTION_ACTIVE' ? s.deadlineMs : undefined, offset)
  const remaining = s ? Math.min(remainingRaw, s.timerSeconds * 1000) : remainingRaw

  async function act(action: 'start' | 'next' | 'finish') {
    if (action === 'finish' && !confirm('End the game now for everyone?')) return
    setBusy(true); setError('')
    try { setS(await adminApi<AdminState>(`/api/admin/sessions/${id}/${action}`, { method: 'POST' })) }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed') }
    finally { setBusy(false) }
  }

  if (!s) return error ? <div className="mx-auto max-w-xl p-6"><ErrorBox message={error} onRetry={load} /></div> : <Spinner label="Loading game" />

  const joinUrl = `${location.origin}/j/${s.joinCode}`
  const q = s.question
  const copy = async () => {
    if (await copyText(joinUrl)) { setCopied(true); window.setTimeout(() => setCopied(false), 1500) }
    else window.prompt('Copy this link:', joinUrl) // last resort: let the host copy it by hand
  }

  return (
    <>
    <BackgroundShapes />
    <main className="mx-auto max-w-6xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin" className="text-sm text-brand2">← Dashboard</Link>
          <h1 className="text-3xl font-black">{s.title}</h1>
        </div>
        <span className="flex items-center gap-3">
          <button onClick={sound.toggle} aria-label={sound.muted ? 'Unmute sound' : 'Mute sound'} className="text-xl">{sound.muted ? '🔇' : '🔊'}</button>
          <ConnectionDot connected={connected} />
        </span>
      </header>
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}

      {s.status === 'LOBBY' && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card className="text-center">
            <p className="text-sm uppercase tracking-widest text-slate-400">Join code</p>
            <p className="my-2 text-6xl font-black tracking-[0.2em] text-brand2">{s.joinCode}</p>
            <div className="mx-auto my-4 w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={joinUrl} size={220} /></div>
            <p className="break-all text-sm text-slate-300">{joinUrl}</p>
            <Button tone="ghost" className="mt-3" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</Button>
          </Card>
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">Players ({s.connectedCount} connected / {s.players.length} joined)</h2>
              <Button big tone="good" disabled={busy || s.players.length === 0} onClick={() => act('start')}>Start game</Button>
            </div>
            {s.players.length === 0 ? <Empty>Waiting for players to scan the QR code…</Empty> : (
              <ul className="flex flex-wrap gap-2">
                {s.players.map((p) => (
                  <li key={p.id} className={`rounded-full border px-3 py-1.5 ${p.connected ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-line opacity-60'}`}>
                    <span className={`mr-2 inline-block h-2 w-2 rounded-full ${p.connected ? 'bg-emerald-400' : 'bg-slate-500'}`} />{p.name}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-sm text-slate-400">{s.timerSeconds} seconds per question · {s.total} questions</p>
          </Card>
        </div>
      )}

      {(s.status === 'QUESTION_ACTIVE' || s.status === 'QUESTION_COMPLETED') && q && (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <Card>
            <p className="mb-2 text-sm text-slate-400">Question {s.position + 1} of {s.total}</p>
            <h2 className="mb-4 text-2xl font-bold">{q.text}</h2>
            <ul className="mb-5 grid gap-3 sm:grid-cols-2">
              {q.options.map((o, i) => (
                <li key={i} className={`flex items-center gap-3 rounded-xl px-4 py-3 font-semibold ${OPTION_STYLES[i].cls} ${s.status === 'QUESTION_COMPLETED' ? (i === q.correctIndex ? 'ring-4 ring-white' : 'opacity-50') : ''}`}>
                  <span aria-hidden>{OPTION_STYLES[i].shape}</span><span>{o}</span>{s.status === 'QUESTION_COMPLETED' && i === q.correctIndex && <span className="ml-auto">✓</span>}
                </li>
              ))}
            </ul>
            {s.status === 'QUESTION_ACTIVE' ? (
              <>
                {s.startedAtMs && s.startedAtMs > Date.now() + offset
                  ? <p className="mb-2 text-brand2">🎬 Players are watching the “Get ready” intro…</p> : null}
                <TimerBar remainingMs={remaining} totalMs={s.timerSeconds * 1000} />
                <p className="mt-3 text-lg">Answered: <b>{s.answered ?? 0}</b> / {s.connectedCount} connected ({s.players.length} joined)</p>
              </>
            ) : <p className="text-lg text-emerald-300">Question closed. Scores are updated.</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button big disabled={busy || s.status !== 'QUESTION_COMPLETED'} onClick={() => act('next')}>
                {s.isLast ? 'Show final results' : 'Next question'}
              </Button>
              <Button tone="danger" disabled={busy} onClick={() => act('finish')}>End game</Button>
            </div>
          </Card>
          <Card>
            <h2 className="mb-3 text-xl font-bold">Leaderboard</h2>
            <Leaderboard rows={(s.top ?? []).slice(0, 10)} showTime />
          </Card>
        </div>
      )}

      {s.status === 'FINISHED' && (
        <div>
          <Confetti count={80} />
          <h2 className="pop mb-1 text-center text-4xl font-black">🏆 <span className="grad-text">Final results</span></h2>
          <p className="mb-6 text-center text-slate-400">Ranked by score, then by total answer time</p>
          <div className="mx-auto mb-6 grid max-w-2xl grid-cols-3 items-end gap-3 text-center">
            {[1, 0, 2].map((idx) => {
              const r = s.top?.[idx]
              if (!r) return <div key={idx} />
              const h = idx === 0 ? 'h-40' : idx === 1 ? 'h-32' : 'h-24'
              return (
                <div key={idx} className="rise" style={{ ['--i' as string]: idx === 0 ? 3 : idx === 1 ? 1 : 2 }}>
                  <div className="mb-1 flex justify-center"><Avatar name={r.name} size={idx === 0 ? 56 : 44} /></div>
                  <p className="truncate font-bold">{r.name}</p>
                  <p className="text-sm text-slate-300">{r.score} pts</p>
                  <div className={`mt-2 flex ${h} items-start justify-center rounded-t-2xl bg-gradient-to-b from-brand to-[#7a1d4f] pt-3 text-3xl font-black`}>{r.rank}</div>
                </div>
              )
            })}
          </div>
          <Card className="mx-auto max-w-2xl"><Leaderboard rows={s.top ?? []} showTime /></Card>
        </div>
      )}
    </main>
    </>
  )
}
