// What the player knows. A note (a position on the neck) is known when it was answered right
// on the first try twice in a row, across sessions. A lesson is done when all its notes are known.
import { lessonPositions, type Lesson } from './lessons'
import { positionKey } from './theory'

export type NoteStats = { streak: number; misses: number; seen: number }
export type Progress = Record<string, NoteStats>

export const KNOWN_STREAK = 2

export const isKnown = (s: NoteStats | undefined) => (s?.streak ?? 0) >= KNOWN_STREAK

// Records the first answer to a prompt. Later attempts at the same prompt don't count.
export function recordFirstTry(progress: Progress, key: string, correct: boolean): Progress {
  const s = progress[key] ?? { streak: 0, misses: 0, seen: 0 }
  const next = correct ? { ...s, streak: s.streak + 1, seen: s.seen + 1 } : { streak: 0, misses: s.misses + 1, seen: s.seen + 1 }
  return { ...progress, [key]: next }
}

export type LessonCount = { known: number; total: number; started: boolean }

export function lessonCount(progress: Progress, lesson: Lesson): LessonCount {
  const keys = lessonPositions(lesson).map(positionKey)
  return {
    known: keys.filter((k) => isKnown(progress[k])).length,
    total: keys.length,
    started: keys.some((k) => (progress[k]?.seen ?? 0) > 0),
  }
}

export const isLessonDone = (progress: Progress, lesson: Lesson) => {
  const c = lessonCount(progress, lesson)
  return c.known === c.total
}

// The path recommends the first lesson that isn't done. Nothing is locked.
export function recommendedLesson(lessons: Lesson[], progress: Progress): Lesson | undefined {
  return lessons.find((l) => !isLessonDone(progress, l))
}

export function nextLessonAfter(lessons: Lesson[], lesson: Lesson): Lesson | undefined {
  const i = lessons.findIndex((l) => l.id === lesson.id)
  return i < 0 ? undefined : lessons[i + 1]
}
