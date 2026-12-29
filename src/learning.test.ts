import { pickVoice } from './audio/voice'
import { describe, expect, it } from 'vitest'
import { endHeading, stringHint, wrongSentence, spokenNote, spokenPlace } from './copy'
import { buildLessons, lessonPositions } from './lessons'
import { isLessonDone, lessonCount, recommendedLesson, recordFirstTry, type Progress } from './progress'
import { answer, nextPrompt, pickTarget, SESSION_LENGTH, startSession, type Session, comesBack, isOnOtherString, playedAt } from './session'
import { parseSaved, EMPTY } from './storage'
import { INSTRUMENTS, noteAt, noteName, positionKey } from './theory'

const { bass4: BASS, bass5: BASS5, guitar: GUITAR } = INSTRUMENTS

const path = buildLessons(BASS, 5)
const eString = path[0]!
const allStrings = path[4]!
const fixed = (n: number) => () => n

describe('theory', () => {
  it('uses one name per pitch', () => {
    expect([29, 30, 31, 32, 33].map(noteName)).toEqual(['F', 'F♯', 'G', 'G♯', 'A'])
    expect([25, 27, 34].map(noteName)).toEqual(['C♯', 'E♭', 'B♭'])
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

  it('builds a path for every instrument; the two E strings of a guitar share a lesson', () => {
    expect(buildLessons(BASS5, 5).map((l) => l.title)).toEqual(['B string', 'E string', 'A string', 'D string', 'G string', 'All strings'])
    const guitar = buildLessons(GUITAR, 5)
    expect(guitar.map((l) => l.title)).toEqual(['E strings', 'A string', 'D string', 'G string', 'B string', 'All strings'])
    expect(guitar[0]!.strings).toEqual([0, 5])
    expect(lessonPositions(guitar[5]!)).toHaveLength(30) // the E strings count once
    expect([0, 1, 2, 3, 4, 5].map((s) => noteName(noteAt(GUITAR, { string: s, fret: 0 })))).toEqual([...GUITAR.stringNames])
    expect([0, 1, 2, 3, 4].map((s) => noteName(noteAt(BASS5, { string: s, fret: 0 })))).toEqual([...BASS5.stringNames])
  })

  it('keeps what you know when the range grows', () => {
    let p: Progress = {}
    for (const pos of lessonPositions(eString)) p = recordFirstTry(recordFirstTry(p, positionKey(pos), true), positionKey(pos), true)
    const wider = buildLessons(BASS, 7)[0]!
    expect(lessonCount(p, wider)).toEqual({ known: 6, oneAway: 0, total: 8, started: true })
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
    expect(lessonCount(p, eString)).toEqual({ known: 0, oneAway: 1, total: 6, started: true })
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

  it('recommends the lesson practised last until it is done, then the next unfinished one', () => {
    const learn = (p: Progress, i: number) => lessonPositions(path[i]!).reduce((q, pos) => recordFirstTry(recordFirstTry(q, positionKey(pos), true), positionKey(pos), true), p)
    const title = (p: Progress, last?: string) => recommendedLesson(path, p, last)?.title
    expect(title({})).toBe('E string')
    expect(title({}, 'D')).toBe('D string')
    expect(title(learn({}, 2), 'D')).toBe('G string')
    expect(title([1, 2, 3].reduce(learn, {}), 'all')).toBe('All strings')
    expect(title([0, 1, 2, 3].reduce(learn, {}), 'D')).toBeUndefined() // every string known: All strings is done too
    expect(title({}, 'no such lesson')).toBe('E string')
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

  it('tells the right note on another string from a miss', () => {
    const all = buildLessons(BASS, 5)[4]!
    const s = { ...startSession(all, {}, () => 0), target: { string: 3, fret: 2 } } // A on the G string
    expect(isOnOtherString(s, BASS, { string: 0, fret: 5 })).toBe(true)
    expect(isOnOtherString(s, BASS, { string: 0, fret: 3 })).toBe(false)
    expect(isOnOtherString(s, BASS, { string: 3, fret: 14 })).toBe(false)
  })

  it('asks the notes of both E strings of a guitar as one, on the other string each time', () => {
    const eStrings = buildLessons(GUITAR, 5)[0]!
    expect(lessonPositions(eStrings)).toHaveLength(6)
    let s = startSession(eStrings, {}, fixed(0))
    let progress: Progress = {}
    const asked = [s.target.string]
    for (let i = 0; i < 2; i++) {
      const a = answer(s, progress, s.target)
      expect(a.session.phase).toBe('correct')
      progress = a.progress
      s = { ...s, target: pickTarget(eStrings, progress, 1, [{ key: '0:0', at: 0 }], undefined, fixed(0)) }
      asked.push(s.target.string)
    }
    expect(asked).toEqual([0, 5, 0])
    expect(lessonCount(progress, eStrings)).toEqual({ known: 1, oneAway: 0, total: 6, started: true })
    // never the same note twice in a row, whichever string it was on
    for (const n of [0, 0.5, 0.99]) expect(pickTarget(eStrings, {}, 1, [], { string: 5, fret: 0 }, fixed(n)).fret).not.toBe(0)
  })

  it('reads a played note on the target string, and the right note two octaves off as the other string', () => {
    const s = { ...startSession(buildLessons(GUITAR, 5)[0]!, {}, fixed(0)), target: { string: 0, fret: 5 } } // A on the low E string
    expect(playedAt(s, GUITAR, 45)).toEqual(s.target)
    expect(playedAt(s, GUITAR, 57)).toEqual(s.target)
    expect(playedAt(s, GUITAR, 69)).toBe('otherString')
    expect(playedAt(s, GUITAR, 43)).toEqual({ string: 0, fret: 3 })
    expect(playedAt({ ...s, target: { string: 5, fret: 0 } }, GUITAR, 43)).toEqual({ string: 5, fret: -1 })
  })

  it('promises a note comes back only when there are prompts left for it', () => {
    const miss = (prompt: number) => {
      let r = { session: { ...startSession(buildLessons(BASS, 5)[0]!, {}, () => 0), prompt }, progress: {} }
      const wrong = { string: 0, fret: r.session.target.fret === 3 ? 4 : 3 }
      r = answer(r.session, r.progress, wrong)
      return comesBack(answer(r.session, r.progress, wrong).session)
    }
    expect(miss(6)).toBe(true)
    expect(miss(7)).toBe(false)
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
    expect(stringHint(BASS5, 1)).toBe('on the E string')
    expect(stringHint(GUITAR, 0)).toBe('on the low E string')
    expect(stringHint(GUITAR, 5)).toBe('on the high E string')
    expect(stringHint(GUITAR, 4)).toBe('on the B string')
    expect(endHeading('E string', false, 2)).toBe('Nice work. Two notes need another look.')
  })
})

describe('voice', () => {
  it('reads accidentals as words and names the string only when asked', () => {
    expect(spokenNote(BASS, { string: 0, fret: 1 }, false)).toBe('F.') // not a lone "F": read as "capital F"
    expect(spokenNote(BASS, { string: 0, fret: 2 }, false)).toBe('F sharp.')
    expect(spokenNote(BASS, { string: 1, fret: 1 }, true)).toBe('B flat, A string')
  })
  it('says the place of a note that was missed twice', () => {
    expect(spokenPlace(BASS, { string: 0, fret: 2 })).toBe('F sharp, 2nd fret.')
    expect(spokenPlace(BASS, { string: 0, fret: 0 })).toBe('E, open string.')
  })
})

describe('voice choice', () => {
  const v = (name: string, lang = 'en-US', localService = true, isDefault = false) => ({ name, lang, localService, default: isDefault })
  it('takes a clear local English voice, never a joke or a server one', () => {
    expect(pickVoice([v('Zuzana', 'cs-CZ', true, true), v('Albert'), v('Bad News'), v('Samantha')])?.name).toBe('Samantha')
    expect(pickVoice([v('Daniel', 'en-GB', true, true), v('Karen', 'en-AU'), v('Samantha')])?.name).toBe('Samantha')
    expect(pickVoice([v('Rishi', 'en-IN'), v('Daniel', 'en-GB', true, true)])?.name).toBe('Daniel')
    expect(pickVoice([v('Albert'), v('English United States', 'en_US')])?.name).toBe('English United States')
    expect(pickVoice([v('Google US English', 'en-US', false, true), v('Bells')])).toBeUndefined()
  })
})

describe('storage', () => {
  it('keeps valid data and drops anything else', () => {
    const raw = {
      progress: { '0:5': { streak: 2, misses: 1, seen: 3 }, __proto__x: {}, '0:6': { streak: -1, misses: 0, seen: 0 }, '9:9': 'x' },
      input: 'play',
      deviceId: 'abc"><img',
    }
    expect(parseSaved(raw)).toEqual({ ...EMPTY, progress: { ...EMPTY.progress, bass4: { '0:5': { streak: 2, misses: 1, seen: 3 } } }, maxFret: 5, input: 'play', deviceId: '', connected: ['bass4'], sound: false })
    expect(parseSaved({ sound: true }).sound).toBe(true)
    expect(parseSaved({ sound: 'yes' }).sound).toBe(false)
    expect(parseSaved({ maxFret: 9 }).maxFret).toBe(9)
    expect(parseSaved({ maxFret: 40 }).maxFret).toBe(5)
    expect(parseSaved({ maxFret: 2.5 }).maxFret).toBe(5)
    expect(parseSaved(null)).toEqual(EMPTY)
    expect(parseSaved([1, 2])).toEqual(EMPTY)
    expect(parseSaved(JSON.parse('{"progress":{"__proto__":{"streak":9}}}')).progress).toEqual(EMPTY.progress)
    expect(Object.keys(parseSaved({ progress: { '99:99': { streak: 1, misses: 0, seen: 1 }, '3:25': { streak: 1, misses: 0, seen: 1 }, '3:24': { streak: 1, misses: 0, seen: 1 } } }).progress.bass4)).toEqual(['3:24'])
  })

  it('keeps progress per instrument and moves older notes to the 4-string bass', () => {
    const known = { streak: 2, misses: 0, seen: 2 }
    const saved = { ...EMPTY, instrument: 'guitar', progress: { bass4: { '0:1': known }, bass5: { '4:1': known }, guitar: { '5:3': known } }, lastLesson: { bass4: 'D', bass5: '', guitar: 'all' } }
    expect(parseSaved(JSON.parse(JSON.stringify(saved)))).toEqual(saved)
    expect(parseSaved({ progress: { '1:2': known } }).progress).toEqual({ ...EMPTY.progress, bass4: { '1:2': known } })
    expect(parseSaved({ progress: { bass4: { '4:1': known }, guitar: { '6:1': known } } }).progress).toEqual(EMPTY.progress)
    expect(parseSaved({ connected: ['guitar', 'x', 3] }).connected).toEqual(['guitar'])
    expect(parseSaved({ lastLesson: { bass4: 7, guitar: 'x'.repeat(50) } }).lastLesson).toEqual(EMPTY.lastLesson)
    expect(parseSaved({ connected: true }).connected).toEqual(['bass4'])
    for (const instrument of ['toString', 'ukulele', 7]) expect(parseSaved({ instrument }).instrument).toBe('bass4')
  })
})
