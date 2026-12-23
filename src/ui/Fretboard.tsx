// The neck, drawn like tab: highest string on top. Any tuning and fret range works.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { INLAYS, noteAt, noteName, positionKey, samePosition, type Instrument, type Position } from '../theory'
import { stringName, stringSide } from '../copy'
import { DEFAULT_FRET } from '../lessons'
import { CloseIcon, Text } from './bits'

export type Marker = { at: Position; kind: 'found' | 'wrong' | 'target' }

type Props = {
  instrument: Instrument
  toFret: number
  activeStrings: number[]
  markers: Marker[]
  onTap: (p: Position) => void
  row?: number // string spacing; the phone neck uses taller rows, so it fills the screen and is easier to hit
  minScale?: number // a long neck scrolls rather than shrinking further: 0.85 keeps a fret ~44 px for a finger
}

const OPEN = 48 // open position, left of the nut
const CELL = 52 // one fret
const OVERHANG = 14 // neck past the last fret
const NUMBERS = 40 // fret numbers row

export function Fretboard({ instrument, toFret, activeStrings, markers, onTap, row: ROW = 56, minScale = 0.85 }: Props) {
  const TOP = ROW / 2
  const strings = instrument.tuning.length
  const wireX = (k: number) => OPEN + k * CELL // 0 is the nut
  const widthTo = (fret: number) => wireX(fret) + OVERHANG
  const centerX = (fret: number) => (fret === 0 ? OPEN / 2 - 2 : wireX(fret) - CELL / 2)
  const rowY = (s: number) => TOP + (strings - 1 - s) * ROW
  const W = widthTo(toFret)
  // A neck shorter than the default stays narrower, or it would grow taller than the screen.
  const maxWidth = `calc((100% - var(--names)) * ${W / widthTo(DEFAULT_FRET)})`
  const neckBottom = TOP + (strings - 1) * ROW + ROW / 2
  const H = neckBottom + NUMBERS
  const frets = Array.from({ length: toFret + 1 }, (_, i) => i)
  const order = instrument.tuning.map((_, i) => strings - 1 - i) // top row first
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  const inlays = INLAYS.filter((i) => i <= toFret)
  const inset = strings > 5 ? 1.5 : 0.5 // the double dot sits one string further in on a guitar
  const midY = TOP + ((strings - 1) * ROW) / 2

  const [focus, setFocus] = useState<Position>({ string: activeStrings[0] ?? 0, fret: 0 })

  // Arrow keys move between positions; only one of them is in the tab order.
  function onKeyDown(e: KeyboardEvent) {
    const move: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }
    const d = move[e.key]
    if (!d) return
    e.preventDefault()
    const next = {
      string: Math.min(strings - 1, Math.max(0, focus.string + d[0])),
      fret: Math.min(toFret, Math.max(0, focus.fret + d[1])),
    }
    setFocus(next)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-pos="${positionKey(next)}"]`)?.focus()
  }

  // The first arrow press anywhere on the page brings focus to the neck, so the keys work without tabbing in.
  const board = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!e.key.startsWith('Arrow') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const el = board.current
      const t = e.target as HTMLElement | null
      if (!el || (t && (el.contains(t) || t.closest('input, select, textarea, [contenteditable]')))) return
      e.preventDefault()
      el.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // A fade on the right edge says the neck goes on, until it is scrolled to the end.
  const scroller = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [toFret])

  return (
    <div className="neck-wrap">
      <div className="neck-scroll" ref={scroller}>
        <div className="neck-row">
          <div className="string-names" aria-hidden="true">
            {order.map((s) => (
              <span key={s} style={{ top: pct(rowY(s), H) }}>
                {/* Like tab: a small letter for the high string where two share a name. */}
                {stringSide(instrument, s) === 'high ' ? instrument.stringNames[s]?.toLowerCase() : instrument.stringNames[s]}
              </span>
            ))}
          </div>
          <div ref={board} className="fretboard" role="group" aria-label="Fretboard" onKeyDown={onKeyDown} style={{ minWidth: `${Math.round(W * minScale)}px`, maxWidth }}>
            <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
              <rect className="neck" x={0} y={0} width={W} height={neckBottom} rx={8} />
              {activeStrings.map((s) => (
                <rect key={s} className="band" x={0} y={rowY(s) - ROW / 2} width={W} height={ROW} rx={8} />
              ))}
              {inlays.map((i) =>
                (i === 12 ? [TOP + inset * ROW, TOP + (strings - 1 - inset) * ROW] : [midY]).map((y) => (
                  <circle key={`${i}-${y}`} className="inlay" cx={centerX(i)} cy={y} r={6} />
                )),
              )}
              {frets.slice(1).map((f) => (
                <line key={f} className="fret" x1={wireX(f)} x2={wireX(f)} y1={0} y2={neckBottom} />
              ))}
              <rect className="nut" x={OPEN - 3} y={0} width={6} height={neckBottom} rx={2} />
              {order.map((s) => (
                <line key={s} className={activeStrings.includes(s) ? 'string active' : 'string'} x1={0} x2={W} y1={rowY(s)} y2={rowY(s)} />
              ))}
            </svg>
            {/* Fret numbers are HTML, not SVG text, so they stay the size of the string names however wide the neck is drawn. */}
            <div className="fret-numbers" aria-hidden="true" style={{ top: pct(neckBottom, H), height: pct(NUMBERS, H) }}>
              {frets.map((f) => (
                <span key={f} style={{ left: pct(centerX(f), W) }}>
                  {f}
                </span>
              ))}
            </div>
            {order.flatMap((s) =>
              frets.map((fret) => {
                const at = { string: s, fret }
                const marker = markers.find((m) => samePosition(m.at, at))
                return (
                  <button
                    key={positionKey(at)}
                    type="button"
                    className="pos"
                    data-pos={positionKey(at)}
                    tabIndex={samePosition(at, focus) ? 0 : -1}
                    aria-label={`${stringName(instrument, s)}, ${fret === 0 ? 'open' : `fret ${fret}`}`}
                    onClick={() => {
                      setFocus(at)
                      onTap(at)
                    }}
                    style={{ left: pct(centerX(fret) - 24, W), top: pct(rowY(s) - ROW / 2, H), width: pct(48, W), height: pct(ROW, H) }}
                  >
                    {marker && (
                      <span className={`marker ${marker.kind}`}>
                        <span>
                          <Text>{noteName(noteAt(instrument, at))}</Text>
                        </span>
                        {marker.kind === 'wrong' && (
                          <span className="marker-x">
                            <CloseIcon />
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                )
              }),
            )}
          </div>
        </div>
      </div>
      {more && <div className="neck-fade" aria-hidden="true" />}
    </div>
  )
}
