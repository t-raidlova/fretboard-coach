// Every sentence the practice screen says, in one place.
import { noteAt, noteName, type Instrument, type Position } from './theory'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const word = (n: number) => WORDS[n] ?? String(n)

const ordinal = (n: number) => {
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${suffix}`
}


export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// "the 5th fret" or "the open string"
export const fretPhrase = (fret: number) => (fret === 0 ? 'the open string' : `the ${ordinal(fret)} fret`)

export const stringName = (instrument: Instrument, string: number) => `${instrument.stringNames[string] ?? '?'} string`

export const stringHint = (instrument: Instrument, string: number) => `on the ${stringName(instrument, string)}`

// After a wrong tap: name what was tapped, nothing more (no direction: the player finds the note).
export const wrongSentence = (instrument: Instrument, tapped: Position) => `That’s ${noteName(noteAt(instrument, tapped))}. Try again.`

const where = (name: string, fret: number) => `${name} is ${fret === 0 ? 'the open string' : `on ${fretPhrase(fret)}`}.`

export const shownSentence = (name: string, fret: number, playing: boolean, clicks: boolean) =>
  `${where(name, fret)} ${playing ? 'Play' : clicks ? 'Click' : 'Tap'} it to go on.`

export const gotItSentence = (name: string, fret: number) => `${where(name, fret)} It comes back later in this lesson.`

// Heading of the end screen. stillMixedUp: notes missed in this session that are not known yet.
export function endHeading(lessonTitle: string, lessonDone: boolean, stillMixedUp: number): string {
  if (lessonDone) return lessonTitle === 'All strings' ? 'You know these frets on every string.' : `You know the ${lessonTitle}.`
  if (stillMixedUp === 0) return 'Nice work. No mix-ups left.'
  if (stillMixedUp === 1) return 'Nice work. One note needs another look.'
  return `Nice work. ${capitalize(word(stillMixedUp))} notes need another look.`
}
