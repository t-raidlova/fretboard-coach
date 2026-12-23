// Small shared pieces: text with accidentals, icons, buttons, progress, media queries, focus.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'

// Any text with ♯ or ♭ in it. IBM Plex has no such glyphs, so they get their own font (see .acc in styles.css).
export function Text({ children }: { children: string }) {
  return (
    <>
      {children.split(/([♯♭])/).map((part, i) => (part === '♯' || part === '♭' ? <span key={i} className="acc">{part}</span> : part))}
    </>
  )
}

const icon = (d: ReactNode) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {d}
  </svg>
)

export const CloseIcon = () => icon(<path d="M6 6l12 12M18 6L6 18" />)
export const CheckIcon = () => icon(<path d="M5 12.5l4.5 4.5L19 7.5" />)
export const ChevronIcon = ({ down = false }: { down?: boolean }) => icon(<path d={down ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'} />)
export const MicIcon = () =>
  icon(
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" />
    </>,
  )

export const SoundIcon = ({ on }: { on: boolean }) =>
  icon(
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
      <path d={on ? 'M15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11' : 'M16 9.5l5 5M21 9.5l-5 5'} />
    </>,
  )

type ButtonProps = { kind?: 'primary' | 'secondary' | 'tertiary'; onClick: () => void; children: ReactNode }

export const Button = ({ kind = 'primary', onClick, children }: ButtonProps) => (
  <button type="button" className={`btn btn-${kind}`} onClick={onClick}>
    {children}
  </button>
)

// Segmented progress: `done` of `total` steps filled, the current one optionally marked.
export function Progress({ done, total, current, label }: { done: number; total: number; current?: number; label: string }) {
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < done ? 'seg done' : i === current ? 'seg current' : 'seg'} />
      ))}
    </div>
  )
}

// Live input level, so the player can see the app hears the instrument.
export function LevelMeter({ level }: { level: number }) {
  const value = Math.min(1, level * 10)
  const word = value > 0.15 ? 'GOOD' : value > 0.03 ? 'LOW' : 'NONE'
  return (
    <div className="level">
      <span className="mono">SIGNAL</span>
      <span className="level-track">
        <span className="level-fill" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      <span className="mono strong">{word}</span>
    </div>
  )
}

// True while a media query matches, e.g. the desktop layout.
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

// A new screen starts at the top with focus on its heading, so the keyboard and a screen reader start there too.
export function useScreenFocus(screen: string) {
  const last = useRef(screen)
  useEffect(() => {
    if (last.current === screen) return
    last.current = screen
    window.scrollTo(0, 0)
    const heading = document.querySelector('h1')
    if (!heading) return
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }, [screen])
}

// While `active`, the browser's Back (or the swipe on a phone) calls `onBack` instead of leaving the app.
export function useBack(active: boolean, onBack: () => void) {
  const latest = useRef(onBack)
  latest.current = onBack
  useEffect(() => {
    if (!active) return
    let used = false
    const onPop = () => {
      used = true
      latest.current()
    }
    history.pushState(null, '')
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (!used) history.back() // left with a button: take the extra entry away again
    }
  }, [active])
}

// With a mouse or trackpad the copy says "click", on a touch screen "tap".
export const useClicks = () => useMedia('(hover: hover) and (pointer: fine)')
