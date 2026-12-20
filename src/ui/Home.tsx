// One screen for first launch and for coming back: what this is, how far up the neck, the lessons, one button.
import { MAX_FRET, MIN_FRET, type Lesson } from '../lessons'
import { isLessonDone, lessonCount, type Progress } from '../progress'
import { Button, CheckIcon, ChevronIcon } from './bits'

type Props = {
  lessons: Lesson[]
  progress: Progress
  recommended: Lesson
  maxFret: number
  justSaved: boolean
  onMaxFret: (fret: number) => void
  onStart: (lesson: Lesson) => void
  onConnect: () => void
}

export function Home({ lessons, progress, recommended, maxFret, justSaved, onMaxFret, onStart, onConnect }: Props) {
  const started = Object.keys(progress).length > 0

  return (
    <main className="screen home">
      <header className="home-intro">
        <p className="mono accent" role="status">
          {justSaved ? 'PROGRESS SAVED · PICK UP ANY TIME' : 'FRETBOARD COACH'}
        </p>
        <h1>
          Know every note <br />
          on your bass
        </h1>
        <p className="muted">One string at a time, at your own pace.</p>
      </header>

      <section className="lessons" aria-label="Lessons">
        <div className="frets">
          <h2 className="mono" id="frets-label">
            FRETS
          </h2>
          <div className="stepper" role="group" aria-labelledby="frets-label">
            <button type="button" className="step" aria-label="Fewer frets" disabled={maxFret <= MIN_FRET} onClick={() => onMaxFret(maxFret - 1)}>
              −
            </button>
            <output className="mono" aria-live="polite">
              0–{maxFret}
            </output>
            <button type="button" className="step" aria-label="More frets" disabled={maxFret >= MAX_FRET} onClick={() => onMaxFret(maxFret + 1)}>
              +
            </button>
          </div>
        </div>
        {lessons.map((lesson, i) => {
          const c = lessonCount(progress, lesson)
          const done = isLessonDone(progress, lesson)
          const current = lesson === recommended
          return (
            <button key={lesson.id} type="button" className={`row${current ? ' current' : ''}${done ? ' done' : ''}`} aria-current={current ? 'step' : undefined} onClick={() => onStart(lesson)}>
              <span className="badge">{done ? <CheckIcon /> : i + 1}</span>
              <span className="row-title">{lesson.title}</span>
              <span className="row-count mono">{c.started ? `${c.known} of ${c.total} notes` : `${c.total} notes`}</span>
              <ChevronIcon />
            </button>
          )
        })}
      </section>

      <div className="home-action">
        <Button onClick={() => onStart(recommended)}>{started ? `Continue: ${recommended.title}` : 'Start lesson 1'}</Button>
        {/* First launch only: later the lesson's top bar is the way in. */}
        {!started && (
          <Button kind="secondary" onClick={onConnect}>
            Connect your bass first
          </Button>
        )}
      </div>
    </main>
  )
}
