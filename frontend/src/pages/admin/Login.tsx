import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApi, adminToken } from '../../lib/api'
import { BackgroundShapes, Button, Card, ErrorBox, LogoMark } from '../../components/ui'

export default function Login() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await adminApi<{ token: string }>('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) })
      adminToken.set(r.token)
      nav('/admin', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed')
    } finally { setBusy(false) }
  }

  return (
    <>
    <BackgroundShapes />
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <div className="pop mb-3 flex justify-center"><LogoMark size={60} /></div>
      <h1 className="mb-1 text-center text-4xl font-black tracking-tight">NIMBUS <span className="grad-text">Live Quiz</span></h1>
      <p className="mb-6 text-center text-slate-400">Admin console</p>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm text-slate-300">Email</span>
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-line bg-ink px-4 py-3 outline-none focus:border-brand2" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-300">Password</span>
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-line bg-ink px-4 py-3 outline-none focus:border-brand2" />
          </label>
          {error && <ErrorBox message={error} />}
          <Button type="submit" big disabled={busy} className="w-full">{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </Card>
    </main>
    </>
  )
}
