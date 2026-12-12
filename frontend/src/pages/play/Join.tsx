import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { playerToken, publicApi } from '../../lib/api'
import { Button, Card, ErrorBox } from '../../components/ui'

export default function Join() {
  const params = useParams()
  const nav = useNavigate()
  const [code, setCode] = useState((params.code ?? '').toUpperCase())
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
      nav('/play/' + code)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not join') }
    finally { setBusy(false) }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-8">
      <h1 className="text-center text-5xl font-black tracking-tight">NIMBUS<span className="text-brand2"> Quiz</span></h1>
      <p className="mb-6 mt-2 text-center text-slate-300">{title ? `Joining “${title}”` : 'Enter the game code to play'}</p>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm text-slate-300">Game code</span>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
              inputMode="text" autoCapitalize="characters" autoComplete="off" required
              className="w-full rounded-xl border border-line bg-ink px-4 py-4 text-center text-3xl font-black tracking-[0.3em] outline-none focus:border-brand2" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-300">Your display name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} minLength={2} required autoComplete="nickname"
              className="w-full rounded-xl border border-line bg-ink px-4 py-4 text-xl outline-none focus:border-brand2" />
          </label>
          {error && <ErrorBox message={error} />}
          <Button type="submit" big disabled={busy || code.length < 4} className="w-full">{busy ? 'Joining…' : 'Join game'}</Button>
        </form>
      </Card>
    </main>
  )
}
