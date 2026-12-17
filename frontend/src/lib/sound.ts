import { useEffect, useRef, useState } from 'react'

const KEY = 'quiz.sound.muted'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const url = (f: string) => import.meta.env.BASE_URL + 'sounds/' + f

/** One preloaded <audio> per file, so playback starts instantly instead of after a download. */
const cache = new Map<string, HTMLAudioElement>()
function el(file: string): HTMLAudioElement {
  let a = cache.get(file)
  if (!a) { a = new Audio(url(file)); a.preload = 'auto'; a.load(); cache.set(file, a) }
  return a
}
if (typeof window !== 'undefined') {
  el('leaderboard.mp3'); el('first-question.mp3')
  // Browsers only allow sound after a tap: unlock every sound silently on the first touch/click.
  const unlock = () => {
    cache.forEach((a) => { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false }).catch(() => { a.muted = false }) })
    window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock)
}

function fadeOutAndStop(a: HTMLAudioElement, ms = 350) {
  const start = a.volume, t0 = performance.now()
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms)
    a.volume = start * (1 - k)
    if (k < 1) requestAnimationFrame(step); else { a.pause(); a.currentTime = 0; a.volume = 1 }
  }
  requestAnimationFrame(step)
}

/** Plays the leaderboard tune in a loop while `active` is true; fades out as soon as it turns false. */
export function useLeaderboardSound(active: boolean) {
  const [muted, setMuted] = useState(read)
  const playing = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    if (!active || muted) return
    const a = el('leaderboard.mp3')
    a.loop = true; a.volume = 1; a.currentTime = 0
    playing.current = a
    a.play().catch(() => { /* blocked until the first tap */ })
    return () => { if (playing.current === a) fadeOutAndStop(a); playing.current = null }
  }, [active, muted])

  const toggle = () => setMuted((m) => { const n = !m; try { localStorage.setItem(KEY, n ? '1' : '0') } catch { /* ignore */ } return n })
  return { muted, toggle }
}

/** Plays the "first question" sound once, at the moment question 1's clock starts (server time). */
export function useFirstQuestionSound(startedAtMs: number | undefined, offsetMs: number) {
  const played = useRef<number | null>(null)
  useEffect(() => {
    if (!startedAtMs || played.current === startedAtMs || read()) return
    const wait = startedAtMs - (Date.now() + offsetMs)
    if (wait < -1500) { played.current = startedAtMs; return } // reload long after the start: don't replay
    const id = window.setTimeout(() => {
      played.current = startedAtMs
      const a = el('first-question.mp3'); a.loop = false; a.currentTime = 0; a.volume = 1
      a.play().catch(() => { /* blocked until the first tap */ })
    }, Math.max(0, wait))
    return () => window.clearTimeout(id)
  }, [startedAtMs, offsetMs])
}
