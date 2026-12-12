import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, playerApi, playerToken } from '../../lib/api'
import type { BoardRow, PlayerState, QuestionView } from '../../lib/types'
import { useGameSocket, type GameEvent } from '../../lib/socket'
import { useCountdown } from '../../lib/time'
import { Button, Card, ConnectionDot, ErrorBox, Leaderboard, OPTION_STYLES, Spinner, TimerBar } from '../../components/ui'

export default function Play() {
  const code = (useParams().code ?? '').toUpperCase()
  const nav = useNavigate()
  const token = playerToken.get(code)
  const [st, setSt] = useState<PlayerState | null>(null)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')

  const load = useCallback(async () => {
    try {
      const s = await playerApi<PlayerState>('/api/play/state', code)
      setOffset(s.serverNowMs - Date.now())
      setSt(s); setFatal('')
      if (s.phase !== 'QUESTION') setSelected(null)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { playerToken.clear(code); nav('/j/' + code, { replace: true }); return }
      setFatal(e instanceof Error ? e.message : 'Could not load game')
    }
  }, [code, nav])

  useEffect(() => { if (!token) nav('/j/' + code, { replace: true }); else void load() }, [token, code, nav, load])

  const onEvent = useCallback((e: GameEvent) => {
    setSt((prev) => {
      if (!prev) return prev
      switch (e.type) {
        case 'PLAYER_JOINED':
        case 'PLAYER_DISCONNECTED':
          return { ...prev, playerCount: Number(e.playerCount) }
        case 'QUESTION_STARTED': {
          setOffset(Number(e.serverNowMs) - Date.now())
          setSelected(null)
          return {
            ...prev, phase: 'QUESTION', status: 'QUESTION_ACTIVE', question: e.question as QuestionView,
            startedAtMs: Number(e.startedAtMs), deadlineMs: Number(e.deadlineMs),
            yourOption: null, correctIndex: undefined, points: undefined, correct: undefined,
          }
        }
        case 'TIMER_UPDATED':
          setOffset(Number(e.serverNowMs) - Date.now())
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

  const remaining = useCountdown(st?.phase === 'QUESTION' || st?.phase === 'ANSWERED' ? st.deadlineMs : undefined, offset)

  async function submit() {
    if (selected === null || !st?.question || submitting) return
    setSubmitting(true); setError('')
    try {
      await playerApi('/api/play/answer', code, { method: 'POST', body: JSON.stringify({ questionId: st.question.id, optionIndex: selected }) })
      setSt((p) => (p ? { ...p, phase: 'ANSWERED', yourOption: selected } : p))
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not submit'
      if (e instanceof ApiError && (e.code === 'ALREADY_ANSWERED')) setSt((p) => (p ? { ...p, phase: 'ANSWERED' } : p))
      else setError(msg)
      if (e instanceof ApiError && e.code === 'QUESTION_CLOSED') void load()
    } finally { setSubmitting(false) }
  }

  if (fatal && !st) return <div className="mx-auto max-w-md p-6"><ErrorBox message={fatal} onRetry={load} /></div>
  if (!st) return <Spinner label="Connecting" />

  const q = st.question
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col px-4 pb-6 pt-4">
      <header className="mb-4 flex items-center justify-between">
        <span className="truncate font-bold">{st.you.name}</span>
        {st.me && st.phase !== 'LOBBY' && <span className="rounded-full bg-panel2 px-3 py-1 text-sm">#{st.me.rank} · {st.me.score} pts</span>}
        <ConnectionDot connected={connected} />
      </header>

      {st.phase === 'LOBBY' && (
        <Card className="pop my-auto text-center">
          <p className="text-sm uppercase tracking-widest text-slate-400">You're in!</p>
          <h1 className="my-2 text-3xl font-black">{st.title}</h1>
          <p className="text-xl text-brand2">{st.playerCount} player{st.playerCount === 1 ? '' : 's'} connected</p>
          <p className="mt-4 text-slate-300">Waiting for the host to start the game…</p>
          <div className="mx-auto mt-6 h-2 w-40 animate-pulse rounded-full bg-brand" />
        </Card>
      )}

      {(st.phase === 'QUESTION' || st.phase === 'ANSWERED') && q && (
        <div className="pop flex flex-1 flex-col gap-4">
          <p className="text-sm text-slate-400">Question {q.position + 1} / {q.total}</p>
          <TimerBar remainingMs={remaining} totalMs={st.timerSeconds * 1000} />
          <h1 className="text-2xl font-bold leading-snug">{q.text}</h1>
          <div className="grid flex-1 content-start gap-3">
            {q.options.map((o, i) => {
              const chosen = (st.phase === 'ANSWERED' ? st.yourOption : selected) === i
              return (
                <button key={i} disabled={st.phase === 'ANSWERED' || remaining <= 0} onClick={() => setSelected(i)} aria-pressed={chosen}
                  className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-4 text-left text-lg font-bold transition ${OPTION_STYLES[i].cls} ${
                    chosen ? OPTION_STYLES[i].sel : st.phase === 'ANSWERED' || selected !== null ? 'opacity-50' : ''
                  }`}>
                  <span aria-hidden className="text-2xl">{OPTION_STYLES[i].shape}</span><span>{o}</span>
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
            <Card className="text-center"><p className="text-lg font-bold text-emerald-300">✓ Answer submitted</p><p className="text-slate-300">Waiting for other players…</p></Card>
          )}
        </div>
      )}

      {st.phase === 'QUESTION' && !q && <Spinner label="Loading question" />}

      {st.phase === 'REVEAL' && q && (
        <div className="pop flex flex-col gap-4">
          <Card className={`text-center ${st.yourOption == null ? '' : st.correct ? 'border-emerald-400' : 'border-rose-400'}`}>
            <p className="text-3xl font-black">{st.yourOption == null ? "⏱ Time's up" : st.correct ? '✓ Correct!' : '✗ Not quite'}</p>
            <p className="mt-1 text-xl">+{st.points ?? 0} points</p>
            <p className="mt-2 text-slate-300">Correct answer: <b>{q.options[st.correctIndex ?? 0]}</b></p>
          </Card>
          {st.me && <p className="text-center text-lg">You are <b className="text-brand2">#{st.me.rank}</b> of {st.me.totalPlayers} with <b>{st.me.score}</b> points</p>}
          <h2 className="text-lg font-bold">Leaderboard</h2>
          <Leaderboard rows={st.top ?? []} highlightId={st.you.id} />
          <p className="text-center text-slate-400">{st.isLast ? 'Waiting for the final results…' : 'Waiting for the host to continue…'}</p>
        </div>
      )}

      {st.phase === 'FINISHED' && (
        <div className="pop flex flex-col gap-4">
          <Card className="text-center">
            <p className="text-sm uppercase tracking-widest text-slate-400">Game over</p>
            <p className="my-2 text-6xl font-black text-brand2">#{st.me?.rank ?? '–'}</p>
            <p className="text-xl">{st.me?.score ?? 0} points{st.me ? ` · out of ${st.me.totalPlayers} players` : ''}</p>
          </Card>
          <h2 className="text-lg font-bold">Top players</h2>
          <Leaderboard rows={st.top ?? []} highlightId={st.you.id} />
        </div>
      )}
    </main>
  )
}
