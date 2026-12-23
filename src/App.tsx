import { useEffect, useMemo, useState } from 'react'
import { unlockAudio, useMic } from './audio/mic'
import { buildLessons, type Lesson } from './lessons'
import { recommendedLesson } from './progress'
import { load, save, type Saved } from './storage'
import { INSTRUMENTS } from './theory'
import { Home } from './ui/Home'
import { LessonEnd } from './ui/LessonEnd'
import { Practice } from './ui/Practice'
import { useBack, useScreenFocus } from './ui/bits'

type Screen =
  | { name: 'home'; justSaved?: boolean }
  | { name: 'practice'; lesson: Lesson; run: number; setupFirst?: boolean }
  | { name: 'end'; lesson: Lesson; mixedUp: string[] }

const SAVED_NOTICE_MS = 3000

export function App() {
  const [saved, setSaved] = useState<Saved>(load)
  const instrument = INSTRUMENTS[saved.instrument]
  const progress = saved.progress[saved.instrument]
  const lessons = useMemo(() => buildLessons(instrument, saved.maxFret), [instrument, saved.maxFret])
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const connected = saved.connected.includes(instrument.id)
  const mic = useMic()
  useScreenFocus(screen.name)

  // From a lesson or its end. "Keep going" may still be waiting for the microphone, so stop it there too.
  function goHome() {
    mic.stop()
    setScreen((s) => ({ name: 'home', justSaved: s.name === 'practice' }))
  }
  useBack(screen.name !== 'home', goHome)

  useEffect(() => save(saved), [saved])

  // Practised in another tab: take that progress over, or the next save here would erase it.
  useEffect(() => {
    if (screen.name !== 'home') return
    const sync = () => setSaved(load())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [screen.name])

  // Microphone access only starts from a click (and only after the player set it up).
  async function start(lesson: Lesson, setupFirst = false) {
    if (setupFirst) return setScreen({ name: 'practice', lesson, run: Date.now(), setupFirst })
    const play = saved.input === 'play' && connected
    if (saved.sound || play) unlockAudio()
    if (play) {
      const listening = await mic.start(saved.deviceId)
      if (listening === null) return // clicked again: the later click goes on
      if (!listening) setSaved((s) => ({ ...s, input: 'tap' }))
    }
    setScreen({ name: 'practice', lesson, run: Date.now() })
  }

  // A lesson still waiting for the microphone was built for the old choice: drop it.
  function choose(change: Partial<Saved>) {
    mic.stop()
    setSaved((s) => ({ ...s, ...change }))
  }

  useEffect(() => {
    if (screen.name !== 'home' || !screen.justSaved) return
    const t = setTimeout(() => setScreen({ name: 'home' }), SAVED_NOTICE_MS)
    return () => clearTimeout(t)
  }, [screen])

  // When every lesson is done, All strings stays the one to keep fresh.
  const recommended = recommendedLesson(lessons, progress, saved.lastLesson[saved.instrument]) ?? (lessons.at(-1) as Lesson)

  switch (screen.name) {
    case 'home':
      return (
        <Home
          instrument={instrument}
          lessons={lessons}
          progress={progress}
          connected={connected}
          recommended={recommended}
          maxFret={saved.maxFret}
          justSaved={!!screen.justSaved}
          onInstrument={(id) => choose({ instrument: id })}
          onMaxFret={(maxFret) => choose({ maxFret })}
          onStart={(l) => void start(l)}
          onConnect={() => void start(recommended, true)}
        />
      )
    case 'practice':
      return (
        <Practice
          key={screen.run}
          instrument={instrument}
          lesson={screen.lesson}
          setupFirst={screen.setupFirst}
          saved={saved}
          update={setSaved}
          mic={mic}
          onExit={goHome}
          onEnd={(mixedUp) => {
            mic.stop()
            setScreen({ name: 'end', lesson: screen.lesson, mixedUp })
          }}
        />
      )
    case 'end':
      return (
        <LessonEnd
          instrument={instrument}
          lessons={lessons}
          lesson={screen.lesson}
          progress={progress}
          mixedUp={screen.mixedUp}
          onStart={(l) => void start(l)}
          onHome={goHome}
        />
      )
  }
}
