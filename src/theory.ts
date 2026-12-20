// Notes are MIDI numbers (E1 = 28). Pitch classes are 0–11 with C = 0.
// Strings are indexed from the lowest (0 = E on a 4-string bass), so other instruments
// only need a different tuning.

export type Instrument = { tuning: readonly number[]; stringNames: readonly string[] }

export const BASS: Instrument = { tuning: [28, 33, 38, 43], stringNames: ['E', 'A', 'D', 'G'] }

// One name per pitch: the spellings bassists meet most (sharps from E/A/D keys, flats from F/B♭/E♭).
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'] as const
const OTHER_NAMES: Partial<Record<number, string>> = { 1: 'D♭', 3: 'D♯', 6: 'G♭', 8: 'A♭', 10: 'A♯' }

export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12
export const noteName = (midi: number): string => NAMES[pitchClass(midi)] ?? '?'
export const otherName = (midi: number): string | undefined => OTHER_NAMES[pitchClass(midi)]

export const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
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
