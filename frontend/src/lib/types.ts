export interface QuestionView { id: number; position: number; total: number; text: string; options: string[] }
export interface BoardRow { rank: number; playerId: number; name: string; score: number; totalTimeMs: number }
export type Phase = 'LOBBY' | 'QUESTION' | 'ANSWERED' | 'REVEAL' | 'FINISHED'

export interface PlayerState {
  title: string
  status: string
  timerSeconds: number
  total: number
  playerCount: number
  serverNowMs: number
  you: { id: number; name: string }
  phase: Phase
  question?: QuestionView
  startedAtMs?: number
  deadlineMs?: number
  yourOption?: number | null
  correctIndex?: number
  points?: number
  correct?: boolean
  isLast?: boolean
  top?: BoardRow[]
  me?: { rank: number; score: number; totalPlayers: number }
}

export interface AdminQuestion { id: number; text: string; options: string[]; correctIndex: number }
export interface AdminState {
  id: number
  joinCode: string
  title: string
  status: 'LOBBY' | 'QUESTION_ACTIVE' | 'QUESTION_COMPLETED' | 'FINISHED'
  timerSeconds: number
  total: number
  position: number
  serverNowMs: number
  players: { id: number; name: string; connected: boolean }[]
  connectedCount: number
  question?: AdminQuestion
  answered?: number
  startedAtMs?: number
  deadlineMs?: number
  isLast?: boolean
  top?: BoardRow[]
}

export interface QuizSummary { id: number; title: string; timerSeconds: number; questionCount: number; locked: boolean }
export interface PreviewQuestion { id: string; position: number; text: string; options: string[]; correctIndex: number }
export interface BankReport { ok: boolean; count: number; errors: string[] }

export interface HistoryItem {
  id: number
  title: string
  joinCode: string
  at: number
  playerCount: number
  top: { rank: number; name: string; score: number }[]
}
