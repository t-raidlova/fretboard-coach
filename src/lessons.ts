import { positionKey, type Instrument, type Position } from './theory'

export type Lesson = {
  id: string
  title: string // "E string", "All strings"
  strings: number[] // string indexes, lowest first
  sameAs: Record<number, number> // a string whose notes are learned on another one: a guitar's high E on its low E
  toFret: number
}

// The player picks how far up the neck to go; lessons always start at the open string.
export const MIN_FRET = 3
export const MAX_FRET = 12
export const DEFAULT_FRET = 5

// The path: each string from the lowest, then all strings mixed. Strings of the same name
// (the two E strings of a guitar) have the same notes on the same frets, so they are learned as one.
export function buildLessons(instrument: Instrument, toFret: number): Lesson[] {
  const { stringNames } = instrument
  const all = instrument.tuning.map((_, i) => i)
  const first = (s: number) => stringNames.indexOf(stringNames[s] ?? '')
  const sameAs = Object.fromEntries(all.filter((s) => first(s) !== s).map((s) => [s, first(s)]))
  return [
    ...[...new Set(stringNames)].map((name) => {
      const strings = all.filter((s) => stringNames[s] === name)
      return { id: name, title: `${name} string${strings.length > 1 ? 's' : ''}`, strings, sameAs, toFret }
    }),
    { id: 'all', title: 'All strings', strings: all, sameAs, toFret },
  ]
}

// Every note a lesson asks for, lowest string and fret first. The same note an octave up the string
// (E at 0 and 12) is one note: either place answers it, so it is asked and counted once.
// Strings that share their notes are listed once too.
export function lessonPositions(lesson: Lesson): Position[] {
  const result: Position[] = []
  for (const string of lesson.strings) {
    if (string in lesson.sameAs) continue
    for (let fret = 0; fret <= Math.min(lesson.toFret, 11); fret++) result.push({ string, fret })
  }
  return result
}

// The key a note's progress is kept under.
export const noteKey = ({ sameAs }: Lesson, p: Position) => positionKey({ string: sameAs[p.string] ?? p.string, fret: p.fret })
