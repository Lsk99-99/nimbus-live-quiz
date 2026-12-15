import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { playerToken, publicApi } from '../../lib/api'
import { loadHistory, stats } from '../../lib/history'
import { Avatar, BackgroundShapes, Button, Card, ErrorBox, LogoMark, MEDALS } from '../../components/ui'

export default function Join() {
  const params = useParams()
  const nav = useNavigate()
  const [code, setCode] = useState((params.code ?? '').toUpperCase())
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const history = loadHistory()
  const rec = stats(history)

  // Already joined from this device? Go straight back in.
  useEffect(() => { if (params.code && playerToken.get(params.code.toUpperCase())) nav('/play/' + params.code.toUpperCase(), { replace: true }) }, [params.code, nav])

  useEffect(() => {
    if (code.length < 4) { setTitle(''); return }
    const t = window.setTimeout(() => {
      publicApi<{ title: string; joinable: boolean }>('/api/sessions/' + encodeURIComponent(code))
        .then((i) => { setTitle(i.title); setError(i.joinable ? '' : 'This game has already started or ended.') })
        .catch(() => { setTitle(''); setError(code.length >= 6 ? 'Game not found. Check the code.' : '') })
    }, 300)
    return () => window.clearTimeout(t)
  }, [code])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await publicApi<{ token: string }>('/api/join', { method: 'POST', body: JSON.stringify({ code, name }) })
      playerToken.set(code, r.token)
      nav('/play/' + code, { state: { welcome: true } }) // triggers the welcome animation
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not join') }
    finally { setBusy(false) }
  }

  return (
    <>
      <BackgroundShapes />
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-8">
        <div className="pop mb-2 flex justify-center"><LogoMark size={64} /></div>
        <h1 className="rise text-center text-5xl font-black tracking-tight" style={{ ['--i' as string]: 1 }}>NIMBUS<span className="grad-text"> Quiz</span></h1>
        <p className="rise mb-6 mt-2 text-center text-slate-300" style={{ ['--i' as string]: 2 }}>
          {title ? `Joining “${title}”` : 'Enter the game code to play'}
        </p>
        <Card className="rise" >
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm text-slate-300">Game code</span>
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
                inputMode="text" autoCapitalize="characters" autoComplete="off" required
                className="w-full rounded-2xl border border-line bg-ink/80 px-4 py-4 text-center text-3xl font-black tracking-[0.3em] outline-none transition focus:border-brand2 focus:shadow-[0_0_0_3px_rgba(34,211,238,.25)]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-300">Your display name</span>
              <div className="flex items-center gap-3">
                <Avatar name={name || '?'} size={52} />
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} minLength={2} required autoComplete="nickname"
                  className="w-full rounded-2xl border border-line bg-ink/80 px-4 py-4 text-xl outline-none transition focus:border-brand2 focus:shadow-[0_0_0_3px_rgba(34,211,238,.25)]" />
              </div>
            </label>
            {error && <ErrorBox message={error} />}
            <Button type="submit" big disabled={busy || code.length < 4} className="w-full">{busy ? 'Joining…' : 'Join game'}</Button>
          </form>
        </Card>

        {history.length > 0 && (
          <Card className="rise mt-5" >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Your history</h2>
              <span className="text-sm text-slate-400">{rec.games} games · <span className="text-amber-300">{rec.wins} wins</span> · {rec.totalPoints} pts</span>
            </div>
            <ul className="space-y-2">
              {history.slice(0, 5).map((h) => (
                <li key={h.code} className="flex items-center gap-3 rounded-xl bg-panel2/60 px-3 py-2 text-sm">
                  <span className="w-7 text-center text-lg">{h.rank <= 3 ? MEDALS[h.rank - 1] : '#' + h.rank}</span>
                  <span className="min-w-0 flex-1 truncate">{h.title}</span>
                  <span className="text-slate-400">{h.score} pts</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </main>
    </>
  )
}
