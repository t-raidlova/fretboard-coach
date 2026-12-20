import { useCallback, useEffect, useMemo, useState } from 'react'
import { unlockAudio, useMic } from './audio/mic'
import { buildLessons, type Lesson } from './lessons'
import { recommendedLesson } from './progress'
import { load, save, type Saved } from './storage'
import { BASS } from './theory'
import { Home } from './ui/Home'
import { LessonEnd } from './ui/LessonEnd'
import { Practice } from './ui/Practice'

type Screen =
  | { name: 'home'; justSaved?: boolean }
  | { name: 'practice'; lesson: Lesson; run: number; setupFirst?: boolean }
  | { name: 'end'; lesson: Lesson; mixedUp: string[] }

const SAVED_NOTICE_MS = 3000

export function App() {
  const instrument = BASS
  const [saved, setSaved] = useState<Saved>(load)
  const lessons = useMemo(() => buildLessons(instrument, saved.maxFret), [instrument, saved.maxFret])
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const mic = useMic()

  useEffect(() => save(saved), [saved])
  const update = useCallback((change: (s: Saved) => Saved) => setSaved(change), [])

  // Microphone access only starts from a click (and only after the player set it up).
  async function start(lesson: Lesson, setupFirst = false) {
    if (setupFirst) return setScreen({ name: 'practice', lesson, run: Date.now(), setupFirst })
    if (saved.input === 'play') {
      unlockAudio()
      if (!(await mic.start(saved.deviceId))) setSaved((s) => ({ ...s, input: 'tap' }))
    }
    setScreen({ name: 'practice', lesson, run: Date.now() })
  }

  useEffect(() => {
    if (screen.name !== 'home' || !screen.justSaved) return
    const t = setTimeout(() => setScreen({ name: 'home' }), SAVED_NOTICE_MS)
    return () => clearTimeout(t)
  }, [screen])

  // When every lesson is done, All strings stays the one to keep fresh.
  const recommended = recommendedLesson(lessons, saved.progress) ?? (lessons.at(-1) as Lesson)

  switch (screen.name) {
    case 'home':
      return (
        <Home
          lessons={lessons}
          progress={saved.progress}
          recommended={recommended}
          maxFret={saved.maxFret}
          justSaved={!!screen.justSaved}
          onMaxFret={(maxFret) => setSaved((s) => ({ ...s, maxFret }))}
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
          update={update}
          mic={mic}
          onExit={() => {
            mic.stop()
            setScreen({ name: 'home', justSaved: true })
          }}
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
          progress={saved.progress}
          mixedUp={screen.mixedUp}
          onStart={(l) => void start(l)}
          onHome={() => setScreen({ name: 'home' })}
        />
      )
  }
}
