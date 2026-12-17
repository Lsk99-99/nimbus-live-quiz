import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ApiError, playerApi, playerToken } from '../../lib/api'
import type { BoardRow, PlayerState, QuestionView } from '../../lib/types'
import { useGameSocket, type GameEvent } from '../../lib/socket'
import { useCountdown } from '../../lib/time'
import { loadHistory, saveResult, stats, type Stats } from '../../lib/history'
import {
  Avatar, BackgroundShapes, Button, Card, ConnectionDot, Confetti, CountUp, ErrorBox, Leaderboard, OPTION_STYLES, Spinner, TimerRing,
} from '../../components/ui'
import Welcome from '../../components/Welcome'
import { useFirstQuestionSound, useLeaderboardSound } from '../../lib/sound'
import GetReady from '../../components/GetReady'

interface Joiner { id: number; name: string }

export default function Play() {
  const code = (useParams().code ?? '').toUpperCase()
  const nav = useNavigate()
  const location = useLocation()
  const token = playerToken.get(code)
  const [st, setSt] = useState<PlayerState | null>(null)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [joiners, setJoiners] = useState<Joiner[]>([])
  const [welcome, setWelcome] = useState(Boolean((location.state as { welcome?: boolean } | null)?.welcome))
  const [record, setRecord] = useState<Stats | null>(null)
  const [introDone, setIntroDone] = useState<number | null>(null) // question id whose intro already played
  const myName = useRef('')
  const saved = useRef(false)
  const joinSeq = useRef(0)
  const evtSeq = useRef(0)   // bumped on every live event
  const latest = useRef<{ st: PlayerState | null; offset: number }>({ st: null, offset: 0 })

  const load = useCallback(async (retry = 1): Promise<void> => {
    try {
      const seq = evtSeq.current
      const s = await playerApi<PlayerState>('/api/play/state', code)
      if (seq !== evtSeq.current && retry > 0) return load(retry - 1) // a newer event arrived meanwhile: fetch again
      setOffset(s.serverNowMs - Date.now())
      myName.current = s.you.name
      setSt(s); setFatal('')
      if (s.phase !== 'QUESTION') setSelected(null)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { playerToken.clear(code); nav('/j/' + code, { replace: true }); return }
      setFatal(e instanceof Error ? e.message : 'Could not load game')
    }
  }, [code, nav])

  useEffect(() => { if (!token) nav('/j/' + code, { replace: true }); else void load() }, [token, code, nav, load])

  const endWelcome = useCallback(() => {
    setWelcome(false)
    nav(location.pathname, { replace: true, state: null }) // a reload must not replay the animation
  }, [nav, location.pathname])

  const onEvent = useCallback((e: GameEvent) => {
    evtSeq.current++
    if (e.type === 'PLAYER_JOINED') {
      const name = String(e.name ?? '')
      if (name && name !== myName.current) {
        setJoiners((prev) => [{ id: ++joinSeq.current, name }, ...prev].slice(0, 14))
      }
    }
    if (e.type === 'QUESTION_STARTED') {
      setOffset(Number(e.serverNowMs) - Date.now())
      setSelected(null)
      setError('')
    }
    if (e.type === 'TIMER_UPDATED') setOffset(Number(e.serverNowMs) - Date.now())

    setSt((prev) => {
      if (!prev) return prev
      switch (e.type) {
        case 'PLAYER_JOINED':
        case 'PLAYER_DISCONNECTED':
          return { ...prev, playerCount: Number(e.playerCount) }
        case 'QUESTION_STARTED':
          return {
            ...prev, phase: 'QUESTION', status: 'QUESTION_ACTIVE', question: e.question as QuestionView,
            startedAtMs: Number(e.startedAtMs), deadlineMs: Number(e.deadlineMs),
            yourOption: null, correctIndex: undefined, points: undefined, correct: undefined,
          }
        case 'TIMER_UPDATED':
          return { ...prev, deadlineMs: Number(e.deadlineMs) }
        case 'QUESTION_COMPLETED':
          return { ...prev, phase: 'REVEAL', status: 'QUESTION_COMPLETED', correctIndex: Number(e.correctIndex), isLast: Boolean(e.isLast) }
        case 'PLAYER_RESULT':
          return {
            ...prev, points: Number(e.points), correct: Boolean(e.correct),
            yourOption: e.yourOption === null ? null : Number(e.yourOption),
            me: { rank: Number(e.rank), score: Number(e.totalScore), totalPlayers: Number(e.totalPlayers) },
          }
        case 'LEADERBOARD_UPDATED':
          return { ...prev, top: e.top as BoardRow[] }
        case 'GAME_FINISHED':
          return { ...prev, phase: 'FINISHED', status: 'FINISHED', top: e.top as BoardRow[] }
        case 'PLAYER_FINAL':
          return { ...prev, me: { rank: Number(e.rank), score: Number(e.totalScore), totalPlayers: Number(e.totalPlayers) } }
        default:
          return prev
      }
    })
  }, [])

  const connected = useGameSocket(!!token, {
    headers: { 'X-Player-Token': token ?? '' },
    topics: [`/topic/session/${code}`],
    userQueue: true,
    onEvent,
    onConnect: () => { void load() }, // always resync authoritative state after (re)connecting
  })

  const sound = useLeaderboardSound(st?.phase === 'REVEAL')
  useFirstQuestionSound(st?.phase === 'QUESTION' && st.question?.position === 0 ? st.startedAtMs : undefined, offset)
  const remainingRaw = useCountdown(st?.phase === 'QUESTION' || st?.phase === 'ANSWERED' ? st.deadlineMs : undefined, offset)
  const remaining = st ? Math.min(remainingRaw, st.timerSeconds * 1000) : remainingRaw

  latest.current = { st, offset }
  // Safety net for flaky mobile connections: if an event was missed, resync instead of waiting for a manual reload.
  useEffect(() => {
    const needsSync = () => {
      const { st: s, offset: o } = latest.current
      if (!s) return false
      if ((s.phase === 'QUESTION' || s.phase === 'ANSWERED') && s.deadlineMs && Date.now() + o > s.deadlineMs + 1200) return true
      if (s.phase === 'REVEAL' && (!s.top || s.top.length === 0 || !s.me)) return true
      return false
    }
    const id = window.setInterval(() => { if (document.visibilityState === 'visible' && needsSync()) void load() }, 1500)
    const wake = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake) }
  }, [load])

  // Save this player's result once the game is over (kept only in this browser).
  useEffect(() => {
    if (st?.phase !== 'FINISHED' || !st.me || saved.current) return
    saved.current = true
    const list = saveResult({
      code, title: st.title, name: st.you.name, rank: st.me.rank, score: st.me.score,
      totalPlayers: st.me.totalPlayers, at: Date.now(),
    })
    setRecord(stats(list))
  }, [st, code])
  useEffect(() => { if (st?.phase === 'FINISHED' && !record) setRecord(stats(loadHistory())) }, [st?.phase, record])

  async function submit() {
    if (selected === null || !st?.question || submitting) return
    setSubmitting(true); setError('')
    try {
      await playerApi('/api/play/answer', code, { method: 'POST', body: JSON.stringify({ questionId: st.question.id, optionIndex: selected }) })
      setSt((p) => (p && p.phase === 'QUESTION' && p.question?.id === st.question?.id ? { ...p, phase: 'ANSWERED', yourOption: selected } : p))
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not submit'
      if (e instanceof ApiError && e.code === 'ALREADY_ANSWERED') setSt((p) => (p && p.phase === 'QUESTION' ? { ...p, phase: 'ANSWERED' } : p))
      else setError(msg)
      // Closed question, or a network failure where the answer may still have been saved: ask the server what really happened.
      if (!(e instanceof ApiError) || e.code === 'QUESTION_CLOSED' || e.code === 'ALREADY_ANSWERED' || e.status >= 500) void load()
    } finally { setSubmitting(false) }
  }

  if (fatal && !st) return <div className="mx-auto max-w-md p-6"><ErrorBox message={fatal} onRetry={load} /></div>
  if (!st) return <Spinner label="Connecting" />

  const q = st.question
  const rank = st.me?.rank ?? 99
  return (
    <>
      <BackgroundShapes />
      {welcome && <Welcome name={st.you.name} title={st.title} players={Math.max(1, st.playerCount)} onDone={endWelcome} />}
      {!welcome && st.phase === 'QUESTION' && q && q.position === 0 && introDone !== q.id && (st.startedAtMs ?? 0) - (Date.now() + offset) > -500 && (
        <GetReady name={st.you.name} title={st.title} startedAtMs={st.startedAtMs ?? 0} offsetMs={offset} onDone={() => setIntroDone(q.id)} />
      )}
      <main className="mx-auto flex min-h-screen max-w-xl flex-col px-4 pb-6 pt-4">
        <header className="mb-4 flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2 font-bold"><Avatar name={st.you.name} size={32} /><span className="truncate">{st.you.name}</span></span>
          {st.me && st.phase !== 'LOBBY' && <span className="rounded-full border border-line bg-panel2 px-3 py-1 text-sm">#{st.me.rank} · {st.me.score} pts</span>}
          <span className="flex items-center gap-2">
            <button onClick={sound.toggle} aria-label={sound.muted ? 'Unmute sound' : 'Mute sound'} className="text-lg">{sound.muted ? '🔇' : '🔊'}</button>
            <ConnectionDot connected={connected} />
          </span>
        </header>

        {st.phase === 'LOBBY' && (
          <div className="my-auto">
            <Card className="pop text-center">
              <p className="text-sm uppercase tracking-widest text-slate-400">Lobby</p>
              <h1 className="my-2 text-3xl font-black">{st.title}</h1>
              <p className="text-xl text-brand2"><b><CountUp to={st.playerCount} /></b> player{st.playerCount === 1 ? '' : 's'} connected</p>
              <div className="shine-bar mx-auto mt-5 h-2 w-44 rounded-full bg-brand/60" />
              <p className="mt-4 text-slate-300">Waiting for the host to start the game…</p>
            </Card>
            {joiners.length > 0 && (
              <ul className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Players who just joined">
                {joiners.map((j) => (
                  <li key={j.id} className="chip-in flex items-center gap-2 rounded-full border border-line bg-panel/80 py-1 pl-1 pr-3 text-sm">
                    <Avatar name={j.name} size={24} />{j.name} joined
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {(st.phase === 'QUESTION' || st.phase === 'ANSWERED') && q && (
          <div key={q.id} className="pop flex flex-1 flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-slate-400">Question {q.position + 1} of {q.total}</p>
                <div className="mt-1 flex gap-1">
                  {Array.from({ length: q.total }, (_, i) => (
                    <span key={i} className={`h-1.5 w-5 rounded-full ${i < q.position ? 'bg-brand' : i === q.position ? 'bg-brand2' : 'bg-panel2'}`} />
                  )).slice(0, 20)}
                </div>
              </div>
              <TimerRing remainingMs={remaining} totalMs={st.timerSeconds * 1000} />
            </div>
            <h1 className="text-2xl font-bold leading-snug">{q.text}</h1>
            <div className="grid flex-1 content-start gap-3">
              {q.options.map((o, i) => {
                const chosen = (st.phase === 'ANSWERED' ? st.yourOption : selected) === i
                return (
                  <button key={i} disabled={st.phase === 'ANSWERED' || remaining <= 0} onClick={() => setSelected(i)} aria-pressed={chosen}
                    style={{ ['--i' as string]: i }}
                    className={`rise flex min-h-16 items-center gap-3 rounded-2xl px-4 py-4 text-left text-lg font-extrabold transition duration-150 ${OPTION_STYLES[i].cls} ${
                      chosen ? OPTION_STYLES[i].sel : st.phase === 'ANSWERED' || selected !== null ? 'opacity-55 saturate-75' : ''
                    }`}>
                    <span aria-hidden className="opt-badge">{OPTION_STYLES[i].shape}</span><span className="relative">{o}</span>
                  </button>
                )
              })}
            </div>
            {error && <ErrorBox message={error} />}
            {st.phase === 'QUESTION' ? (
              <Button big tone="good" disabled={selected === null || submitting || remaining <= 0} onClick={submit}>
                {remaining <= 0 ? "Time's up" : submitting ? 'Submitting…' : 'Submit answer'}
              </Button>
            ) : (
              <Card className="pop text-center">
                <p className="text-lg font-bold text-emerald-300">✓ Answer locked in</p>
                <p className="text-slate-300">Waiting for other players…</p>
              </Card>
            )}
          </div>
        )}

        {st.phase === 'QUESTION' && !q && <Spinner label="Loading question" />}

        {st.phase === 'REVEAL' && q && (
          <div className="flex flex-col gap-4">
            {st.correct && <Confetti count={28} />}
            <Card className={`pop text-center ${st.yourOption == null ? '' : st.correct ? 'border-emerald-400' : 'border-rose-400 shake'}`}>
              <p className="text-4xl font-black">{st.yourOption == null ? "⏱ Time's up" : st.correct ? '✓ Correct!' : '✗ Not quite'}</p>
              <p className="mt-2 text-3xl font-black text-brand2">+<CountUp to={st.points ?? 0} /> pts</p>
              <p className="mt-2 text-slate-300">Correct answer: <b>{q.options[st.correctIndex ?? 0]}</b></p>
            </Card>
            {st.me && (
              <p className="rise text-center text-lg" style={{ ['--i' as string]: 2 }}>
                You are <b className="text-brand2">#{st.me.rank}</b> of {st.me.totalPlayers} with <b>{st.me.score}</b> points
              </p>
            )}
            <h2 className="text-lg font-bold">Leaderboard</h2>
            <Leaderboard rows={st.top ?? []} highlightId={st.you.id} />
            <p className="text-center text-slate-400">{st.isLast ? 'Waiting for the final results…' : 'Waiting for the host to continue…'}</p>
          </div>
        )}

        {st.phase === 'FINISHED' && (
          <div className="flex flex-col gap-4">
            {rank <= 3 && <Confetti count={64} />}
            <Card className="pop text-center">
              <p className="text-sm uppercase tracking-widest text-slate-400">Game over</p>
              <p className="my-1 text-6xl">{rank === 1 ? '🏆' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🎮'}</p>
              <p className="text-6xl font-black text-brand2">#{st.me?.rank ?? '–'}</p>
              <p className="mt-2 text-xl">{st.me?.score ?? 0} points{st.me ? ` · out of ${st.me.totalPlayers} players` : ''}</p>
              {rank === 1 && <p className="mt-2 font-bold text-amber-300">You won the game! 🎉</p>}
            </Card>
            {record && record.games > 0 && (
              <Card className="rise text-center" >
                <p className="mb-2 text-sm uppercase tracking-widest text-slate-400">Your record on this device</p>
                <div className="grid grid-cols-3 gap-2">
                  <div><p className="text-2xl font-black">{record.games}</p><p className="text-xs text-slate-400">games</p></div>
                  <div><p className="text-2xl font-black text-amber-300">{record.wins}</p><p className="text-xs text-slate-400">wins</p></div>
                  <div><p className="text-2xl font-black">#{record.bestRank}</p><p className="text-xs text-slate-400">best rank</p></div>
                </div>
              </Card>
            )}
            <h2 className="text-lg font-bold">Top players</h2>
            <Leaderboard rows={st.top ?? []} highlightId={st.you.id} />
            <Button tone="ghost" onClick={() => nav('/')}>Join another game</Button>
          </div>
        )}
      </main>
    </>
  )
}
