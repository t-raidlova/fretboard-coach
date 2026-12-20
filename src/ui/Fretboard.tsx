// The neck, drawn like tab: highest string on top. Any tuning and fret range works,
// so guitar or a 5-string bass only need another Instrument.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { INLAYS, noteAt, noteName, positionKey, samePosition, type Instrument, type Position } from '../theory'
import { CloseIcon, NoteName } from './bits'

export type Marker = { at: Position; kind: 'found' | 'wrong' | 'target' }

type Props = {
  instrument: Instrument
  fromFret: number
  toFret: number
  activeStrings: number[]
  markers: Marker[]
  onTap?: (p: Position) => void
  row?: number // string spacing; the phone neck uses taller rows, so it fills the screen and is easier to hit
}

const OPEN = 48 // open position, left of the nut
const CELL = 52 // one fret
const OVERHANG = 14 // neck past the last fret
const NUMBERS = 40 // fret numbers row
const MIN_SCALE = 0.85 // a long neck scrolls rather than shrinking a fret below ~44 px

export function Fretboard({ instrument, fromFret, toFret, activeStrings, markers, onTap, row: ROW = 56 }: Props) {
  const TOP = ROW / 2
  const strings = instrument.tuning.length
  const base = fromFret === 0 ? 0 : fromFret - 1 // the wire at the left edge
  const startX = fromFret === 0 ? OPEN : 8
  const wireX = (k: number) => startX + (k - base) * CELL
  const centerX = (fret: number) => (fret === 0 ? OPEN / 2 - 2 : wireX(fret) - CELL / 2)
  const rowY = (s: number) => TOP + (strings - 1 - s) * ROW
  const W = wireX(toFret) + OVERHANG
  const neckBottom = TOP + (strings - 1) * ROW + ROW / 2
  const H = neckBottom + NUMBERS
  const frets = Array.from({ length: toFret - fromFret + 1 }, (_, i) => fromFret + i)
  const order = instrument.tuning.map((_, i) => strings - 1 - i) // top row first
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  const inlays = INLAYS.filter((i) => i > base && i <= toFret)
  const midY = TOP + ((strings - 1) * ROW) / 2

  const [focus, setFocus] = useState<Position>({ string: activeStrings[0] ?? 0, fret: fromFret })

  // Arrow keys move between positions; only one of them is in the tab order.
  function onKeyDown(e: KeyboardEvent) {
    const move: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }
    const d = move[e.key]
    if (!d) return
    e.preventDefault()
    const next = {
      string: Math.min(strings - 1, Math.max(0, focus.string + d[0])),
      fret: Math.min(toFret, Math.max(fromFret, focus.fret + d[1])),
    }
    setFocus(next)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-pos="${positionKey(next)}"]`)?.focus()
  }

  // The first arrow press anywhere on the page brings focus to the neck, so the keys work without tabbing in.
  const board = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!onTap) return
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
  }, [onTap])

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
              {instrument.stringNames[s]}
            </span>
          ))}
        </div>
        <div ref={board} className="fretboard" role="group" aria-label="Fretboard" onKeyDown={onKeyDown} style={{ minWidth: `${Math.round(W * MIN_SCALE)}px` }}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <rect className="neck" x={0} y={0} width={W} height={neckBottom} rx={8} />
            {activeStrings.map((s) => (
              <rect key={s} className="band" x={0} y={rowY(s) - ROW / 2} width={W} height={ROW} rx={8} />
            ))}
            {inlays.map((i) =>
              (i === 12 ? [TOP + ROW / 2, neckBottom - ROW] : [midY]).map((y) => (
                <circle key={`${i}-${y}`} className="inlay" cx={centerX(i)} cy={y} r={6} />
              )),
            )}
            {frets
              .filter((f) => f > 0)
              .map((f) => (
                <line key={f} className="fret" x1={wireX(f)} x2={wireX(f)} y1={0} y2={neckBottom} />
              ))}
            {fromFret === 0 ? (
              <rect className="nut" x={startX - 3} y={0} width={6} height={neckBottom} rx={2} />
            ) : (
              <line className="fret" x1={wireX(base)} x2={wireX(base)} y1={0} y2={neckBottom} />
            )}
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
                  aria-label={`${instrument.stringNames[s]} string, ${fret === 0 ? 'open' : `fret ${fret}`}`}
                  disabled={!onTap}
                  onClick={() => {
                    setFocus(at)
                    onTap?.(at)
                  }}
                  style={{ left: pct(centerX(fret) - 24, W), top: pct(rowY(s) - ROW / 2, H), width: pct(48, W), height: pct(ROW, H) }}
                >
                  {marker && (
                    <span className={`marker ${marker.kind}`}>
                      <span>
                        <NoteName name={noteName(noteAt(instrument, at))} />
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
