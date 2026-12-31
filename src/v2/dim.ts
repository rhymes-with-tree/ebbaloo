/** Dark mode: dark pages with light words, for sore eyes and dark rooms. On this device only, and kept for next time. */
import { useEffect, useState } from 'preact/hooks'

const KEY = 'ebbaloo-dim'

const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

export const isDim = () => document.documentElement.hasAttribute('data-dim')

const show = (on: boolean) => {
  document.documentElement.toggleAttribute('data-dim', on)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', on ? '#17171a' : '#7b926a')
}

/** Before the first screen, so a dim app never opens with a bright flash. */
export const startDim = () => show(read())

const watchers = new Set<() => void>()
/** Whether Dark mode is on, kept in step wherever it's switched (Home and the bird button's panel). */
export function useDim() {
  const [on, setOn] = useState(isDim())
  useEffect(() => { const f = () => setOn(isDim()); f(); watchers.add(f); return () => { watchers.delete(f) } }, [])
  return on
}

export function setDim(on: boolean) {
  show(on)
  watchers.forEach((w) => w())
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* stays on for this visit */ }
}
