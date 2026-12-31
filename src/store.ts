import { del, get, update } from 'idb-keyval'
import { defaultData, isData, upgrade, type Data } from './model'
import { isLocked, lockWith, makeKey, openWith, unlock, type Key, type Locked } from './lock'

const KEY = 'symptom-tracker:data'
/** Small things kept outside the saved data: people and words for the lock screen, and a timed run's place. */
const OUTSIDE = ['ebbaloo-contact', 'ebbaloo-lock-words', 'ebbaloo-run']

/** The key from the password typed this visit. Only in memory: closing the app forgets it. */
let current: Key | null = null
/** True when what's saved on the device is locked, so nothing may be saved over it without the key. */
let lockedOnDisk = false

export const hasPassword = () => lockedOnDisk

/**
 * How saving is going. ok: saved (or nothing to save yet). failed: the device refused the last save; the next change
 * tries again. stale: another tab or window saved since this one read, so this one may not save until it reloads
 * (otherwise it would undo that tab's password or overwrite its logs). unreadable: what's saved can't be read by this
 * version, so it's never saved over.
 */
export type SaveState = 'ok' | 'failed' | 'stale' | 'unreadable'
let state: SaveState = 'ok'
const watchers = new Set<(s: SaveState) => void>()
const setState = (s: SaveState) => { if (s !== state) { state = s; watchers.forEach((w) => w(s)) } }
export const saveState = () => state
/** Calls back whenever the save state changes. Gives a function that stops it. */
export function watchSaves(w: (s: SaveState) => void) { watchers.add(w); return () => { watchers.delete(w) } }

/**
 * Every save carries a new stamp: a locked save's own random iv, or a stamp field on plain data. A tab only saves when
 * the stamp on the device is still the one it last read or wrote, checked and written in one step.
 */
type Plain = Data & { ebbalooStamp?: string }
const newStamp = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
const NOTHING = 'nothing', UNSTAMPED = 'unstamped'
const stampOf = (v: unknown) =>
  v === undefined ? NOTHING : isLocked(v) ? v.iv : (v as Plain)?.ebbalooStamp ?? UNSTAMPED
/** The stamp this tab last read or wrote; null until the data has been read. */
let seen: string | null = null
const strip = (v: Plain): Data => { if (!('ebbalooStamp' in v)) return v; const { ebbalooStamp: _, ...d } = v; return d }

// Other tabs hear about each save at once, so they can say they're out of date before anyone changes anything there.
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('ebbaloo-saves')
if (channel) channel.onmessage = (e) => { if (seen !== null && e.data !== seen && state === 'ok') setState('stale') }

/** Looks at the device again (e.g. on coming back to the tab): if another tab saved since, this one is out of date. */
export async function checkDevice() {
  if (seen === null || state === 'stale' || state === 'unreadable') return
  try { if (stampOf(await get(KEY)) !== seen) setState('stale') } catch { /* can't tell; the next save checks again */ }
}

/** What's on the device: the data, a lock waiting for its password, or something this version can't read. */
export async function open(): Promise<{ data: Data } | { locked: Locked } | { unreadable: unknown }> {
  let d: unknown
  try { d = await get(KEY) } catch (e) { setState('unreadable'); return { unreadable: e } }
  if (isLocked(d)) { lockedOnDisk = true; return { locked: d } }
  if (d !== undefined && !isData(d)) { setState('unreadable'); return { unreadable: d } }
  seen = stampOf(d)
  return { data: d === undefined ? defaultData() : upgrade(strip(d as Plain)) }
}

/**
 * Opens the saved data with a password. Reads the device again first, so a lock screen left open while another tab
 * saved opens the newest data. 'wrong' for a wrong password; 'reload' when the device no longer holds locked data.
 */
export async function tryPassword(password: string): Promise<Data | 'wrong' | 'reload' | 'unreadable'> {
  const l = await get(KEY)
  if (!isLocked(l)) return 'reload'
  const got = await unlock(l, password)
  if (!got) return 'wrong'
  if (!isData(got.value)) { setState('unreadable'); return 'unreadable' }
  current = got.key
  seen = l.iv
  return upgrade(got.value)
}

/** For the old app only; the lock isn't offered there, so locked or unreadable data opens as empty and is never saved over. */
export async function load(): Promise<Data> {
  const o = await open()
  if ('locked' in o) setState('unreadable')
  return 'data' in o ? o.data : defaultData()
}

/** Writes now, only if the device still holds what this tab last saw. Gives false if it didn't save. */
async function write(d: Data): Promise<boolean> {
  if (seen === null || state === 'stale' || state === 'unreadable') return false
  if (lockedOnDisk && !current) return false
  try {
    const value: Locked | Plain = current ? await lockWith(current, d) : { ...d, ebbalooStamp: newStamp() }
    let clash = false
    const before = seen
    await update(KEY, (old) => {
      if (stampOf(old) !== before) { clash = true; return old }
      return value
    })
    if (clash) { setState('stale'); return false }
    seen = stampOf(value)
    channel?.postMessage(seen)
    setState('ok')
    return true
  } catch {
    setState('failed')
    return false
  }
}

// Saves run one at a time and only the newest waiting one is written, so an older save can't land after a newer one.
let writing: Promise<boolean> = Promise.resolve(true)
let waiting: Data | null = null
/** The newest data this tab wanted saved, for Try again after a failed save. */
let wanted: Data | null = null

/** Saves the data. Gives true once it's on the device, false if it couldn't be saved (saveState says why). */
export function save(d: Data): Promise<boolean> {
  const first = waiting === null
  waiting = d
  wanted = d
  if (first) writing = writing.then(() => {
    const next = waiting!
    waiting = null
    return write(next)
  })
  return writing
}

/** Tries the last save again, after it failed. */
export const retry = () => wanted ? save(wanted) : Promise.resolve(true)

/** Turns the lock on, or changes the password: everything is saved again under the new one. False if nothing changed. */
export async function setPassword(d: Data, password: string) {
  const key = await makeKey(password)
  await writing
  const was = { current, lockedOnDisk }
  current = key
  lockedOnDisk = true
  const ok = await save(d)
  if (!ok) ({ current, lockedOnDisk } = was)
  return ok
}

/** Checks a password against what's saved on the device. */
export async function isPassword(password: string) {
  const d = await get(KEY)
  return isLocked(d) && (await unlock(d, password)) !== null
}

/** Turns the lock off: the data is saved plainly again. False if nothing changed. */
export async function removePassword(d: Data) {
  await writing
  const was = { current, lockedOnDisk }
  current = null
  lockedOnDisk = false
  const ok = await save(d)
  if (!ok) ({ current, lockedOnDisk } = was)
  return ok
}

/** For a forgotten password or data that can't be read: removes everything saved so the app can start fresh. */
export async function eraseAll() {
  await writing
  current = null
  lockedOnDisk = false
  await del(KEY)
  for (const k of OUTSIDE) try { localStorage.removeItem(k) } catch { /* nothing kept there */ }
}

/** A copy of whatever is saved on the device, exactly as it is, for data this version can't read. */
export async function exportRaw() {
  const d = await get(KEY)
  download(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), `ebbaloo-saved-data-${new Date().toISOString().slice(0, 10)}.json`)
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export async function exportFile(d: Data) {
  const body = current ? await lockWith(current, d) : d
  download(new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }), `ebbaloo-backup-${new Date().toISOString().slice(0, 10)}.json`)
}

/** Thrown when a backup was made with a password that isn't this device's: ask for it, then call importFile again. */
export class NeedsPassword extends Error {}

export async function importFile(file: File, password?: string): Promise<Data> {
  let parsed: unknown = JSON.parse(await file.text())
  if (isLocked(parsed)) {
    const got = (current && await openWith(parsed, current)) || (password !== undefined ? await unlock(parsed, password) : null)
    if (!got) throw new NeedsPassword(password === undefined ? 'This backup has a password.' : "That password didn't open this backup.")
    parsed = got.value
  }
  if (!isData(parsed)) throw new Error('That file is not an Ebbaloo backup.')
  return upgrade(parsed)
}
