// @vitest-environment happy-dom
// The paths that must never break, clicked through like a player would.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { isKnown } from './progress'
import { load } from './storage'
import { INSTRUMENTS, noteAt, noteName } from './theory'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

let root: Root
beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
  act(() => root.render(<App />))
})
afterEach(() => act(() => root.unmount()))

const text = () => document.body.textContent
const click = (label: string) =>
  act(async () => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(label))
    if (!button) throw new Error(`No button "${label}" in: ${text()}`)
    button.click()
  })
const tap = (fret: number) => act(async () => document.querySelector<HTMLButtonElement>(`[data-pos="0:${fret}"]`)!.click())
// Where the asked note is on the E string.
const askedFret = () => [0, 1, 2, 3, 4, 5].find((fret) => noteName(noteAt(INSTRUMENTS.bass4, { string: 0, fret })) === document.querySelector('.note')!.textContent)!

it('plays a whole lesson, saves the progress and offers to continue', async () => {
  await click('Start lesson 1')
  for (let i = 0; i < 10; i++) {
    await tap(askedFret())
    expect(text()).toContain('CORRECT')
    await click('Next note')
  }
  // All six notes were asked, all ten answers are saved, and the end screen shows what was saved.
  const saved = Object.values(load().progress.bass4)
  expect(saved).toHaveLength(6)
  expect(saved.reduce((sum, note) => sum + note.seen, 0)).toBe(10)
  expect(text()).toContain(`${saved.filter(isKnown).length} of 6`)
  await click('All lessons')
  expect(text()).toContain('Continue: E string')
})

it('shows the place after two misses and goes on once it is tapped', async () => {
  await click('Start lesson 1')
  const right = askedFret()
  const wrong = right === 0 ? 1 : 0
  await tap(wrong)
  expect(text()).toContain('Try again.')
  await tap(wrong)
  expect(text()).toContain('HERE IT IS')
  await tap(right)
  expect(text()).toContain('GOT IT')
})

it('explains a blocked microphone and lets the player go on without it', async () => {
  vi.stubGlobal('AudioContext', class { state = 'running' })
  const getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'))
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  await click('Connect your bass first')
  await click('Continue')
  await click('Allow microphone')
  expect(text()).toContain('The microphone is blocked')
  await click('Back to lesson')
  await tap(askedFret())
  expect(text()).toContain('CORRECT')
})

it('goes from a lesson to Home with the browser’s Back and keeps the progress', async () => {
  await click('Start lesson 1')
  await tap(askedFret())
  await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
  expect(text()).toContain('Continue: E string')
  expect(Object.keys(load().progress.bass4)).toHaveLength(1)
})

it('offers the lesson practised last, not the first one on the path', async () => {
  const dString = [...document.querySelectorAll<HTMLButtonElement>('.row')].find((row) => row.textContent.includes('D string'))!
  await act(async () => dString.click())
  await act(async () => document.querySelector<HTMLButtonElement>('[data-pos="2:0"]')!.click())
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label^="Close lesson"]')!.click())
  expect(text()).toContain('Continue: D string')
})
