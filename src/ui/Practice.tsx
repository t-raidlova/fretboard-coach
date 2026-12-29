// One lesson session: a note to find, the neck, and feedback that teaches rather than grades.
import { useEffect, useRef, useState } from 'react'
import { unlockAudio, type Mic } from '../audio/mic'
import { NEW_TRACKER, trackNote, trackSilence, type NoteTracker } from '../audio/pitch'
import { ding, isAppSounding, knock, say } from '../audio/voice'
import { capitalize, gotItSentence, lostSentence, otherStringSentence, shownSentence, spokenNote, spokenPlace, stringHint, wrongSentence } from '../copy'
import type { Lesson } from '../lessons'
import { answer, comesBack, isAnswered, isOnOtherString, nextPrompt, playedAt, SESSION_LENGTH, startSession, type Session } from '../session'
import type { Saved } from '../storage'
import { noteAt, noteName, type Instrument, type Position } from '../theory'
import { Button, CheckIcon, CloseIcon, LevelMeter, MicIcon, Progress as ProgressBar, SoundIcon, Text, useClicks, useMedia, useScreenFocus } from './bits'
import { Fretboard, type Marker } from './Fretboard'
import { Setup } from './Setup'

const NEXT_AFTER_MS = 2000
const READ_MS = 4000 // when there is a place or a sentence to take in
// String spacing by number of strings, so a bigger neck still leaves room for the feedback under it.
const ROWS: Record<'wide' | 'wideShort' | 'phone' | 'phoneShort' | 'phoneTiny', Record<number, number>> = {
  wide: { 4: 56, 5: 45, 6: 37 },
  wideShort: { 4: 38, 5: 31, 6: 27 },
  phone: { 4: 64, 5: 54, 6: 46 },
  phoneShort: { 4: 50, 5: 44, 6: 38 },
  phoneTiny: { 4: 48, 5: 41, 6: 36 },
}

type Feedback = { check?: boolean; heard?: string | null; status?: string; sentence?: string }

type Props = {
  instrument: Instrument
  lesson: Lesson
  saved: Saved
  update: (change: (s: Saved) => Saved) => void
  mic: Mic
  onExit: () => void
  onEnd: (mixedUp: string[]) => void
  setupFirst?: boolean // opened from Home's "Connect your bass first"
}

export function Practice({ instrument, lesson, saved, update, mic, onExit, onEnd, setupFirst = false }: Props) {
  const progress = saved.progress[instrument.id]
  const [session, setSession] = useState<Session>(() => startSession(lesson, progress, Math.random))
  const [notice, setNotice] = useState<Feedback | null>(null) // for a moment, e.g. after a tap on another string
  const [heard, setHeard] = useState<string | null>(null)
  const [setupOpen, setSetupOpen] = useState(setupFirst)
  useScreenFocus(setupOpen ? 'setup' : 'lesson')
  const tracker = useRef<NoteTracker>(NEW_TRACKER)

  // The latest values for timers and audio callbacks.
  const latest = useRef({ session, progress })
  latest.current = { session, progress }

  const playing = saved.input === 'play' && mic.status === 'on'
  const wide = useMedia('(min-width: 900px)')
  // What is left under the browser's bars: most phones are low, an iPhone SE is tiny. So is a window on a small laptop.
  const low = useMedia('(max-height: 780px)')
  const tiny = useMedia('(max-height: 655px)')
  const narrow = useMedia('(max-width: 350px)') // the top bar has to stay on one row
  const clicks = useClicks()
  const act = clicks ? 'Click' : 'Tap'
  const { target, phase } = session
  const name = noteName(noteAt(instrument, target))
  const single = lesson.strings.length === 1

  const sayOtherString = () => setNotice({ sentence: otherStringSentence(instrument, latest.current.session.target.string) })

  function submit(at: Position, heardName?: string) {
    if (!single && isOnOtherString(latest.current.session, instrument, at)) return sayOtherString()
    const r = answer(latest.current.session, latest.current.progress, at)
    if (r.ignored) {
      setNotice({ status: `THIS LESSON IS ${single ? 'THE' : 'BOTH'} ${lesson.title.toUpperCase()}` })
      return
    }
    // Only for played notes: eyes are on the instrument, and silence could also mean "not heard".
    if (saved.sound && heardName && !isAnswered(r.session.phase)) knock()
    setNotice(null)
    setHeard(heardName ?? null)
    setSession(r.session)
    if (r.progress !== latest.current.progress) {
      update((s) => ({ ...s, progress: { ...s.progress, [instrument.id]: r.progress }, lastLesson: { ...s.lastLesson, [instrument.id]: lesson.id } }))
    }
  }

  function next() {
    const n = nextPrompt(latest.current.session, latest.current.progress, Math.random)
    if (!n) return onEnd(latest.current.session.mixedUp)
    setSession(n)
    setHeard(null)
    setNotice(null)
  }

  // The cable was pulled or the browser took the microphone away: say why the app stopped listening.
  const wasPlaying = useRef(false)
  useEffect(() => {
    if (wasPlaying.current && !playing && saved.input === 'play') setNotice({ sentence: lostSentence(instrument, act) })
    wasPlaying.current = playing && !setupOpen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, setupOpen])

  // Correct or shown-and-found: move on by itself after a moment.
  useEffect(() => {
    if (!isAnswered(phase) || setupOpen) return
    const t = setTimeout(next, phase === 'gotIt' ? READ_MS : NEXT_AFTER_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, session.prompt, setupOpen])

  // Optional sound: the voice says each new note, and its place after the second miss. A ding confirms
  // a right answer (a wrong played note knocks, see submit).
  const { sound } = saved
  useEffect(() => {
    if (sound && !setupOpen) return say(spokenNote(instrument, target, !single))
  }, [sound, setupOpen, instrument, target, single, session.prompt])
  useEffect(() => {
    if (sound && !setupOpen && phase === 'shown') return say(spokenPlace(instrument, target))
  }, [sound, setupOpen, instrument, target, phase])
  useEffect(() => {
    if (sound && isAnswered(phase)) ding()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, session.prompt])

  // A long neck starts each note at the open string; a shown note may sit off screen, so bring it into view.
  useEffect(() => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    if (phase === 'ask') document.querySelector('.neck-scroll')?.scrollTo({ left: 0, behavior })
    if (phase !== 'shown') return
    document.querySelector(`[data-pos="${target.string}:${target.fret}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior })
  }, [phase, target])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), notice.sentence ? READ_MS : NEXT_AFTER_MS)
    return () => clearTimeout(t)
  }, [notice])

  useEffect(() => {
    if (!mic.reading) return
    if (isAppSounding()) {
      tracker.current = trackSilence(tracker.current, mic.reading.level)
      return
    }
    const [t, onset] = trackNote(tracker.current, mic.reading.midi === null ? null : Math.round(mic.reading.midi), mic.reading.level)
    tracker.current = t
    if (onset === null || !playing || setupOpen) return // the string tuned in the guide may still ring when the lesson starts
    const { session: s } = latest.current
    if (isAnswered(s.phase)) return
    const at = playedAt(s, instrument, onset)
    if (at === 'otherString') return sayOtherString()
    submit(at, noteName(onset))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mic.reading])

  function toggleSound() {
    if (!sound) unlockAudio()
    update((s) => ({ ...s, sound: !s.sound }))
  }

  async function togglePlay() {
    setNotice(null)
    if (playing) {
      mic.stop()
      update((s) => ({ ...s, input: 'tap' }))
      return
    }
    // Set up before: connect straight away. The guide opens the first time, or when the microphone fails.
    if (saved.connected.includes(instrument.id)) {
      unlockAudio()
      const listening = await mic.start(saved.deviceId)
      if (listening) update((s) => ({ ...s, input: 'play' }))
      if (listening !== false) return
    }
    setSetupOpen(true)
  }

  if (setupOpen) {
    return (
      <Setup
        instrument={instrument}
        mic={mic}
        deviceId={saved.deviceId}
        onClose={() => {
          mic.stop()
          setSetupOpen(false)
        }}
        onDone={(deviceId) => {
          update((s) => ({ ...s, input: 'play', deviceId, connected: [...new Set([...s.connected, instrument.id])] }))
          setSetupOpen(false)
        }}
      />
    )
  }

  const markers: Marker[] = []
  if (session.wrongAt) markers.push({ at: session.wrongAt, kind: 'wrong' })
  if (isAnswered(phase)) markers.push({ at: session.foundAt ?? target, kind: 'found' })
  if (phase === 'shown') markers.push({ at: target, kind: 'target' })

  const feedback: Feedback = (() => {
    if (notice) return notice
    switch (phase) {
      case 'ask':
        // While playing, a new reading redraws the screen many times a second, so this stays current.
        if (playing && isAppSounding()) return { status: 'WAIT FOR THE VOICE' }
        return { status: playing ? `LISTENING · ${act.toUpperCase()} OR PLAY` : `FIND IT ON THE NECK${wide && clicks ? ' · CLICK, OR ARROW KEYS AND ENTER' : ''}` }
      case 'wrong':
        // The sentence names what you hit; no ✕ here, the neck already shows one.
        return heard || !session.wrongAt ? { heard, status: 'TRY AGAIN' } : { sentence: wrongSentence(instrument, session.wrongAt) }
      case 'shown':
        return { status: 'HERE IT IS', sentence: shownSentence(name, target.fret, playing ? 'Play' : act) }
      case 'correct':
        return { check: true, status: 'CORRECT' }
      case 'gotIt':
        return { status: 'GOT IT', sentence: gotItSentence(name, target.fret, comesBack(session)) }
    }
  })()

  const done = session.prompt + (isAnswered(phase) ? 1 : 0)

  return (
    <main className={`screen practice${instrument.tuning.length > 4 ? ' many' : ''}`}>
      <h1 className="sr-only">{lesson.title} lesson</h1>
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Close lesson (progress is saved)" onClick={onExit}>
          <CloseIcon />
        </button>
        <ProgressBar done={done} total={SESSION_LENGTH} label="Notes in this session" />
        <button type="button" className={`icon-btn sound${sound ? ' on' : ''}`} aria-label="Say each note aloud" title={sound ? 'Sound on' : 'Sound off'} aria-pressed={sound} onClick={toggleSound}>
          <SoundIcon on={sound} />
        </button>
        <button type="button" className={`connect-pill${playing ? ' on' : ''}`} aria-pressed={playing} onClick={() => void togglePlay()}>
          {playing ? <span className="dot" aria-hidden="true" /> : <MicIcon />}
          {playing ? `${capitalize(instrument.word)} connected` : `Connect ${narrow ? '' : 'your '}${instrument.word}`}
        </button>
      </div>

      <section className="note-card" aria-live="polite">
        <p className="muted">Find</p>
        <p className="note">
          <Text>{name}</Text>
        </p>
        <p className="muted">{stringHint(instrument, target.string)}</p>
      </section>

      <div className="practice-neck">
        <Fretboard
          instrument={instrument}
          toFret={lesson.toFret}
          activeStrings={single ? lesson.strings : [target.string]}
          markers={markers}
          onTap={submit}
          row={ROWS[wide ? (low ? 'wideShort' : 'wide') : tiny ? 'phoneTiny' : low ? 'phoneShort' : 'phone'][instrument.tuning.length]}
          minScale={wide ? 0.72 : undefined}
        />
        {playing && <LevelMeter level={mic.reading?.level ?? 0} />}

        <div className="feedback" role="status" aria-live="polite">
          {feedback.check && (
            <span className="verdict">
              <CheckIcon />
            </span>
          )}
          {/* The played note is as big as the ✓: it has to be read from a music stand. */}
          {feedback.heard && (
            <p className="heard">
              <CloseIcon />
              <span>
                <span className="sr-only">Heard </span>
                <Text>{feedback.heard}</Text>
              </span>
            </p>
          )}
          {feedback.status && (
            <p className={feedback.check ? 'mono verdict-label' : 'mono'}>
              <Text>{feedback.status}</Text>
            </p>
          )}
          {feedback.sentence && (
            <p className="sentence">
              <Text>{feedback.sentence}</Text>
            </p>
          )}
        </div>

        <div className="actions">
          {isAnswered(phase) && (
            <Button kind="tertiary" onClick={next}>
              Next note
            </Button>
          )}
        </div>
      </div>
    </main>
  )
}
