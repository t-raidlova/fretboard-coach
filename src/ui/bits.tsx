// Small shared pieces: note names, icons, buttons.
import { useSyncExternalStore, type ReactNode } from 'react'

// IBM Plex has no ♯ / ♭ glyphs, so accidentals get their own font (see .acc in styles.css).
export function NoteName({ name }: { name: string }) {
  const sign = name.match(/[♯♭]/)?.[0]
  if (!sign) return <>{name}</>
  const [before, after] = name.split(sign)
  return (
    <>
      {before}
      <span className="acc">{sign}</span>
      {after}
    </>
  )
}

// Renders every ♯ / ♭ in a sentence with the accidental font.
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

// Live input level, so the player can see the app hears the bass.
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

// With a mouse or trackpad the copy says "click", on a touch screen "tap".
export const useClicks = () => useMedia('(hover: hover) and (pointer: fine)')
