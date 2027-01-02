import { newId } from './model'
import { isLocked, lockWith, openWith, type Key } from './lock'

/** One copy of what was saved, exactly as it was. */
export interface Copy {
  id: string
  at: string
  /**
   * update: made before a new version of the app changed anything. back: what was there before going back to a copy.
   * restore: what was there before a backup file took its place.
   */
  why: 'update' | 'back' | 'restore'
  value: unknown
  /** How much is logged in it and the day of the newest thing, so the fullest one is never let go of. Left out while it's locked. */
  n?: number; newest?: string
}
/** by is the build that opened last, so the next one knows it's new here. list is newest first. */
export interface Copies { by?: string; list: Copy[] }

/** How many of each are kept. */
export const KEEP: Record<Copy['why'], number> = { update: 5, back: 3, restore: 3 }

/** Whatever is there, as copies: nothing yet, or something damaged, is an empty list. */
export function copiesOf(v: unknown): Copies {
  const c = v as Copies | undefined
  return { ...(typeof c?.by === 'string' ? { by: c.by } : {}), list: Array.isArray(c?.list) ? c.list.filter((x) => x && typeof x.id === 'string' && typeof x.at === 'string' && x.value !== undefined) : [] }
}

/** How much is logged in something saved, when that can be read. */
export type Counted = Pick<Copy, 'n' | 'newest'>

/** Adds one at the front, unless nothing was saved since a copy that's already here, and lets go of old ones. */
export function addCopy(list: Copy[], value: unknown, why: Copy['why'], stampOf: (v: unknown) => string, at = new Date().toISOString(), counted: Counted = {}): Copy[] {
  const stamp = stampOf(value)
  // data from before stamps can't be told apart, so it's always copied
  if (stamp !== 'unstamped' && list.some((x) => stampOf(x.value) === stamp)) return list
  return letGo([{ id: newId(), at, why, value, ...counted }, ...list])
}

const dayOf = (at: string) => new Date(at).toLocaleDateString('en-CA')
/** The copy with the newest entries in it, or the most of them when that's the same day. */
const fullest = (list: Copy[]) => list.reduce<Copy | undefined>((a, b) => {
  if (b.n === undefined) return a
  if (!a) return b
  const x = a.newest ?? '', y = b.newest ?? ''
  return y > x || (y === x && b.n > a.n!) ? b : a
}, undefined)

/**
 * Lets go of the oldest of each kind past KEEP. Several updates in one day take up at most two places: the first of that
 * day, and the newest. The copy with the newest entries always stays, however old it is.
 */
export function letGo(list: Copy[]): Copy[] {
  const updates = list.filter((x) => x.why === 'update')
  const first = new Map(updates.map((x) => [dayOf(x.at), x.id]))
  const best = fullest(list)?.id
  const n = { update: 0, back: 0, restore: 0 }
  return list.filter((x) => {
    const place = x.why !== 'update' || x.id === updates[0].id || first.get(dayOf(x.at)) === x.id
    return (place && ++n[x.why] <= KEEP[x.why]) || x.id === best
  })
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
