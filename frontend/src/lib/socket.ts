import { Client } from '@stomp/stompjs'
import { useEffect, useRef, useState } from 'react'

export type GameEvent = { type: string; [k: string]: unknown }

interface Options {
  headers: Record<string, string>
  topics: string[]
  /** Also subscribe to this user's private queue (player results). */
  userQueue: boolean
  onEvent: (e: GameEvent) => void
  /** Called on every (re)connect: refetch authoritative state here. */
  onConnect: () => void
}

function wsUrl(): string {
  const override = import.meta.env.VITE_WS_URL as string | undefined
  if (override) return override
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'
}

/** STOMP connection with automatic reconnect. Returns whether the socket is currently connected. */
export function useGameSocket(enabled: boolean, opts: Options): boolean {
  const [connected, setConnected] = useState(false)
  const latest = useRef(opts)
  latest.current = opts
  const key = JSON.stringify([opts.headers, opts.topics, opts.userQueue])

  useEffect(() => {
    if (!enabled) return
    const client = new Client({
      brokerURL: wsUrl(),
      connectHeaders: latest.current.headers,
      reconnectDelay: 2000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        setConnected(true)
        const handle = (m: { body: string }) => {
          try { latest.current.onEvent(JSON.parse(m.body) as GameEvent) } catch { /* ignore malformed frame */ }
        }
        for (const t of latest.current.topics) client.subscribe(t, handle)
        if (latest.current.userQueue) client.subscribe('/user/queue/events', handle)
        latest.current.onConnect()
      },
      onWebSocketClose: () => setConnected(false),
      onStompError: () => setConnected(false),
    })
    client.activate()
    return () => { setConnected(false); void client.deactivate() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key])

  return connected
}
