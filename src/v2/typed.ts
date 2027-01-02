/**
 * Text that's been typed but not saved yet. It's kept with the saved data (so it's behind the password too) each time the
 * app goes out of sight or locks, and put back in its box the next time the box opens.
 */
import { useRef, useState } from 'preact/hooks'
import type { Redesign } from './data'

/** What's in the boxes now, by key; null for one that was saved or cleared, so its kept text goes too. */
const now = new Map<string, string | null>()

/** The data with what's typed put in. Gives r as it is when nothing changed. */
export function withTyped(r: Redesign): Redesign {
  if (!now.size) return r
  const typed = { ...r.typed }
  for (const [k, v] of now) if (v === null) delete typed[k]; else typed[k] = v
  const same = Object.keys(typed).length === Object.keys(r.typed ?? {}).length && Object.entries(typed).every(([k, v]) => r.typed?.[k] === v)
  if (same) return r
  const { typed: _, ...rest } = r
  return Object.keys(typed).length ? { ...rest, typed } : rest
}

/** What was typed in a box and not saved, if anything. */
export const typedIn = (r: Redesign, key: string): string | undefined => (now.has(key) ? now.get(key) ?? undefined : r.typed?.[key])
export const keepTyped = (key: string, text: string | null) => { now.set(key, text) }
/** When the app locks: nothing typed stays in memory. */
export const forgetTyped = () => now.clear()

/**
 * A box's text that outlives a lock. start is what's saved. Call done() just before saving (or when the person lets the
 * change go), so the kept text goes with that save.
 */
export function useTyped(r: Redesign, key: string, start = ''): [text: string, set: (t: string) => void, done: () => void, /** There was unsaved text here. */ was: boolean] {
  const first = useRef<string | undefined>(undefined)
  const [text, setText] = useState(() => { first.current = typedIn(r, key); return first.current ?? start })
  return [text, (t) => { setText(t); keepTyped(key, t === start ? null : t) }, () => keepTyped(key, null), first.current !== undefined]
}
