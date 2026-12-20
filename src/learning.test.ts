import { describe, expect, it } from 'vitest'
import { endHeading, stringHint, wrongSentence } from './copy'
import { buildLessons, lessonPositions } from './lessons'
import { isLessonDone, lessonCount, recommendedLesson, recordFirstTry, type Progress } from './progress'
import { answer, nextPrompt, pickTarget, SESSION_LENGTH, startSession, type Session } from './session'
import { parseSaved, EMPTY } from './storage'
import { BASS, noteAt, noteName, otherName, positionKey } from './theory'

const path = buildLessons(BASS, 5)
const eString = path[0]!
const allStrings = path[4]!
const fixed = (n: number) => () => n

describe('theory', () => {
  it('uses one name per pitch', () => {
    expect([29, 30, 31, 32, 33].map(noteName)).toEqual(['F', 'F♯', 'G', 'G♯', 'A'])
    expect([25, 27, 34].map(noteName)).toEqual(['C♯', 'E♭', 'B♭'])
    expect(otherName(30)).toBe('G♭')
    expect(otherName(33)).toBeUndefined()
  })
})

describe('lessons', () => {
  it('builds the path for the chosen frets: four strings, then all strings', () => {
    expect(path.map((l) => l.title)).toEqual(['E string', 'A string', 'D string', 'G string', 'All strings'])
    expect(lessonPositions(eString)).toHaveLength(6)
    expect(lessonPositions(allStrings)).toHaveLength(24)
    expect(lessonPositions(buildLessons(BASS, 12)[0]!)).toHaveLength(12) // E at 0 and 12 is one note
    expect(lessonPositions(buildLessons(BASS, 12)[0]!).some((p) => p.fret === 12)).toBe(false)
  })

  it('keeps what you know when the range grows', () => {
    let p: Progress = {}
    for (const pos of lessonPositions(eString)) p = recordFirstTry(recordFirstTry(p, positionKey(pos), true), positionKey(pos), true)
    const wider = buildLessons(BASS, 7)[0]!
    expect(lessonCount(p, wider)).toEqual({ known: 6, total: 8, started: true })
    expect(isLessonDone(p, wider)).toBe(false)
  })

  it('lesson 1 is E F F♯ G G♯ A', () => {
    expect(lessonPositions(eString).map((p) => noteName(noteAt(BASS, p)))).toEqual(['E', 'F', 'F♯', 'G', 'G♯', 'A'])
  })
})

describe('progress', () => {
  it('knows a note after two right first tries in a row', () => {
    let p: Progress = {}
    p = recordFirstTry(p, '0:5', true)
    expect(lessonCount(p, eString)).toEqual({ known: 0, total: 6, started: true })
    p = recordFirstTry(p, '0:5', false)
    p = recordFirstTry(p, '0:5', true)
    expect(lessonCount(p, eString).known).toBe(0)
    p = recordFirstTry(p, '0:5', true)
    expect(lessonCount(p, eString).known).toBe(1)
  })

  it('recommends the first lesson not done; knowledge is shared between lessons', () => {
    let p: Progress = {}
    for (const pos of lessonPositions(eString)) p = recordFirstTry(recordFirstTry(p, positionKey(pos), true), positionKey(pos), true)
    expect(isLessonDone(p, eString)).toBe(true)
    expect(recommendedLesson(path, p)?.title).toBe('A string')
    expect(lessonCount(p, allStrings).known).toBe(6)
  })
})

describe('session', () => {
  const at = (s: Session) => s.target

  it('counts only the first try and shows the place after a second miss', () => {
    let s = startSession(eString, {}, fixed(0))
    const target = at(s)
    const wrong = { string: 0, fret: target.fret === 0 ? 1 : 0 }
    let r = answer(s, {}, wrong)
    expect(r.session.phase).toBe('wrong')
    expect(r.progress[positionKey(target)]).toEqual({ streak: 0, misses: 1, seen: 1 })
    r = answer(r.session, r.progress, wrong)
    expect(r.session.phase).toBe('shown')
    expect(r.progress[positionKey(target)]?.misses).toBe(1) // second miss not recorded
    r = answer(r.session, r.progress, target)
    expect(r.session.phase).toBe('gotIt')
    expect(r.session.mixedUp).toEqual([positionKey(target)])
    s = r.session
    expect(s.comeBack).toEqual([{ key: positionKey(target), at: 3 }])
  })

  it('accepts the same note an octave up the string', () => {
    const lesson = buildLessons(BASS, 12)[0]!
    const s = { ...startSession(lesson, {}, fixed(0)), target: { string: 0, fret: 0 } }
    const r = answer(s, {}, { string: 0, fret: 12 })
    expect(r.session.phase).toBe('correct')
    expect(r.session.foundAt).toEqual({ string: 0, fret: 12 })
  })

  it('never takes a note below the string as a hit, even 12 below an 11th-fret target', () => {
    const lesson = buildLessons(BASS, 12)[1]! // A string
    const s = { ...startSession(lesson, {}, fixed(0)), target: { string: 1, fret: 11 } }
    expect(answer(s, {}, { string: 1, fret: -1 }).session.phase).toBe('wrong')
  })

  it('ignores taps on another string in a single-string lesson', () => {
    const s = startSession(eString, {}, fixed(0))
    const r = answer(s, {}, { string: 1, fret: 3 })
    expect(r.ignored).toBe('otherString')
    expect(r.session).toBe(s)
  })

  it('never asks the same note twice in a row and brings mixed-up notes back', () => {
    const last = { string: 0, fret: 3 }
    for (const r of [0, 0.3, 0.6, 0.99]) expect(pickTarget(eString, {}, 1, [], last, fixed(r))).not.toEqual(last)
    expect(pickTarget(eString, {}, 3, [{ key: '0:2', at: 3 }], last, fixed(0))).toEqual({ string: 0, fret: 2 })
  })

  it('weights notes you mix up', () => {
    const p: Progress = { '0:2': { streak: 0, misses: 4, seen: 4 } }
    let hits = 0
    const all = ['0:0', '0:1', '0:2', '0:3', '0:4', '0:5'] // all asked already, so only misses count
    for (let i = 0; i < 100; i++) if (pickTarget(eString, p, 1, [], undefined, fixed(i / 100), all).fret === 2) hits++
    expect(hits).toBeGreaterThan(25) // 8 of 28 weight, vs 1/6 without misses
  })

  it('asks every unknown note once, then prefers notes one right answer away from known', () => {
    let s: Session | null = startSession(eString, {}, Math.random)
    const firstSix = new Set<number>([s.target.fret])
    for (let i = 0; i < 5 && s; i++) firstSix.add((s = nextPrompt(s, {}, Math.random))!.target.fret)
    expect(firstSix.size).toBe(6)

    const p: Progress = { '0:4': { streak: 1, misses: 0, seen: 1 }, '0:5': { streak: 0, misses: 0, seen: 1 } }
    const asked = ['0:0', '0:1', '0:2', '0:3', '0:4', '0:5']
    const share = (fret: number) => {
      let hits = 0
      for (let i = 0; i < 100; i++) if (pickTarget(eString, p, 1, [], undefined, fixed(i / 100), asked).fret === fret) hits++
      return hits
    }
    expect(share(4)).toBeGreaterThan(share(5)) // 10 vs 4
  })

  it('ends after ten prompts', () => {
    let s: Session | null = startSession(eString, {}, Math.random)
    let n = 1
    while ((s = nextPrompt(s, {}, Math.random))) n++
    expect(n).toBe(SESSION_LENGTH)
  })
})

describe('copy', () => {
  it('talks about the neck the way a player sees it', () => {
    expect(wrongSentence(BASS, { string: 0, fret: 3 })).toBe('That’s G. Try again.')
    expect(stringHint(BASS, 0)).toBe('on the E string')
    expect(stringHint(BASS, 3)).toBe('on the G string')
    expect(endHeading('E string', false, 2)).toBe('Nice work. Two notes need another look.')
  })
})

describe('storage', () => {
  it('keeps valid data and drops anything else', () => {
    const raw = {
      progress: { '0:5': { streak: 2, misses: 1, seen: 3 }, __proto__x: {}, '0:6': { streak: -1, misses: 0, seen: 0 }, '9:9': 'x' },
      input: 'play',
      deviceId: 'abc"><img',
    }
    expect(parseSaved(raw)).toEqual({ progress: { '0:5': { streak: 2, misses: 1, seen: 3 } }, maxFret: 5, input: 'play', deviceId: '' })
    expect(parseSaved({ maxFret: 9 }).maxFret).toBe(9)
    expect(parseSaved({ maxFret: 40 }).maxFret).toBe(5)
    expect(parseSaved({ maxFret: 2.5 }).maxFret).toBe(5)
    expect(parseSaved(null)).toEqual(EMPTY)
    expect(parseSaved([1, 2])).toEqual(EMPTY)
    expect(parseSaved(JSON.parse('{"progress":{"__proto__":{"streak":9}}}')).progress).toEqual({})
    expect(Object.keys(parseSaved({ progress: { '99:99': { streak: 1, misses: 0, seen: 1 }, '3:25': { streak: 1, misses: 0, seen: 1 }, '3:24': { streak: 1, misses: 0, seen: 1 } } }).progress)).toEqual(['3:24'])
  })
})
