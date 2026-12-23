// YIN pitch detection, with index checks for noUncheckedIndexedAccess.
// Pitch detection with the YIN algorithm (de Cheveigné & Kawahara, 2002). It handles bass well:
// the cumulative mean normalization avoids most octave errors when overtones are stronger
// than the fundamental, which is common with bass pickups.

const MIN_FREQUENCY = 29 // a bit below the low B of a 5-string bass (30.9 Hz)
const MAX_FREQUENCY = 700 // above the 12th fret on a guitar's high E string (659 Hz)
const THRESHOLD = 0.15
const MIN_LEVEL = 0.005 // RMS below this counts as silence

export function rms(samples: Float32Array): number {
  let sum = 0
  for (const x of samples) sum += x * x
  return Math.sqrt(sum / samples.length)
}

// Audio interfaces often run at 96 or 192 kHz: averaging neighbours brings that down to about 48,
// so the low strings fit in the analysed window and it costs the same.
export const reduction = (sampleRate: number) => Math.max(1, Math.round(sampleRate / 48000))

export function reduce(samples: Float32Array, step: number): Float32Array {
  if (step === 1) return samples
  const out = new Float32Array(Math.floor(samples.length / step))
  for (let i = 0; i < out.length; i++) {
    let sum = 0
    for (let j = 0; j < step; j++) sum += samples[i * step + j]!
    out[i] = sum / step
  }
  return out
}

// Returns the fundamental frequency in Hz, or null for silence or no clear pitch.
export function detectPitch(samples: Float32Array, sampleRate: number): number | null {
  if (rms(samples) < MIN_LEVEL) return null
  const maxTau = Math.min(Math.floor(sampleRate / MIN_FREQUENCY), Math.floor(samples.length / 2))
  const minTau = Math.floor(sampleRate / MAX_FREQUENCY)
  const window = samples.length - maxTau

  // Difference function, normalized by its running mean.
  const d = new Float32Array(maxTau + 1)
  d[0] = 1
  let runningSum = 0
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0
    for (let i = 0; i < window; i++) {
      const delta = samples[i]! - samples[i + tau]!
      sum += delta * delta
    }
    runningSum += sum
    d[tau] = runningSum ? (sum * tau) / runningSum : 1
  }

  // The first dip below the threshold, followed down to its local minimum.
  let tau = minTau
  while (tau <= maxTau && d[tau]! >= THRESHOLD) tau++
  if (tau > maxTau) return null
  while (tau + 1 <= maxTau && d[tau + 1]! < d[tau]!) tau++

  // Parabolic interpolation between neighbouring lags for sub-sample accuracy.
  let better = tau
  if (tau > 1 && tau < maxTau) {
    const [a, b, c] = [d[tau - 1]!, d[tau]!, d[tau + 1]!]
    const denom = a - 2 * b + c
    if (denom) better = tau + (a - c) / (2 * denom)
  }
  return sampleRate / better
}

// Turns a stream of detected notes into note onsets: a note counts once it has been heard
// in `frames` readings in a row, and it fires only once until the note changes or stops.
// A string that dies away flickers: the pitch drops out and comes back, or slips to a neighbour
// or an octave. So a note like the last one counts again only when the sound got louder: a new pluck.
export type NoteTracker = { note: number | null; count: number; fired: boolean; last: number | null; quietest: number } // quietest level since the last onset

export const NEW_TRACKER: NoteTracker = { note: null, count: 0, fired: false, last: null, quietest: Infinity }

const PLUCK = 1.4 // how much louder than the dying sound a new pluck is

const isLike = (a: number, b: number) => Math.abs(a - b) <= 1 || (a - b) % 12 === 0

// While the app itself makes a sound, notes are not read. Only silence is noticed: the string has
// stopped, so the same note played next is a new one. A string that rings on stays the old note.
export const trackSilence = (t: NoteTracker, level: number): NoteTracker => ({
  ...t,
  ...(level < MIN_LEVEL && { note: null, count: 0, fired: false }),
  quietest: Math.min(t.quietest, level),
})

export function trackNote(t: NoteTracker, note: number | null, level: number, frames = 3): [NoteTracker, number | null] {
  const quietest = Math.min(t.quietest, level)
  if (note !== t.note) return [{ ...t, note, count: 1, fired: false, quietest }, null]
  const count = t.count + 1
  const stillRinging = note !== null && t.last !== null && isLike(note, t.last) && level < PLUCK * Math.max(quietest, MIN_LEVEL)
  if (note !== null && !t.fired && count >= frames && !stillRinging) return [{ note, count, fired: true, last: note, quietest: level }, note]
  return [{ ...t, count, quietest }, null]
}
