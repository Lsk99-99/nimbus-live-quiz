import { useEffect, useRef, useState } from 'react'
import { Avatar } from './ui'

/**
 * Cinematic "Get ready" intro shown to every player when the host clicks Start.
 * Timing comes from the server (`startedAtMs`), so every phone finishes at the same moment the
 * question clock starts: the animation never costs anyone answer time.
 *
 * Scenes: dark fade-in -> sunset sky with parallax hills and a rising balloon -> "Get ready" ->
 * the player's name -> 3 / 2 / 1 -> GO.
 */
export default function GetReady({ name, title, startedAtMs, offsetMs, onDone }: {
  name: string; title: string; startedAtMs: number; offsetMs: number; onDone: () => void
}) {
  const left = () => startedAtMs - (Date.now() + offsetMs)
  const [ms, setMs] = useState(left)
  const [leaving, setLeaving] = useState(false)
  const done = useRef(false)

  useEffect(() => {
    const id = window.setInterval(() => setMs(left()), 80)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAtMs, offsetMs])

  const finish = () => {
    if (done.current) return
    done.current = true
    setLeaving(true)
    window.setTimeout(onDone, 450)
  }
  useEffect(() => { if (ms <= -500) finish() })      // GO! stays for half a second
  useEffect(() => { if (left() <= -500) onDone() }, []) // reload long after the intro: skip it entirely
  // eslint-disable-next-line react-hooks/exhaustive-deps

  const count = ms > 0 ? Math.min(3, Math.ceil(ms / 1000)) : 0
  const stage = ms > 3000 ? (ms > 4000 ? 'ready' : 'name') : ms > 0 ? 'count' : 'go'

  return (
    <div className={`gr ${leaving ? 'out' : ''}`} role="dialog" aria-label={`Get ready ${name}`} aria-live="polite">
      <div className="gr-sky" />
      <div className="gr-sun" />
      <span className="gr-bird" style={{ top: '18%', animationDelay: '0s' }} />
      <span className="gr-bird" style={{ top: '26%', animationDelay: '1.4s', scale: '.7' }} />
      <span className="gr-balloon" />
      <div className="gr-hill gr-h3" /><div className="gr-hill gr-h2" /><div className="gr-hill gr-h1" />

      <div className="gr-content">
        {stage === 'ready' && (
          <div key="ready" className="gr-step">
            <p className="gr-small">{title}</p>
            <h1 className="gr-big">Get ready</h1>
          </div>
        )}
        {stage === 'name' && (
          <div key="name" className="gr-step">
            <div className="avatar-hero mx-auto mb-5" style={{ width: 112, height: 112 }}><Avatar name={name} size={112} /></div>
            <p className="gr-small">Good luck</p>
            <h1 className="gr-name">{name}</h1>
          </div>
        )}
        {stage === 'count' && <div key={count} className="gr-num">{count}</div>}
        {stage === 'go' && <div key="go" className="gr-num gr-go">GO!</div>}
      </div>
    </div>
  )
}
