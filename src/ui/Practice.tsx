// One lesson session: a note to find, the neck, and feedback that teaches rather than grades.
import { useEffect, useRef, useState } from 'react'
import { unlockAudio, type Mic } from '../audio/mic'
import { NEW_TRACKER, trackNote, type NoteTracker } from '../audio/pitch'
import { gotItSentence, shownSentence, stringHint, stringName, wrongSentence } from '../copy'
import type { Lesson } from '../lessons'
import { answer, nextPrompt, SESSION_LENGTH, startSession, type Session } from '../session'
import type { Saved } from '../storage'
import { noteAt, noteName, type Instrument, type Position } from '../theory'
import { Button, CheckIcon, CloseIcon, LevelMeter, MicIcon, NoteName, Progress as ProgressBar, Text, useClicks, useMedia } from './bits'
import { Fretboard, type Marker } from './Fretboard'
import { Setup } from './Setup'

const NEXT_AFTER_MS = 2000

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
  const [session, setSession] = useState<Session>(() => startSession(lesson, saved.progress, Math.random))
  const [notice, setNotice] = useState<string | null>(null) // short status, e.g. a tap on another string
  const [heard, setHeard] = useState<string | null>(null)
  const [setupOpen, setSetupOpen] = useState(setupFirst)
  const tracker = useRef<NoteTracker>(NEW_TRACKER)

  // The latest values for timers and audio callbacks.
  const latest = useRef({ session, progress: saved.progress })
  latest.current = { session, progress: saved.progress }

  const playing = saved.input === 'play' && mic.status === 'on'
  const wide = useMedia('(min-width: 900px)')
  const short = useMedia('(max-height: 700px)') // small phones such as an iPhone SE
  const clicks = useClicks()
  const { target, phase } = session
  const name = noteName(noteAt(instrument, target))
  const single = lesson.strings.length === 1

  function submit(at: Position, heardName?: string) {
    const r = answer(latest.current.session, latest.current.progress, at)
    if (r.ignored) {
      setNotice(`THIS LESSON IS THE ${stringName(instrument, lesson.strings[0] ?? 0).toUpperCase()}`)
      return
    }
    setNotice(null)
    setHeard(heardName ?? null)
    setSession(r.session)
    if (r.progress !== latest.current.progress) update((s) => ({ ...s, progress: r.progress }))
  }

  function next() {
    const n = nextPrompt(latest.current.session, latest.current.progress, Math.random)
    if (!n) return onEnd(latest.current.session.mixedUp)
    setSession(n)
    setHeard(null)
    setNotice(null)
  }

  // Correct or shown-and-found: move on by itself after a moment.
  useEffect(() => {
    if (phase !== 'correct' && phase !== 'gotIt') return
    const t = setTimeout(next, NEXT_AFTER_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, session.prompt])

  // A shown note may sit off screen on a long neck: bring it into view.
  useEffect(() => {
    if (phase !== 'shown') return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector(`[data-pos="${target.string}:${target.fret}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still ? 'auto' : 'smooth' })
  }, [phase, target])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), NEXT_AFTER_MS)
    return () => clearTimeout(t)
  }, [notice])

  // A played note answers like a tap on the place where that note is on the target string.
  useEffect(() => {
    if (!playing || setupOpen || !mic.reading) return
    const [t, onset] = trackNote(tracker.current, mic.reading.midi === null ? null : Math.round(mic.reading.midi))
    tracker.current = t
    if (onset === null) return
    const { session: s } = latest.current
    const want = noteAt(instrument, s.target)
    // An octave off still counts: it is the right note, and pitch detection can slip an octave.
    if (onset === want || Math.abs(onset - want) === 12) return submit(s.target, noteName(onset))
    const fret = onset - (instrument.tuning[s.target.string] ?? 0)
    submit({ string: s.target.string, fret: fret >= 0 && fret <= 24 ? fret : -1 }, noteName(onset))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mic.reading])

  function togglePlay() {
    if (playing) {
      mic.stop()
      update((s) => ({ ...s, input: 'tap' }))
    } else if (saved.input === 'play') {
      unlockAudio()
      void mic.start(saved.deviceId)
    } else {
      setSetupOpen(true)
    }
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
          update((s) => ({ ...s, input: 'play', deviceId }))
          setSetupOpen(false)
        }}
      />
    )
  }

  const markers: Marker[] = []
  if (session.wrongAt) markers.push({ at: session.wrongAt, kind: 'wrong' })
  if (phase === 'correct' || phase === 'gotIt') markers.push({ at: session.foundAt ?? target, kind: 'found' })
  if (phase === 'shown') markers.push({ at: target, kind: 'target' })

  const feedback: { check?: boolean; status?: string; sentence?: string } = (() => {
    if (notice) return { status: notice }
    switch (phase) {
      case 'ask':
        return { status: playing ? `LISTENING · ${clicks ? 'CLICK' : 'TAP'} OR PLAY` : 'FIND IT ON THE NECK' }
      case 'wrong': {
        // The sentence names what you hit; no ✕ here, the neck already shows one.
        const sentence = session.wrongAt && session.wrongAt.fret >= 0 ? wrongSentence(instrument, session.wrongAt) : undefined
        if (heard) return { status: `HEARD ${heard} · TRY AGAIN` }
        return sentence ? { sentence } : { status: 'TRY AGAIN' }
      }
      case 'shown':
        return { status: 'HERE IT IS', sentence: shownSentence(name, target.fret, playing, clicks) }
      case 'correct':
        return { check: true, status: 'CORRECT' }
      case 'gotIt':
        return { status: 'GOT IT', sentence: gotItSentence(name, target.fret) }
    }
  })()

  const done = session.prompt + (phase === 'correct' || phase === 'gotIt' ? 1 : 0)

  return (
    <main className="screen practice">
      <h1 className="sr-only">{lesson.title} lesson</h1>
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Close lesson (progress is saved)" onClick={onExit}>
          <CloseIcon />
        </button>
        <ProgressBar done={done} total={SESSION_LENGTH} label="Notes in this session" />
        <button type="button" className={`connect-pill${playing ? ' on' : ''}`} aria-pressed={playing} onClick={togglePlay}>
          {playing ? <span className="dot" aria-hidden="true" /> : <MicIcon />}
          {playing ? 'Bass connected' : 'Connect your bass'}
        </button>
      </div>

      <section className="note-card" aria-live="polite">
        <p className="muted">Find</p>
        <p className="note">
          <NoteName name={name} />
        </p>
        <p className="muted">{stringHint(instrument, target.string)}</p>
      </section>

      <div className="practice-neck">
        <Fretboard
          instrument={instrument}
          fromFret={lesson.fromFret}
          toFret={lesson.toFret}
          activeStrings={single ? lesson.strings : [target.string]}
          markers={markers}
          onTap={submit}
          row={wide ? 56 : short ? 52 : 64}
        />
        {playing && <LevelMeter level={mic.reading?.level ?? 0} />}

        <div className="feedback" role="status" aria-live="polite">
          {feedback.check && (
            <span className="verdict">
              <CheckIcon />
            </span>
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
          {(phase === 'correct' || phase === 'gotIt') && (
            <Button kind="tertiary" onClick={next}>
              Next note
            </Button>
          )}
        </div>
        <p className="mono muted desktop-only keys">CLICK THE FRET · OR USE ARROW KEYS AND ENTER</p>
      </div>
    </main>
  )
}
