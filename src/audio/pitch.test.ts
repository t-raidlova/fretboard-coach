import { describe, expect, it } from 'vitest'
import { frequencyToMidi, midiToFrequency } from '../theory'
import { detectPitch, NEW_TRACKER, trackNote, type NoteTracker } from './pitch'

const SAMPLE_RATE = 48000
const SIZE = 4096

// A tone made of harmonics: amplitudes[0] is the fundamental, [1] the 2nd harmonic, and so on.
function tone(frequency: number, amplitudes = [1], sampleRate = SAMPLE_RATE): Float32Array {
  const out = new Float32Array(SIZE)
  for (let i = 0; i < SIZE; i++) {
    const t = i / sampleRate
    out[i] = 0.3 * amplitudes.reduce((sum, a, h) => sum + a * Math.sin(2 * Math.PI * frequency * (h + 1) * t + h), 0)
  }
  return out
}

// Deterministic noise, so the test never flakes.
function noise(): Float32Array {
  let seed = 1
  return Float32Array.from({ length: SIZE }, () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return (seed / 2 ** 31 - 0.5) * 0.5
  })
}

const detectedMidi = (samples: Float32Array, sampleRate = SAMPLE_RATE) => {
  const f = detectPitch(samples, sampleRate)
  return f === null ? null : frequencyToMidi(f)
}

describe('pitch detection', () => {
  it('detects the open strings within 2 cents', () => {
    for (const midi of [28, 33, 38, 43]) {
      expect(detectedMidi(tone(midiToFrequency(midi)))).toBeCloseTo(midi, 1)
      expect(Math.abs(detectedMidi(tone(midiToFrequency(midi)))! - midi)).toBeLessThan(0.02)
    }
  })

  it('detects the highest fret and works at 44.1 kHz', () => {
    expect(detectedMidi(tone(midiToFrequency(63)))).toBeCloseTo(63, 1) // G string, 20th fret
    expect(detectedMidi(tone(midiToFrequency(28), [1], 44100), 44100)).toBeCloseTo(28, 1)
  })

  it('finds the fundamental when overtones are stronger (no octave error)', () => {
    // Bass-like: weak fundamental, strong 2nd and 3rd harmonics.
    expect(detectedMidi(tone(midiToFrequency(28), [0.4, 1, 0.7, 0.3]))).toBeCloseTo(28, 1)
    expect(detectedMidi(tone(midiToFrequency(33), [0.3, 1, 0.5]))).toBeCloseTo(33, 1)
  })

  it('measures a detuned string', () => {
    const quarterToneSharp = midiToFrequency(28.25)
    expect(detectedMidi(tone(quarterToneSharp))).toBeCloseTo(28.25, 1)
  })

  it('returns null for silence and noise', () => {
    expect(detectPitch(new Float32Array(SIZE), SAMPLE_RATE)).toBeNull()
    expect(detectPitch(tone(110).map((x) => x * 0.001), SAMPLE_RATE)).toBeNull() // below the level gate
    expect(detectPitch(noise(), SAMPLE_RATE)).toBeNull()
  })
})

describe('note tracker', () => {
  const run = (notes: (number | null)[]) => {
    let t: NoteTracker = NEW_TRACKER
    const onsets: number[] = []
    for (const n of notes) {
      const [next, onset] = trackNote(t, n)
      t = next
      if (onset !== null) onsets.push(onset)
    }
    return onsets
  }

  it('fires once a note is stable, and only once while it rings', () => {
    expect(run([28, 28, 28, 28, 28, 28])).toEqual([28])
  })

  it('ignores short glitches', () => {
    expect(run([28, 40, 28, 28])).toEqual([])
  })

  it('fires again after a new note or a pause', () => {
    expect(run([28, 28, 28, 33, 33, 33, null, 33, 33, 33])).toEqual([28, 33, 33])
  })
})
