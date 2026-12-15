import { useEffect, useState } from 'react'
import { Avatar, CountUp } from './ui'

/**
 * Full-screen entrance animation shown once right after a player joins.
 * Tap anywhere to skip; it also closes itself after a few seconds.
 */
export default function Welcome({ name, title, players, onDone }: { name: string; title: string; players: number; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const t1 = window.setTimeout(() => setLeaving(true), 2600)
    const t2 = window.setTimeout(onDone, 3050)
    return () => { window.clearTimeout(t1); window.clearTimeout(t2) }
  }, [onDone])

  const skip = () => { setLeaving(true); window.setTimeout(onDone, 350) }

  return (
    <div className={`splash ${leaving ? 'out' : ''}`} onClick={skip} role="dialog" aria-label={`Welcome ${name}`}>
      <div className="flex flex-col items-center">
        <p className="rise text-sm uppercase tracking-[0.3em] text-brand2" style={{ ['--i' as string]: 0 }}>You're in</p>
        <div className="avatar-hero pop my-6" style={{ width: 132, height: 132 }}>
          <Avatar name={name} size={132} />
        </div>
        <h1 className="rise text-5xl font-black leading-tight" style={{ ['--i' as string]: 3 }}>
          Welcome,<br /><span className="grad-text">{name}!</span>
        </h1>
        <p className="rise mt-3 max-w-xs text-slate-300" style={{ ['--i' as string]: 5 }}>{title}</p>
        <p className="rise mt-5 rounded-full border border-line bg-panel/70 px-4 py-1.5 text-sm" style={{ ['--i' as string]: 7 }}>
          <b className="text-brand2"><CountUp to={players} /></b> player{players === 1 ? '' : 's'} in the lobby
        </p>
        <p className="rise mt-8 text-xs text-slate-500" style={{ ['--i' as string]: 9 }}>Tap to continue</p>
      </div>
    </div>
  )
}
