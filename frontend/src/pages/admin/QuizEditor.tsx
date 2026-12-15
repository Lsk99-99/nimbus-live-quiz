import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { adminApi, uploadBank } from '../../lib/api'
import type { BankReport, PreviewQuestion, QuizSummary } from '../../lib/types'
import { BackgroundShapes, Button, Card, Empty, ErrorBox, Spinner } from '../../components/ui'

interface SessionRow { id: number; joinCode: string; status: string; timerSeconds: number }

export default function QuizEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [quiz, setQuiz] = useState<QuizSummary | null>(null)
  const [preview, setPreview] = useState<PreviewQuestion[] | null>(null)
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [report, setReport] = useState<BankReport | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [timer, setTimer] = useState(60)

  const load = useCallback(async () => {
    try {
      const list = await adminApi<QuizSummary[]>('/api/admin/quizzes')
      const q = list.find((x) => String(x.id) === id) ?? null
      if (!q) { setError('Quiz not found'); return }
      setQuiz(q); setTimer(q.timerSeconds)
      setPreview(await adminApi<PreviewQuestion[]>(`/api/admin/quizzes/${id}/questions`))
      setSessions(await adminApi<SessionRow[]>(`/api/admin/quizzes/${id}/sessions`))
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load') }
  }, [id])
  useEffect(() => { void load() }, [load])

  async function run(kind: 'validate' | 'upload') {
    const file = fileRef.current?.files?.[0]
    if (!file) { setError('Choose a .json or .csv file first'); return }
    setBusy(true); setError(''); setReport(null)
    try {
      const r = await uploadBank(`/api/admin/quizzes/${id}/questions` + (kind === 'validate' ? '/validate' : ''), file)
      setReport(r)
      if (kind === 'upload' && r.ok) await load()
    } catch (e) { setError(e instanceof Error ? e.message : 'Upload failed') }
    finally { setBusy(false) }
  }

  async function createSession() {
    setBusy(true); setError('')
    try {
      const s = await adminApi<{ id: number }>(`/api/admin/quizzes/${id}/sessions`, { method: 'POST', body: JSON.stringify({ timerSeconds: timer }) })
      nav('/admin/sessions/' + s.id)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create session'); setBusy(false) }
  }

  if (!quiz && !error) return <Spinner />
  return (
    <>
    <BackgroundShapes />
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link to="/admin" className="text-brand2">← All quizzes</Link>
      <h1 className="mb-6 mt-2 text-3xl font-black">{quiz?.title}</h1>
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}

      <Card className="mb-6">
        <h2 className="mb-1 text-xl font-bold">Question bank</h2>
        <p className="mb-3 text-sm text-slate-400">
          JSON <code>{'{"questions":[{"question","options":[4],"correctAnswer"}]}'}</code> or CSV with header
          <code> id,question,option1,option2,option3,option4,correctAnswer</code>. Max 2 MB, 200 questions.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input ref={fileRef} type="file" accept=".json,.csv" disabled={quiz?.locked} aria-label="Question bank file"
            className="min-w-0 flex-1 rounded-xl border border-line bg-ink p-2 text-sm" />
          <Button tone="ghost" disabled={busy || quiz?.locked} onClick={() => run('validate')}>Validate only</Button>
          <Button disabled={busy || quiz?.locked} onClick={() => run('upload')}>Upload</Button>
        </div>
        {quiz?.locked && <p className="mt-3 text-amber-300">This quiz already has games, so its questions are locked. Create a new quiz to change them.</p>}
        {report && report.ok && <p role="status" className="mt-3 text-emerald-300">✓ {report.count} questions look valid.</p>}
        {report && !report.ok && (
          <div role="alert" className="mt-3 rounded-xl border border-rose-500/60 bg-rose-950/50 p-4">
            <p className="mb-2 font-bold text-rose-100">File rejected, nothing was saved:</p>
            <ul className="list-disc space-y-1 pl-5 text-rose-100">{report.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </div>
        )}
      </Card>

      <Card className="mb-6">
        <h2 className="mb-3 text-xl font-bold">Preview {preview ? `(${preview.length})` : ''}</h2>
        {!preview && <Spinner />}
        {preview && preview.length === 0 && <Empty>No questions uploaded yet.</Empty>}
        <ol className="space-y-4">
          {preview?.map((q) => (
            <li key={q.id} className="rounded-xl border border-line bg-panel2/50 p-4">
              <p className="mb-2 font-semibold">{q.position}. {q.text} <span className="text-xs text-slate-400">({q.id})</span></p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {q.options.map((o, i) => (
                  <li key={i} className={`rounded-lg px-3 py-2 ${i === q.correctIndex ? 'bg-emerald-600/30 text-emerald-100 ring-1 ring-emerald-400' : 'bg-ink'}`}>
                    {i === q.correctIndex ? '✓ ' : ''}{o}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-3 text-xl font-bold">Start a game</h2>
        <div className="flex flex-wrap items-center gap-3">
          <select value={timer} onChange={(e) => setTimer(Number(e.target.value))} aria-label="Time per question"
            className="rounded-xl border border-line bg-ink px-4 py-3">
            <option value={60}>60 seconds per question</option>
            <option value={120}>120 seconds per question</option>
          </select>
          <Button disabled={busy || !preview || preview.length === 0} onClick={createSession}>Create game lobby</Button>
        </div>
        {sessions.length > 0 && (
          <ul className="mt-4 space-y-2">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-xl bg-panel2/60 px-4 py-2">
                <span>Code <b className="tracking-widest">{s.joinCode}</b> · {s.status.replace('_', ' ').toLowerCase()} · {s.timerSeconds}s</span>
                <Link to={'/admin/sessions/' + s.id} className="text-brand2">Open</Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
    </>
  )
}
