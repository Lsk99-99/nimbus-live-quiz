import { useEffect, useRef, useState } from 'react'

const SRC = import.meta.env.BASE_URL + 'sounds/leaderboard.mp3'
const KEY = 'quiz.sound.muted'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/** Plays the leaderboard tune in a loop while `active` is true (until the next question starts). */
export function useLeaderboardSound(active: boolean) {
  const [muted, setMuted] = useState(read)
  const audio = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    if (!active || muted) return
    const a = new Audio(SRC)
    a.loop = true
    audio.current = a
    a.play().catch(() => { /* autoplay blocked until the first tap: stay silent */ })
    return () => { a.pause(); a.src = ''; audio.current = null }
  }, [active, muted])

  const toggle = () => setMuted((m) => { const n = !m; try { localStorage.setItem(KEY, n ? '1' : '0') } catch { /* ignore */ } return n })
  return { muted, toggle }
}

/** Plays the "first question" sound once, at the moment question 1's clock starts (server time). */
export function useFirstQuestionSound(startedAtMs: number | undefined, offsetMs: number) {
  useEffect(() => {
    if (!startedAtMs || read()) return
    const wait = startedAtMs - (Date.now() + offsetMs)
    if (wait < -1500) return // reload long after the start: don't replay
    let a: HTMLAudioElement | null = null
    const id = window.setTimeout(() => {
      a = new Audio(import.meta.env.BASE_URL + 'sounds/first-question.mp3')
      a.play().catch(() => { /* autoplay blocked */ })
    }, Math.max(0, wait))
    return () => { window.clearTimeout(id); if (a) { a.pause(); a.src = '' } }
  }, [startedAtMs, offsetMs])
}
