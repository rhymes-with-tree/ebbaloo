import { newId } from './model'
import { isLocked, lockWith, openWith, type Key } from './lock'

/** One copy of what was saved, exactly as it was. */
export interface Copy {
  id: string
  at: string
  /** update: made before a new version of the app changed anything. back: what was there before going back to a copy. */
  why: 'update' | 'back'
  value: unknown
}
/** by is the build that opened last, so the next one knows it's new here. list is newest first. */
export interface Copies { by?: string; list: Copy[] }

/** How many of each are kept. */
export const KEEP: Record<Copy['why'], number> = { update: 5, back: 3 }

/** Whatever is there, as copies: nothing yet, or something damaged, is an empty list. */
export function copiesOf(v: unknown): Copies {
  const c = v as Copies | undefined
  return { ...(typeof c?.by === 'string' ? { by: c.by } : {}), list: Array.isArray(c?.list) ? c.list.filter((x) => x && typeof x.id === 'string' && typeof x.at === 'string' && x.value !== undefined) : [] }
}

/** Adds one at the front, unless nothing was saved since a copy that's already here, and lets go of the oldest past KEEP. */
export function addCopy(list: Copy[], value: unknown, why: Copy['why'], stampOf: (v: unknown) => string, at = new Date().toISOString()): Copy[] {
  const stamp = stampOf(value)
  // data from before stamps can't be told apart, so it's always copied
  if (stamp !== 'unstamped' && list.some((x) => stampOf(x.value) === stamp)) return list
  const n = { update: 0, back: 0 }
  return [{ id: newId(), at, why, value }, ...list].filter((x) => ++n[x.why] <= KEEP[x.why])
}

/** The copies under another key, or open with none. One behind a password this device no longer knows stays as it is. */
export const sameLock = (list: Copy[], from: Key | null, to: Key | null): Promise<Copy[]> => Promise.all(list.map(async (x) => {
  let value = x.value
  if (isLocked(value)) {
    const got = from && await openWith(value, from)
    if (!got) return x
    value = got.value
  }
  return { ...x, value: to ? await lockWith(to, value) : value }
}))
