import { useEffect, useState } from 'react'

/**
 * Countdown derived from a server deadline. `offsetMs` = serverNow - clientNow measured when the
 * message arrived, so the display is correct even if the phone's clock is wrong.
 * Nothing ticks over the network: this only re-renders locally.
 */
export function useCountdown(deadlineMs: number | undefined, offsetMs: number): number {
  const calc = () => (deadlineMs ? Math.max(0, deadlineMs - (Date.now() + offsetMs)) : 0)
  const [ms, setMs] = useState(calc)
  useEffect(() => {
    setMs(calc())
    if (!deadlineMs) return
    const id = window.setInterval(() => setMs(calc()), 200)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineMs, offsetMs])
  return ms
}

export const fmtSeconds = (ms: number) => Math.ceil(ms / 1000)
export const fmtTime = (ms: number) => (ms / 1000).toFixed(1) + 's'
