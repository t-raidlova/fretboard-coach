// Saved state lives only in this browser's localStorage. Whatever is read back is validated
// field by field: broken or tampered data is dropped, never trusted.
import { DEFAULT_FRET, MAX_FRET, MIN_FRET } from './lessons'
import type { NoteStats, Progress } from './progress'
import { INSTRUMENTS, type InstrumentId } from './theory'

export type InputMode = 'tap' | 'play'

export type Saved = {
  instrument: InstrumentId
  progress: Record<InstrumentId, Progress>
  lastLesson: Record<InstrumentId, string> // id of the lesson practised last, '' = none yet
  maxFret: number // lessons go from the open string up to this fret
  input: InputMode
  deviceId: string // chosen audio input; '' = default
  connected: InstrumentId[] // set up and tuned once, so they can be connected again with one tap
  sound: boolean // the app says each note, dings when it is right and knocks when a played one is wrong; off until the player turns it on
}

export const EMPTY: Saved = { instrument: 'bass4', progress: { bass4: {}, bass5: {}, guitar: {} }, lastLesson: { bass4: '', bass5: '', guitar: '' }, maxFret: DEFAULT_FRET, input: 'tap', deviceId: '', connected: [], sound: false }

const KEY = 'fretboard-coach:v1'
const MAX_NOTES = 500

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const int = (v: unknown, min: number, max: number) => (Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null)
const count = (v: unknown) => int(v, 0, 1_000_000)

function parseStats(v: unknown): NoteStats | null {
  if (!isRecord(v)) return null
  const streak = count(v.streak)
  const misses = count(v.misses)
  const seen = count(v.seen)
  return streak === null || misses === null || seen === null ? null : { streak, misses, seen }
}

function parseProgress(raw: unknown, strings: number): Progress {
  const progress: Progress = {}
  if (!isRecord(raw)) return progress
  for (const [key, value] of Object.entries(raw).slice(0, MAX_NOTES)) {
    const stats = parseStats(value)
    const m = /^(\d{1,2}):(\d{1,2})$/.exec(key) // string:fret
    if (m && Number(m[1]) < strings && Number(m[2]) <= 24 && stats) progress[key] = stats
  }
  return progress
}

export function parseSaved(raw: unknown): Saved {
  if (!isRecord(raw)) return EMPTY
  const byInstrument = isRecord(raw.progress) ? raw.progress : {}
  const read = (id: InstrumentId) => parseProgress(byInstrument[id], INSTRUMENTS[id].tuning.length)
  // Before there was a choice, notes were saved without an instrument: they belong to the 4-string bass.
  const progress = { bass4: { ...parseProgress(byInstrument, 4), ...read('bass4') }, bass5: read('bass5'), guitar: read('guitar') }
  const last = isRecord(raw.lastLesson) ? raw.lastLesson : {}
  const lessonId = (id: InstrumentId) => (typeof last[id] === 'string' && /^\w{1,3}$/.test(last[id]) ? last[id] : '')
  const lastLesson = { bass4: lessonId('bass4'), bass5: lessonId('bass5'), guitar: lessonId('guitar') }
  const instrument = typeof raw.instrument === 'string' && Object.hasOwn(INSTRUMENTS, raw.instrument) ? (raw.instrument as InstrumentId) : EMPTY.instrument
  const maxFret = int(raw.maxFret, MIN_FRET, MAX_FRET) ?? DEFAULT_FRET
  const input: InputMode = raw.input === 'play' ? 'play' : 'tap'
  // Before there was a choice, this was true or false for the 4-string bass.
  const connected: InstrumentId[] = Array.isArray(raw.connected)
    ? (Object.keys(INSTRUMENTS) as InstrumentId[]).filter((id) => (raw.connected as unknown[]).includes(id))
    : raw.connected === true || input === 'play' ? ['bass4'] : []
  // Device ids are opaque browser tokens; keep only a sane length and character set.
  const deviceId = typeof raw.deviceId === 'string' && /^[\w+/=-]{0,200}$/.test(raw.deviceId) ? raw.deviceId : ''
  return { instrument, progress, lastLesson, maxFret, input, deviceId, connected, sound: raw.sound === true }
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
