// Load + correctness simulator. Needs Node >= 22 (built-in WebSocket) and a running backend.
//   BASE=http://localhost:8080 ADMIN_EMAIL=... ADMIN_PASSWORD=... PLAYERS=300 QUESTIONS=5 node loadtest/simulate.mjs
// It drives a whole game with real WebSocket + REST traffic and checks invariants, then prints measured numbers.
import { randomInt } from 'node:crypto'

const BASE = process.env.BASE ?? 'http://localhost:8080'
const WS = BASE.replace(/^http/, 'ws') + '/ws'
const N = Number(process.env.PLAYERS ?? 100)
const QS = Number(process.env.QUESTIONS ?? 5)
const EMAIL = process.env.ADMIN_EMAIL, PASSWORD = process.env.ADMIN_PASSWORD
if (!EMAIL || !PASSWORD) { console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD'); process.exit(2) }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN }
async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(BASE + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch {}
  return { status: r.status, body: j, text: t }
}

// ---- minimal STOMP over WebSocket
function stompConnect(headers, subs, onFrame) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS, ['v12.stomp'])
    const frame = (cmd, h, body = '') => ws.send(cmd + '\n' + Object.entries(h).map(([k, v]) => `${k}:${v}`).join('\n') + '\n\n' + body + '\0')
    let ok = false
    ws.onopen = () => frame('CONNECT', { 'accept-version': '1.2', 'heart-beat': '0,0', ...headers })
    ws.onerror = () => reject(new Error('ws error'))
    ws.onclose = () => { if (!ok) reject(new Error('closed before CONNECTED')) }
    ws.onmessage = (ev) => {
      for (const raw of String(ev.data).split('\0')) {
        const t = raw.replace(/^\n+/, ''); if (!t) continue
        const [head, ...rest] = t.split('\n\n'); const lines = head.split('\n'); const cmd = lines[0]
        if (cmd === 'CONNECTED') { ok = true; subs.forEach((d, i) => frame('SUBSCRIBE', { id: 's' + i, destination: d })); resolve({ ws, close: () => ws.close() }) }
        else if (cmd === 'ERROR') reject(new Error('STOMP ERROR ' + lines.slice(1).join(' ')))
        else if (cmd === 'MESSAGE') { try { onFrame(JSON.parse(rest.join('\n\n'))) } catch {} }
      }
    }
  })
}

const t0 = Date.now()
const login = await api('/api/admin/login', { method: 'POST', body: { email: EMAIL, password: PASSWORD } })
if (login.status !== 200) { console.error('admin login failed', login.status); process.exit(1) }
const auth = { Authorization: 'Bearer ' + login.body.token }

const quiz = (await api('/api/admin/quizzes', { method: 'POST', headers: auth, body: { title: 'Load ' + Date.now(), timerSeconds: 60 } })).body
const bank = { questions: Array.from({ length: QS }, (_, i) => ({ question: `Q${i + 1}?`, options: ['A', 'B', 'C', 'D'], correctAnswer: ['A', 'B', 'C', 'D'][i % 4] })) }
const fd = new FormData(); fd.append('file', new Blob([JSON.stringify(bank)], { type: 'application/json' }), 'bank.json')
const up = await fetch(`${BASE}/api/admin/quizzes/${quiz.id}/questions`, { method: 'POST', headers: auth, body: fd })
if (up.status !== 200) { console.error('upload failed', up.status, await up.text()); process.exit(1) }
const sess = (await api(`/api/admin/quizzes/${quiz.id}/sessions`, { method: 'POST', headers: auth, body: { timerSeconds: 60 } })).body

// ---- players join (REST) in parallel, then open sockets
const players = Array.from({ length: N }, (_, i) => ({ name: 'P' + i, got: [], leaked: false, points: 0, sawFinal: null }))
const joinT = []
await Promise.all(players.map(async (p) => {
  const s = Date.now()
  const r = await api('/api/join', { method: 'POST', body: { code: sess.joinCode, name: p.name } })
  joinT.push(Date.now() - s)
  if (r.status !== 200) throw new Error('join failed ' + r.status + ' ' + r.text)
  p.token = r.body.token
}))
const startLat = []; const resultLat = []
let startedAt = 0
await Promise.all(players.map(async (p) => {
  p.sock = await stompConnect({ 'X-Player-Token': p.token }, [`/topic/session/${sess.joinCode}`, '/user/queue/events'], (e) => {
    p.got.push(e.type)
    if (e.type === 'QUESTION_STARTED') {
      if (JSON.stringify(e).includes('correctIndex')) p.leaked = true
      if (startedAt) startLat.push(Date.now() - startedAt)
      p.q = e.question
      // answer at a random moment in the first second; pick a random option
      const wait = Math.max(0, Number(e.startedAtMs) - Number(e.serverNowMs)) // first question starts after the intro
      setTimeout(async () => {
        p.choice = randomInt(0, 4)
        const s = Date.now()
        const r = await api('/api/play/answer', { method: 'POST', headers: { 'X-Player-Token': p.token }, body: { questionId: p.q.id, optionIndex: p.choice } })
        p.submitLat = (p.submitLat ?? []).concat(Date.now() - s)
        if (r.status !== 200) p.errors = (p.errors ?? []).concat(r.status + ':' + r.text)
      }, wait + randomInt(50, 1000))
    }
    if (e.type === 'PLAYER_RESULT') { p.points += e.points; p.lastTotal = e.totalScore }
    if (e.type === 'PLAYER_FINAL') p.sawFinal = e
  })
}))
console.log(`${N} players joined and connected in ${Date.now() - t0} ms`)

// ---- run the game
let adminState
const adminSock = await stompConnect(auth, [`/topic/session/${sess.joinCode}/admin`], () => {})
startedAt = Date.now()
await api(`/api/admin/sessions/${sess.id}/start`, { method: 'POST', headers: auth })
for (let q = 0; q < QS; q++) {
  // wait until the question has completed (all connected players answered -> early completion)
  const deadline = Date.now() + 70_000
  for (;;) {
    adminState = (await api(`/api/admin/sessions/${sess.id}`, { headers: auth })).body
    if (adminState.status === 'QUESTION_COMPLETED') break
    if (Date.now() > deadline) { console.error('question did not complete in time'); process.exit(1) }
    await sleep(200)
  }
  await sleep(300)
  if (q < QS - 1) { startedAt = Date.now(); await api(`/api/admin/sessions/${sess.id}/next`, { method: 'POST', headers: auth }) }
}
await api(`/api/admin/sessions/${sess.id}/next`, { method: 'POST', headers: auth })
await sleep(1500)
const final = (await api(`/api/admin/sessions/${sess.id}`, { headers: auth })).body

// ---- invariants
const failures = []
if (final.status !== 'FINISHED') failures.push('game not FINISHED: ' + final.status)
if (players.some((p) => p.leaked)) failures.push('correct answer leaked in QUESTION_STARTED')
const byName = new Map(final.top.map((r) => [r.name, r]))
for (const p of players) {
  const row = byName.get(p.name)
  if (!row) { failures.push(p.name + ' missing from leaderboard'); continue }
  if (row.score !== p.points) failures.push(`${p.name}: leaderboard ${row.score} != sum of PLAYER_RESULT ${p.points}`)
  if (p.errors) failures.push(`${p.name}: answer errors ${p.errors.join(',')}`)
  if (!p.sawFinal) failures.push(p.name + ' never got PLAYER_FINAL')
  if (row.score % 1 !== 0 || (row.score !== 0 && row.score < 500 * 1)) failures.push(p.name + ' implausible score ' + row.score)
}
for (let i = 1; i < final.top.length; i++) {
  const a = final.top[i - 1], b = final.top[i]
  if (a.score < b.score || (a.score === b.score && a.totalTimeMs > b.totalTimeMs)) failures.push(`leaderboard order broken at ${i}`)
}

const submit = players.flatMap((p) => p.submitLat ?? [])
console.log('\n=== measured results (this run only) ===')
console.log(`players: ${N}, questions: ${QS}, base: ${BASE}`)
console.log(`join REST latency ms   p50=${pct(joinT, .5)} p95=${pct(joinT, .95)} max=${Math.max(...joinT)}`)
console.log(`question delivery ms   p50=${pct(startLat, .5)} p95=${pct(startLat, .95)} max=${Math.max(...startLat)}  (start click -> QUESTION_STARTED received)`)
console.log(`answer REST latency ms p50=${pct(submit, .5)} p95=${pct(submit, .95)} max=${Math.max(...submit)}`)
console.log(`leaderboard rows: ${final.top.length}, top: ${final.top.slice(0, 3).map((r) => `${r.name}=${r.score}`).join(', ')}`)
console.log(failures.length ? `\nFAILED (${failures.length}):\n - ` + failures.slice(0, 20).join('\n - ') : '\nALL INVARIANTS PASSED')
players.forEach((p) => p.sock.close()); adminSock.close()
process.exit(failures.length ? 1 : 0)
