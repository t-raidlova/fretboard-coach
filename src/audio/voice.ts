// The app's own sounds: a voice that says the note to find, a ding for a right answer and
// a knock for a wrong played note. All are made on the device: only voices installed on it are used, never a server one.
import { unlockAudio } from './mic'

const TAIL_MS = 250 // the room and the analysis buffer still hold the sound for a moment

// While the app makes a sound, the microphone would hear it as a note.
let quietUntil = 0
export const isAppSounding = () => performance.now() < quietUntil

// Clear women's voices, best first: Apple, then Windows. Apple devices also list joke voices ("Bad News", "Bells") as English ones.
const GOOD_VOICES = ['Samantha', 'Karen', 'Moira', 'Tessa', 'Microsoft Zira', 'Microsoft Hazel', 'Microsoft Susan']
const JOKE_VOICES = ['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Fred', 'Good News', 'Jester', 'Junior', 'Kathy', 'Organ', 'Ralph', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox']

type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'default'>

// A known clear voice, then the player's own default if it is English, then any other that isn't a joke.
export function pickVoice<V extends Voice>(all: V[]): V | undefined {
  const voices = all.filter((v) => v.localService && v.lang.startsWith('en') && !JOKE_VOICES.some((j) => v.name.startsWith(j)))
  const good = GOOD_VOICES.flatMap((g) => voices.filter((v) => v.name.startsWith(g)))
  return good[0] ?? voices.find((v) => v.default) ?? voices[0]
}

// Longest the text can take to say, in case the browser never reports the end of speech.
const maxSpeechMs = (text: string) => 1500 + text.length * 90

// Says the text and returns a function that stops it. Silent where there is no local English voice.
export function say(text: string): () => void {
  if (!('speechSynthesis' in window)) return () => {}
  let stopped = false
  const speak = () => {
    const voice = pickVoice(speechSynthesis.getVoices())
    if (stopped || !voice) return
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.rate = 0.9
    u.onend = u.onerror = () => {
      if (!stopped) quietUntil = performance.now() + TAIL_MS
    }
    const limit = () => {
      if (!stopped) quietUntil = performance.now() + maxSpeechMs(text)
    }
    u.onstart = limit // speech can start late
    limit()
    speechSynthesis.speak(u)
  }
  // Some browsers load the voices only after the first request.
  if (speechSynthesis.getVoices().length > 0) speak()
  else speechSynthesis.addEventListener('voiceschanged', speak, { once: true })
  return () => {
    stopped = true
    speechSynthesis.removeEventListener('voiceschanged', speak)
    speechSynthesis.cancel()
    quietUntil = performance.now() + TAIL_MS
  }
}

type Tone = { frequency: number; volume: number; ms: number; type?: OscillatorType }

// Struck sounds: each tone starts at once and dies away.
function strike(tones: Tone[]): void {
  const ctx = unlockAudio()
  const now = ctx.currentTime
  for (const { frequency, volume, ms, type = 'sine' } of tones) {
    const tone = ctx.createOscillator()
    const gain = ctx.createGain()
    const end = now + ms / 1000
    tone.type = type
    tone.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    tone.connect(gain).connect(ctx.destination)
    tone.start(now)
    tone.stop(end)
  }
  quietUntil = performance.now() + Math.max(...tones.map((t) => t.ms)) + TAIL_MS
}

// A right answer.
export const ding = () =>
  strike([
    { frequency: 1568, volume: 0.15, ms: 600 },
    { frequency: 3136, volume: 0.05, ms: 600 },
  ])

// A wrong played note: a dry woodblock, short so the app soon listens again.
export const knock = () =>
  strike([
    { frequency: 520, volume: 0.2, ms: 70, type: 'triangle' },
    { frequency: 810, volume: 0.08, ms: 50 },
  ])
