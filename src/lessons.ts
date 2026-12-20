import { type Instrument, type Position } from './theory'

export type Lesson = {
  id: string
  title: string // "E string", "All strings"
  strings: number[] // string indexes, lowest first
  fromFret: number
  toFret: number
}

// The player picks how far up the neck to go; lessons always start at the open string.
export const MIN_FRET = 3
export const MAX_FRET = 12
export const DEFAULT_FRET = 5

// The path: each string from the lowest, then all strings mixed.
export function buildLessons(instrument: Instrument, toFret: number): Lesson[] {
  const all = instrument.tuning.map((_, i) => i)
  return [
    ...all.map((s) => ({ id: instrument.stringNames[s] ?? String(s), title: `${instrument.stringNames[s]} string`, strings: [s], fromFret: 0, toFret })),
    { id: 'all', title: 'All strings', strings: all, fromFret: 0, toFret },
  ]
}

// Every note a lesson asks for, lowest string and fret first. The same note an octave up the string
// (E at 0 and 12) is one note: either place answers it, so it is asked and counted once.
export function lessonPositions(lesson: Lesson): Position[] {
  const result: Position[] = []
  for (const string of lesson.strings) {
    for (let fret = lesson.fromFret; fret <= lesson.toFret; fret++) if (fret - 12 < lesson.fromFret) result.push({ string, fret })
  }
  return result
}

export const lessonNumber = (lessons: Lesson[], lesson: Lesson) => lessons.indexOf(lesson) + 1
