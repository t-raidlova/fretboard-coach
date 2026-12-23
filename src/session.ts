// One practice session: 10 prompts from one lesson. Pure functions, so the rules are testable
// without the UI. The app picks what to ask; notes you mix up come back more often.
import { lessonPositions, noteKey, type Lesson } from './lessons'
import { isKnown, KNOWN_STREAK, recordFirstTry, type Progress } from './progress'
import { noteAt, pitchClass, positionKey, type Instrument, type Position } from './theory'

export const SESSION_LENGTH = 10
const COME_BACK_AFTER = 3 // a note that had to be shown is asked again this many prompts later

export type Phase =
  | 'ask' // waiting for an answer
  | 'wrong' // first miss: try again
  | 'shown' // second miss: the place is shown, tap it to go on
  | 'correct'
  | 'gotIt' // tapped after it was shown: not counted

export const isAnswered = (phase: Phase) => phase === 'correct' || phase === 'gotIt'

export type Session = {
  lesson: Lesson
  prompt: number // 0-based index of the current prompt
  target: Position
  phase: Phase
  misses: number // misses on the current prompt
  wrongAt?: Position // last wrong tap, drawn as ✕
  foundAt?: Position // where the note was found (the same note can sit at fret 0 and 12)
  mixedUp: string[] // keys missed on the first try in this session
  asked: string[] // keys asked so far in this session
  comeBack: { key: string; at: number }[]
}

export type Random = () => number

// Known notes come back now and then. Unknown notes come often, more so the ones you mix up,
// and most of all the ones one right answer away from known, so a player who answers well
// sees notes become known within the session.
function weightOf(progress: Progress, key: string): number {
  const s = progress[key]
  if (isKnown(s)) return 1
  const oneAway = (s?.streak ?? 0) === KNOWN_STREAK - 1 ? 6 : 0
  return 4 + Math.min(s?.misses ?? 0, 4) + oneAway
}

// Where to ask a note that sits on two strings (a guitar's E strings): the other one each time,
// so two right answers in a row cover both.
function placeOf(lesson: Lesson, progress: Progress, p: Position): Position {
  const places = lesson.strings.filter((s) => s === p.string || lesson.sameAs[s] === p.string)
  const seen = progress[positionKey(p)]?.seen ?? 0
  return { string: places[(seen + p.fret) % places.length] ?? p.string, fret: p.fret }
}

// The next note to ask: a due come-back first, then unknown notes not asked yet, otherwise weighted random;
// never the same note twice in a row.
export function pickTarget(lesson: Lesson, progress: Progress, prompt: number, comeBack: Session['comeBack'], last: Position | undefined, random: Random, asked: string[] = []): Position {
  const positions = lessonPositions(lesson)
  const due = comeBack.find((c) => c.at <= prompt)
  const fromDue = due && positions.find((p) => positionKey(p) === due.key)
  if (fromDue) return placeOf(lesson, progress, fromDue)
  const others = positions.length > 1 && last ? positions.filter((p) => positionKey(p) !== noteKey(lesson, last)) : positions
  // Every unknown note is asked once before any of them comes a second time.
  const fresh = others.filter((p) => !asked.includes(positionKey(p)) && !isKnown(progress[positionKey(p)]))
  const pool = fresh.length > 0 ? fresh : others
  const weights = pool.map((p) => weightOf(progress, positionKey(p)))
  let r = random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i] ?? 0
    if (r < 0) return placeOf(lesson, progress, pool[i] as Position)
  }
  return placeOf(lesson, progress, pool[pool.length - 1] as Position)
}

export function startSession(lesson: Lesson, progress: Progress, random: Random): Session {
  const target = pickTarget(lesson, progress, 0, [], undefined, random)
  return { lesson, prompt: 0, target, phase: 'ask', misses: 0, mixedUp: [], asked: [noteKey(lesson, target)], comeBack: [] }
}

export type AnswerResult = { session: Session; progress: Progress; ignored?: 'otherString' }

// An answer is a position: tapped on screen, or the place of a note heard from the instrument.
export function answer(session: Session, progress: Progress, at: Position): AnswerResult {
  const { lesson, target, phase } = session
  const key = noteKey(lesson, target)
  if (isAnswered(phase)) return { session, progress }
  if (!lesson.strings.includes(at.string)) return { session, progress, ignored: 'otherString' }

  // Any place of the asked note on the asked string counts: E is both the open string and fret 12.
  // A played note below the string comes in as fret -1: never a hit, even when it is 12 below an 11th-fret target.
  const hit = at.string === target.string && at.fret >= 0 && (at.fret - target.fret) % 12 === 0
  if (phase === 'shown') return { session: hit ? { ...session, phase: 'gotIt', wrongAt: undefined, foundAt: at } : session, progress }

  const firstAnswer = session.misses === 0
  const nextProgress = firstAnswer ? recordFirstTry(progress, key, hit) : progress
  if (hit) return { session: { ...session, phase: 'correct', wrongAt: undefined, foundAt: at }, progress: nextProgress }

  const misses = session.misses + 1
  const mixedUp = session.mixedUp.includes(key) ? session.mixedUp : [...session.mixedUp, key]
  if (misses >= 2) {
    const comeBack = session.prompt + COME_BACK_AFTER < SESSION_LENGTH ? [...session.comeBack, { key, at: session.prompt + COME_BACK_AFTER }] : session.comeBack
    return { session: { ...session, phase: 'shown', misses, wrongAt: at, mixedUp, comeBack }, progress: nextProgress }
  }
  return { session: { ...session, phase: 'wrong', misses, wrongAt: at, mixedUp }, progress: nextProgress }
}

// The asked note, but on another string: the player knows the note and misread the string, so it is not a miss.
export const isOnOtherString = ({ target, phase }: Session, instrument: Instrument, at: Position) =>
  (phase === 'ask' || phase === 'wrong') && at.string !== target.string && pitchClass(noteAt(instrument, at)) === pitchClass(noteAt(instrument, target))

// A played note answers like a tap on the place where that note is on the target string.
export function playedAt({ target }: Session, instrument: Instrument, midi: number): Position | 'otherString' {
  const want = noteAt(instrument, target)
  // An octave off still counts: it is the right note, and pitch detection can slip an octave.
  if (midi === want || Math.abs(midi - want) === 12) return target
  if (pitchClass(midi) === pitchClass(want)) return 'otherString' // two octaves off: a guitar's other E string
  const fret = midi - (instrument.tuning[target.string] ?? 0)
  return { string: target.string, fret: fret >= 0 && fret <= 24 ? fret : -1 }
}

export const comesBack = (session: Session) => session.comeBack.some((c) => c.key === noteKey(session.lesson, session.target))

// Moves to the next prompt, or returns null when the session is over.
export function nextPrompt(session: Session, progress: Progress, random: Random): Session | null {
  const prompt = session.prompt + 1
  if (prompt >= SESSION_LENGTH) return null
  const target = pickTarget(session.lesson, progress, prompt, session.comeBack, session.target, random, session.asked)
  const key = noteKey(session.lesson, target)
  const comeBack = session.comeBack.filter((c) => c.key !== key)
  const asked = session.asked.includes(key) ? session.asked : [...session.asked, key]
  return { ...session, prompt, target, phase: 'ask', misses: 0, wrongAt: undefined, foundAt: undefined, asked, comeBack }
}
