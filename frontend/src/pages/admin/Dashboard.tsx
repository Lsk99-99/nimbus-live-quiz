import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { adminApi, adminToken } from '../../lib/api'
import type { QuizSummary } from '../../lib/types'
import { BackgroundShapes, Button, Card, Empty, ErrorBox, Spinner } from '../../components/ui'

export default function Dashboard() {
  const nav = useNavigate()
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [timer, setTimer] = useState(60)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    setError('')
    adminApi<QuizSummary[]>('/api/admin/quizzes').then(setQuizzes).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const q = await adminApi<QuizSummary>('/api/admin/quizzes', { method: 'POST', body: JSON.stringify({ title, timerSeconds: timer }) })
      nav('/admin/quizzes/' + q.id)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create quiz') }
    finally { setBusy(false) }
  }

  async function remove(q: QuizSummary) {
    if (!confirm(`Delete "${q.title}" and all its games and results?`)) return
    try { await adminApi('/api/admin/quizzes/' + q.id, { method: 'DELETE' }); load() }
    catch (err) { setError(err instanceof Error ? err.message : 'Delete failed') }
  }

  return (
    <>
    <BackgroundShapes />
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-3xl font-black">NIMBUS <span className="grad-text">Admin</span></h1>
        <div className="flex gap-2">
          <Link to="/admin/history" className="rounded-2xl border border-line bg-panel2/80 px-4 py-2.5 font-bold hover:bg-line">🏆 Winners</Link>
          <Button tone="ghost" onClick={() => { adminToken.clear(); nav('/admin/login') }}>Sign out</Button>
        </div>
      </header>

      <Card className="mb-8">
        <h2 className="mb-3 text-xl font-bold">Create a quiz</h2>
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input required maxLength={200} placeholder="Quiz title" value={title} onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl border border-line bg-ink px-4 py-3 outline-none focus:border-brand2" />
          <select value={timer} onChange={(e) => setTimer(Number(e.target.value))} aria-label="Time per question"
            className="rounded-xl border border-line bg-ink px-4 py-3">
            <option value={60}>60 s per question</option>
            <option value={120}>120 s per question</option>
          </select>
          <Button type="submit" disabled={busy}>Create</Button>
        </form>
      </Card>

      {error && <ErrorBox message={error} onRetry={load} />}
      <h2 className="mb-3 text-xl font-bold">Your quizzes</h2>
      {!quizzes && !error && <Spinner />}
      {quizzes && quizzes.length === 0 && <Empty>No quizzes yet. Create one above, then upload a question bank.</Empty>}
      <ul className="space-y-3">
        {quizzes?.map((q) => (
          <li key={q.id}>
            <Card className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{q.title}</p>
                <p className="text-sm text-slate-400">{q.questionCount} questions · {q.timerSeconds}s default{q.locked ? ' · has games' : ''}</p>
              </div>
              <Link to={'/admin/quizzes/' + q.id} className="rounded-xl bg-brand px-4 py-2.5 font-bold">Open</Link>
              <Button tone="ghost" onClick={() => remove(q)}>Delete</Button>
            </Card>
          </li>
        ))}
      </ul>
    </main>
    </>
  )
}
