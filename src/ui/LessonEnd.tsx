// After a session: notes known (each note with two dots, so the rule is visible), notes still mixed up,
// and what to do next.
import { endHeading } from '../copy'
import { lessonPositions, type Lesson } from '../lessons'
import { isKnown, isLessonDone, KNOWN_STREAK, lessonCount, type Progress } from '../progress'
import { noteAt, noteName, positionKey, type Instrument, type Position } from '../theory'
import { Button, ChevronIcon, Text } from './bits'

// More than this folds into one row per string, so the buttons stay on screen.
const MAX_TILES = 24
const MAX_ROWS = 4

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
  const { title } = lesson
  const done = isLessonDone(progress, lesson)
  const count = lessonCount(progress, lesson)
  const number = lessons.indexOf(lesson) + 1
  const next = lessons[number]
  const positions = lessonPositions(lesson)
  const titleOf = (s: number) => lessons.find((l) => l.strings.includes(s))?.title
  const isAll = lesson.id === 'all'
  // With all strings mixed, a note alone doesn't say where: "A · D string".
  const nameOf = (key: string) => {
    const p = positions.find((q) => positionKey(q) === key)
    return p ? `${noteName(noteAt(instrument, p))}${isAll ? ` · ${titleOf(p.string)}` : ''}` : '?'
  }
  // A note missed in this session but answered right since then is no longer a mix-up.
  const stillMixedUp = [...new Set(mixedUp.filter((k) => !isKnown(progress[k])).map(nameOf))]

  const rows = [...new Set(positions.map((p) => p.string))].map((string) => ({ string, notes: positions.filter((p) => p.string === string) }))
  const folded = positions.length > MAX_TILES || rows.length > MAX_ROWS

  const tiles = (notes: Position[]) => (
    <ul>
      {notes.map((p) => {
        const stats = progress[positionKey(p)]
        const streak = stats?.streak ?? 0
        const name = noteName(noteAt(instrument, p))
        return (
          <li key={positionKey(p)} className={isKnown(stats) ? 'known' : undefined} aria-label={`${name}: ${isKnown(stats) ? 'known' : `${streak} of ${KNOWN_STREAK}`}`}>
            <span className="dots-name" aria-hidden="true">
              <Text>{name}</Text>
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
  )

  const nextButton = next && (
    <Button kind={done ? 'primary' : 'secondary'} onClick={() => onStart(next)}>
      Next lesson: {next.title}
    </Button>
  )

  return (
    <main className="screen end">
      <header>
        <p className="mono muted">
          LESSON {number} · {title.toUpperCase()}
        </p>
        <h1>{endHeading(title, done, stillMixedUp.length)}</h1>
      </header>

      <section className="card">
        <p className="mono muted">NOTES KNOWN</p>
        <p className="stat">
          {count.known} of {count.total}
        </p>
        {!done && count.oneAway > 0 && (
          <p className="small accent">
            {count.oneAway} {count.known > 0 ? 'more ' : ''}{count.oneAway === 1 ? 'note is' : 'notes are'} one right answer away.
          </p>
        )}
        {rows.map(({ string, notes }) =>
          folded ? (
            <details key={string} className="string-group">
              <summary>
                <span>{titleOf(string)}</span>
                <span className="mono muted">
                  {notes.filter((p) => isKnown(progress[positionKey(p)])).length} of {notes.length}
                </span>
                <ChevronIcon down />
              </summary>
              <div className="note-dots">{tiles(notes)}</div>
            </details>
          ) : (
            <div key={string} className="note-dots">
              {isAll && <span className="mono muted dots-string">{instrument.stringNames[string]}</span>}
              {tiles(notes)}
            </div>
          ),
        )}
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
                <Text>{n}</Text>
              </li>
            ))}
          </ul>
          <p className="muted small">They come back more often when you keep practising {isAll ? 'all strings' : `the ${title}`}.</p>
        </section>
      )}

      <div className="actions bottom">
        {done && nextButton}
        <Button kind={done && next ? 'secondary' : 'primary'} onClick={() => onStart(lesson)}>
          {done ? `Practise ${title} anyway` : `Keep going: ${title}`}
        </Button>
        {!done && nextButton}
        <Button kind="tertiary" onClick={onHome}>
          All lessons
        </Button>
      </div>
    </main>
  )
}
