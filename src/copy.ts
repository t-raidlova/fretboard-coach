// Every sentence the practice screen says, in one place.
import { noteAt, noteName, type Instrument, type Position } from './theory'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const word = (n: number) => WORDS[n] ?? String(n)

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// "low " or "high " where two strings share a name (guitar), otherwise nothing.
export const stringSide = ({ stringNames }: Instrument, string: number) => {
  const name = stringNames[string] ?? ''
  if (stringNames.indexOf(name) === stringNames.lastIndexOf(name)) return ''
  return string === stringNames.indexOf(name) ? 'low ' : 'high '
}

export const stringName = (instrument: Instrument, string: number) => `${stringSide(instrument, string)}${instrument.stringNames[string] ?? '?'} string`

export const stringHint = (instrument: Instrument, string: number) => `on the ${stringName(instrument, string)}`

// What the voice says. The string only when it can change from note to note.
// The full stop matters: a voice reads a lone "C" as "capital C", but "C." as the letter.
export const spokenNote = (instrument: Instrument, at: Position, withString: boolean) => {
  const name = spokenName(instrument, at)
  return withString ? `${name}, ${stringName(instrument, at.string)}` : `${name}.`
}
const spokenName = (instrument: Instrument, at: Position) => noteName(noteAt(instrument, at)).replace('♯', ' sharp').replace('♭', ' flat')

// After the second miss: the place, for a player who isn't looking at the screen.
export const spokenPlace = (instrument: Instrument, at: Position) => `${spokenName(instrument, at)}, ${fretName(at.fret)}.`

// After a wrong tap: name what was tapped, nothing more (no direction: the player finds the note).
export const wrongSentence = (instrument: Instrument, tapped: Position) => `That’s ${noteName(noteAt(instrument, tapped))}. Try again.`

const ORDINALS = ['', '1st', '2nd', '3rd']
const fretName = (fret: number) => (fret === 0 ? 'open string' : `${ORDINALS[fret] ?? `${fret}th`} fret`)
const where = (name: string, fret: number) => `${name} is ${fret === 0 ? '' : 'on '}the ${fretName(fret)}.`

// `act` is what the player does here: Click, Tap or Play.
export const shownSentence = (name: string, fret: number, act: string) => `${where(name, fret)} ${act} it to go on.`

export const gotItSentence = (name: string, fret: number, comesBack: boolean) => `${where(name, fret)}${comesBack ? ' It comes back later in this lesson.' : ''}`

export const otherStringSentence = (instrument: Instrument, string: number) => `Right note, wrong string. Find it ${stringHint(instrument, string)}.`

export const lostSentence = ({ word }: Instrument, act: string) => `Your ${word} got disconnected. ${act} the frets, or connect it again.`

// Heading of the end screen. stillMixedUp: notes missed in this session that are not known yet.
export function endHeading(lessonTitle: string, lessonDone: boolean, stillMixedUp: number): string {
  if (lessonDone) return lessonTitle === 'All strings' ? 'You know these frets on every string.' : `You know the ${lessonTitle}.`
  if (stillMixedUp === 0) return 'Nice work. No mix-ups left.'
  if (stillMixedUp === 1) return 'Nice work. One note needs another look.'
  return `Nice work. ${capitalize(word(stillMixedUp))} notes need another look.`
}
