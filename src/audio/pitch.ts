// YIN pitch detection, with index checks for noUncheckedIndexedAccess.
// Pitch detection with the YIN algorithm (de Cheveigné & Kawahara, 2002). It handles bass well:
// the cumulative mean normalization avoids most octave errors when overtones are stronger
// than the fundamental, which is common with bass pickups.

const MIN_FREQUENCY = 38 // a bit below low E (41.2 Hz)
const MAX_FREQUENCY = 500 // above the 20th fret on the G string (311 Hz)
const THRESHOLD = 0.15
const MIN_LEVEL = 0.005 // RMS below this counts as silence

export function rms(samples: Float32Array): number {
  let sum = 0
  for (const x of samples) sum += x * x
  return Math.sqrt(sum / samples.length)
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
export type NoteTracker = { note: number | null; count: number; fired: boolean }

export const NEW_TRACKER: NoteTracker = { note: null, count: 0, fired: false }

export function trackNote(t: NoteTracker, note: number | null, frames = 3): [NoteTracker, number | null] {
  if (note !== t.note) return [{ note, count: 1, fired: false }, null]
  const count = t.count + 1
  if (note !== null && !t.fired && count >= frames) return [{ note, count, fired: true }, note]
  return [{ ...t, count }, null]
}
