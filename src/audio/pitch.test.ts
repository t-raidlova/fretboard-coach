import { describe, expect, it } from 'vitest'
import { frequencyToMidi } from '../theory'
import { detectPitch, NEW_TRACKER, reduce, reduction, trackNote, trackSilence, type NoteTracker } from './pitch'

const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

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

  it('covers a 5-string bass and a guitar, from the low B to the high E at fret 12', () => {
    for (const rate of [44100, 48000]) {
      for (const midi of [23, 24, 40, 64, 76]) {
        expect(Math.abs(detectedMidi(tone(midiToFrequency(midi), [1], rate), rate)! - midi)).toBeLessThan(0.1)
        expect(Math.abs(detectedMidi(tone(midiToFrequency(midi), [0.4, 1, 0.7, 0.3], rate), rate)! - midi)).toBeLessThan(0.1)
      }
    }
  })

  it('hears the low strings through an audio interface at 88.2, 96 or 192 kHz', () => {
    for (const rate of [88200, 96000, 192000]) {
      const step = reduction(rate)
      for (const midi of [23, 28, 76]) {
        const f = midiToFrequency(midi)
        const samples = Float32Array.from({ length: SIZE * step }, (_, i) => 0.3 * Math.sin((2 * Math.PI * f * i) / rate))
        expect(Math.abs(detectedMidi(reduce(samples, step), rate / step)! - midi)).toBeLessThan(0.1)
      }
    }
    expect(reduction(44100)).toBe(1)
    expect(detectedMidi(tone(midiToFrequency(28), [1], 96000), 96000)).toBeNull() // why it is needed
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
  const run = (notes: (number | null)[], level: (i: number) => number = () => 0.1) => {
    let t: NoteTracker = NEW_TRACKER
    const onsets: number[] = []
    for (const [i, n] of notes.entries()) {
      const [next, onset] = trackNote(t, n, level(i))
      t = next
      if (onset !== null) onsets.push(onset)
    }
    return onsets
  }

  it('fires once a note is stable, and only once while it rings', () => {
    expect(run([28, 28, 28, 28, 28, 28])).toEqual([28])
  })

  it('takes the same note again only if the string went silent while the app was speaking', () => {
    const rung: NoteTracker = { note: 33, count: 9, fired: true, last: 33, quietest: 0.1 }
    const replay = (t: NoteTracker) => {
      let onset: number | null = null
      for (let i = 0; i < 3; i++) {
        const [next, o] = trackNote(t, 33, 0.1)
        t = next
        onset ??= o
      }
      return onset
    }
    expect(replay(trackSilence(rung, 0.1))).toBeNull() // still ringing: not a new answer
    expect(replay(trackSilence(rung, 0))).toBe(33)
  })

  it('ignores short glitches', () => {
    expect(run([28, 40, 28, 28])).toEqual([])
  })

  it('fires again after a new note, or the same one plucked again', () => {
    expect(run([28, 28, 28, 33, 33, 33, null, 33, 33, 33], (i) => (i === 6 ? 0.01 : 0.1))).toEqual([28, 33, 33])
  })

  it('does not take a string that dies away for new notes', () => {
    // The pitch drops out, comes back, slips a semitone and an octave, while the sound only gets quieter.
    const dying = [33, 33, 33, null, 33, 33, 33, 34, 34, 34, 45, 45, 45, null, 33, 33, 33]
    expect(run(dying, (i) => 0.1 * 0.9 ** i)).toEqual([33])
  })
})
