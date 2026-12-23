// Notes are MIDI numbers (E1 = 28). Pitch classes are 0–11 with C = 0.
// Strings are indexed from the lowest (0 = E on a 4-string bass), so an instrument is only a tuning.

export type InstrumentId = 'bass4' | 'bass5' | 'guitar'

export type Instrument = {
  id: InstrumentId
  label: string // in the instrument choice
  word: 'bass' | 'guitar' // in sentences: "Connect your bass"
  tuning: readonly number[]
  stringNames: readonly string[]
}

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  bass4: { id: 'bass4', label: '4-string bass', word: 'bass', tuning: [28, 33, 38, 43], stringNames: ['E', 'A', 'D', 'G'] },
  bass5: { id: 'bass5', label: '5-string bass', word: 'bass', tuning: [23, 28, 33, 38, 43], stringNames: ['B', 'E', 'A', 'D', 'G'] },
  guitar: { id: 'guitar', label: 'Guitar', word: 'guitar', tuning: [40, 45, 50, 55, 59, 64], stringNames: ['E', 'A', 'D', 'G', 'B', 'E'] },
}

// One name per pitch: the spellings players meet most (sharps from E/A/D keys, flats from F/B♭/E♭).
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'] as const

export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12
export const noteName = (midi: number): string => NAMES[pitchClass(midi)] ?? '?'

// Fractional MIDI number: 41.2 Hz → ~28.0.
export const frequencyToMidi = (frequency: number) => 69 + 12 * Math.log2(frequency / 440)
// Distance from the nearest note in cents (−50 to +50).
export const centsOff = (midi: number) => Math.round((midi - Math.round(midi)) * 100)

export type Position = { string: number; fret: number }

export const noteAt = (instrument: Instrument, p: Position) => (instrument.tuning[p.string] ?? 0) + p.fret
export const positionKey = (p: Position) => `${p.string}:${p.fret}`
export const samePosition = (a: Position, b: Position) => a.string === b.string && a.fret === b.fret

// Fret markers. 12 is the double dot.
export const INLAYS = [3, 5, 7, 9, 12] as const
