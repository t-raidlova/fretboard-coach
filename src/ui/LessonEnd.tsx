// After a session: notes known (each note with two dots, so the rule is visible), notes still mixed up,
// and what to do next.
import { endHeading } from '../copy'
import { lessonNumber, lessonPositions, type Lesson } from '../lessons'
import { isKnown, isLessonDone, KNOWN_STREAK, lessonCount, nextLessonAfter, type Progress } from '../progress'
import { noteAt, noteName, positionKey, type Instrument } from '../theory'
import { Button, NoteName } from './bits'

type Props = {
  instrument: Instrument
  lessons: Lesson[]
  lesson: Lesson
  progress: Progress
  mixedUp: string[]
  onStart: (lesson: Lesson) => void
  onHome: () => void
}

export function LessonEnd({ instrument, lessons, lesson, progress, mixedUp, onStart, onHome }: Props) {
  const done = isLessonDone(progress, lesson)
  const count = lessonCount(progress, lesson)
  const next = nextLessonAfter(lessons, lesson)
  const positions = lessonPositions(lesson)
  const isAll = lesson.strings.length > 1
  const title = lesson.title
  const nameOf = (key: string) => {
    const p = positions.find((q) => positionKey(q) === key)
    return p ? noteName(noteAt(instrument, p)) : '?'
  }
  // A note missed in this session but answered right since then is no longer a mix-up.
  const stillMixedUp = [...new Set(mixedUp.filter((k) => !isKnown(progress[k])).map(nameOf))]

  return (
    <main className="screen end">
      <header>
        <p className="mono muted">
          LESSON {lessonNumber(lessons, lesson)} · {title.toUpperCase()}
        </p>
        <h1>{endHeading(title, done, stillMixedUp.length)}</h1>
      </header>

      <section className="card">
        <p className="mono muted">NOTES KNOWN</p>
        <p className="stat">
          {count.known} of {count.total}
        </p>
        {lesson.strings.map((s) => (
          <div key={s} className="note-dots">
            {isAll && <span className="mono muted dots-string">{instrument.stringNames[s]}</span>}
            <ul>
              {positions
                .filter((p) => p.string === s)
                .map((p) => {
                  const streak = Math.min(progress[positionKey(p)]?.streak ?? 0, KNOWN_STREAK)
                  const name = noteName(noteAt(instrument, p))
                  const state = streak >= KNOWN_STREAK ? 'known' : `${streak} of ${KNOWN_STREAK}`
                  return (
                    <li key={positionKey(p)} className={streak >= KNOWN_STREAK ? 'known' : undefined} aria-label={`${name}: ${state}`}>
                      <span className="dots-name" aria-hidden="true">
                        <NoteName name={name} />
                      </span>
                      <span className="dots" aria-hidden="true">
                        {Array.from({ length: KNOWN_STREAK }, (_, i) => (
                          <span key={i} className={i < streak ? 'dot on' : 'dot'} />
                        ))}
                      </span>
                    </li>
                  )
                })}
            </ul>
          </div>
        ))}
        <p className="muted small">
          {done
            ? `They still come back now and then${isAll ? '' : ' in All strings'}, so they stay fresh.`
            : 'A note is known when you get it right on the first try twice in a row.'}
        </p>
      </section>

      {!done && stillMixedUp.length > 0 && (
        <section className="card">
          <p className="mono muted">NOTES YOU MIXED UP</p>
          <ul className="chips">
            {stillMixedUp.map((n) => (
              <li key={n} className="chip mono">
                <NoteName name={n} />
              </li>
            ))}
          </ul>
          <p className="muted small">They come back more often when you keep practising {isAll ? 'all strings' : `the ${title}`}.</p>
        </section>
      )}

      <div className="actions bottom">
        {done ? (
          <>
            {next && <Button onClick={() => onStart(next)}>Next lesson: {next.title}</Button>}
            <Button kind={next ? 'secondary' : 'primary'} onClick={() => onStart(lesson)}>
              Practise {title} anyway
            </Button>
          </>
        ) : (
          <>
            <Button onClick={() => onStart(lesson)}>Keep going: {title}</Button>
            {next && (
              <Button kind="secondary" onClick={() => onStart(next)}>
                Next lesson: {next.title}
              </Button>
            )}
          </>
        )}
        <Button kind="tertiary" onClick={onHome}>
          All lessons
        </Button>
      </div>
    </main>
  )
}
