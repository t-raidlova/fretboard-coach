// Saved state lives only in this browser's localStorage. Whatever is read back is validated
// field by field: broken or tampered data is dropped, never trusted.
import { DEFAULT_FRET, MAX_FRET, MIN_FRET } from './lessons'
import type { NoteStats, Progress } from './progress'

export type InputMode = 'tap' | 'play'

export type Saved = {
  progress: Progress
  maxFret: number // lessons go from the open string up to this fret
  input: InputMode
  deviceId: string // chosen audio input; '' = default
}

export const EMPTY: Saved = { progress: {}, maxFret: DEFAULT_FRET, input: 'tap', deviceId: '' }

const KEY = 'fretboard-coach:v1'
const MAX_NOTES = 500

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const count = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 1_000_000 ? (v as number) : null)

function parseStats(v: unknown): NoteStats | null {
  if (!isRecord(v)) return null
  const streak = count(v.streak)
  const misses = count(v.misses)
  const seen = count(v.seen)
  return streak === null || misses === null || seen === null ? null : { streak, misses, seen }
}

export function parseSaved(raw: unknown): Saved {
  if (!isRecord(raw)) return EMPTY
  const progress: Progress = {}
  if (isRecord(raw.progress)) {
    for (const [key, value] of Object.entries(raw.progress).slice(0, MAX_NOTES)) {
      const stats = parseStats(value)
      const m = /^(\d{1,2}):(\d{1,2})$/.exec(key)
      // string:fret, within what any instrument here can have (up to 12 strings, 24 frets)
      if (m && Number(m[1]) < 12 && Number(m[2]) <= 24 && stats) progress[key] = stats
    }
  }
  const maxFret = Number.isSafeInteger(raw.maxFret) && (raw.maxFret as number) >= MIN_FRET && (raw.maxFret as number) <= MAX_FRET ? (raw.maxFret as number) : DEFAULT_FRET
  const input: InputMode = raw.input === 'play' ? 'play' : 'tap'
  // Device ids are opaque browser tokens; keep only a sane length and character set.
  const deviceId = typeof raw.deviceId === 'string' && /^[\w+/=-]{0,200}$/.test(raw.deviceId) ? raw.deviceId : ''
  return { progress, maxFret, input, deviceId }
}

export function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY)
    return raw === null ? EMPTY : parseSaved(JSON.parse(raw))
  } catch {
    return EMPTY // storage blocked or JSON broken
  }
}

export function save(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    // Storage full or blocked (private mode): the app still works for this visit.
  }
}
