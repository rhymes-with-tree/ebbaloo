import { createStore, delMany, get, update } from 'idb-keyval'
import { defaultData, isData, upgrade, type Data } from './model'
import { addCopy, copiesOf, letGo, sameLock, type Copies, type Copy, type Counted } from './copies'
import { isLocked, lockWith, makeKey, openWith, unlock, type Key, type Locked } from './lock'
import { whatsLogged } from './v2/data'

const KEY = 'symptom-tracker:data'
/** Copies of what was saved, from before each update (see copies.ts). */
const COPIES = 'ebbaloo:copies'
/** This build of the app: the script's own file name, which changes whenever the code does. */
const BUILD = new URL(import.meta.url).pathname.split('/').pop()!
/** Small things kept outside the saved data: people and words for the lock screen, a timed run's place, and an unsaved Birdsong tune. */
const OUTSIDE = ['ebbaloo-contact', 'ebbaloo-lock-words', 'ebbaloo-run', 'ebbaloo-run-ended', 'ebbaloo-tune-now', 'ebbaloo-tune-last']

/** The key from the password typed this visit. Only in memory: closing the app forgets it. */
let current: Key | null = null
/** True when what's saved on the device is locked, so nothing may be saved over it without the key. */
let lockedOnDisk = false

export const hasPassword = () => lockedOnDisk
/** Open just now, with a password to lock it again with. */
export const canLock = () => lockedOnDisk && !!current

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

/** How much is logged in something saved as it is, or nothing when it's locked or can't be read. */
function counted(v: unknown): Counted {
  try { return isData(v) ? whatsLogged(v) : {} } catch { return {} }
}

/** What this tab last read or wanted saved, in the open. */
let held: Data | null = null
/** How much is in what's on the device now, locked or not. */
const countHere = (saved: unknown) => counted(isLocked(saved) ? held : saved)

/** True when this device wouldn't keep the copy made before an update, so the person can save a backup file instead. */
let refused = false
export const copyRefused = () => refused

/**
 * The first time a new build opens on this device, it copies what's saved exactly as it is, locked or not, before
 * anything can change it. If the device refuses the copy, the app still opens, and the next opening tries again.
 */
async function copyBeforeUpdate(d: unknown, build: string) {
  try {
    if (copiesOf(await get(COPIES)).by === build) return
    await update<Copies>(COPIES, (old) => {
      const c = copiesOf(old)
      // another tab may have made it just now
      return c.by === build ? c : { by: build, list: d === undefined ? c.list : addCopy(c.list, d, 'update', stampOf, undefined, counted(d)) }
    })
  } catch { refused = d !== undefined /* tried again next time */ }
}

/** What's on the device: the data, a lock waiting for its password, or something this version can't read. */
export async function open(build = BUILD): Promise<{ data: Data } | { locked: Locked } | { unreadable: unknown }> {
  let d: unknown
  try { d = await get(KEY) } catch (e) { setState('unreadable'); return { unreadable: e } }
  if (d !== undefined && !isLocked(d) && !isData(d)) { setState('unreadable'); return { unreadable: d } }
  await copyBeforeUpdate(d, build)
  if (isLocked(d)) { lockedOnDisk = true; return { locked: d } }
  seen = stampOf(d)
  held = d === undefined ? defaultData() : upgrade(strip(d as Plain))
  return { data: held }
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
  // A password added in an older version of the app doesn't know about the copies: lock any that are still open.
  // Copies made while locked get counted now that they can be read.
  try {
    const c = copiesOf(await get(COPIES))
    if (c.list.some((x) => !isLocked(x.value) || x.n === undefined)) {
      const counts = await Promise.all(c.list.map(async (x) => x.n !== undefined ? {} : counted(isLocked(x.value) ? (await openWith(x.value, got.key))?.value : x.value)))
      const list = (await sameLock(c.list, got.key, got.key)).map((x, i) => ({ ...x, ...counts[i] }))
      await update<Copies>(COPIES, (old) => {
        const now = copiesOf(old)
        // another tab may have added one since: that one stays as it is
        return { ...now, list: letGo(now.list.map((x) => list.find((y) => y.id === x.id) ?? x)) }
      })
    }
  } catch { /* tried again next time */ }
  return held = upgrade(got.value)
}

/**
 * Forgets the password typed this visit, so the lock screen can take the app's place without closing it (a sound or a timer
 * goes on). Null when there's nothing to lock, or something isn't saved yet: then the app stays open rather than lose it.
 */
export async function lockNow(): Promise<Locked | null> {
  if (!lockedOnDisk || !current) return null
  await writing
  if (state === 'failed') await retry()
  if (state !== 'ok') return null
  let l: unknown
  try { l = await get(KEY) } catch { return null }
  if (!isLocked(l)) return null
  current = seen = wanted = held = null
  return l
}

/** For the old app only; the lock isn't offered there, so locked or unreadable data opens as empty and is never saved over. */
export async function load(): Promise<Data> {
  const o = await open()
  if ('locked' in o) setState('unreadable')
  return 'data' in o ? o.data : defaultData()
}

/** For saving two things in one step, so both are saved or neither is. The same place idb-keyval keeps things on its own. */
const inOneStep = createStore('keyval-store', 'keyval')
/** Changes what's saved and the copies together. change gives what to save, or null to leave both alone. */
const changeBoth = (change: (saved: unknown, copies: Copies) => { saved: unknown; copies: Copies } | null) =>
  inOneStep('readwrite', (s) => new Promise<void>((done, failed) => {
    const saved = s.get(KEY), copies = s.get(COPIES)
    copies.onsuccess = () => {
      try {
        const next = change(saved.result, copiesOf(copies.result))
        if (next) { s.put(next.saved, KEY); s.put(next.copies, COPIES) }
      } catch (e) { failed(e); s.transaction.abort() }
    }
    s.transaction.oncomplete = () => done()
    s.transaction.onabort = s.transaction.onerror = () => failed(s.transaction.error)
  }))

/**
 * Writes now, only if the device still holds what this tab last saw. Gives false if it didn't save. copies: the copies
 * too, when the password changes, so none is left open or behind an old password.
 */
async function write(d: Data, copies?: Copy[]): Promise<boolean> {
  if (seen === null || state === 'stale' || state === 'unreadable') return false
  if (lockedOnDisk && !current) return false
  try {
    const value: Locked | Plain = current ? await lockWith(current, d) : { ...d, ebbalooStamp: newStamp() }
    let clash = false
    const before = seen
    if (copies) await changeBoth((old, c) => {
      if (stampOf(old) !== before) { clash = true; return null }
      return { saved: value, copies: { ...c, list: copies } }
    })
    else await update(KEY, (old) => {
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
  wanted = held = d
  if (first) writing = writing.then(() => {
    const next = waiting!
    waiting = null
    return write(next)
  })
  return writing
}

/** Tries the last save again, after it failed. */
export const retry = () => wanted ? save(wanted) : Promise.resolve(true)

/** Saves everything again, the copies too, under another key (or none). False if nothing changed. */
async function changeLock(d: Data, key: Key | null) {
  await writing
  const was = { current, lockedOnDisk }
  let list: Copy[]
  try { list = await sameLock(copiesOf(await get(COPIES)).list, current, key) } catch { setState('failed'); return false }
  current = key
  lockedOnDisk = !!key
  wanted = held = d
  writing = writing.then(() => write(d, list))
  const ok = await writing
  if (!ok) ({ current, lockedOnDisk } = was)
  return ok
}

/** Turns the lock on, or changes the password: everything is saved again under the new one. False if nothing changed. */
export const setPassword = async (d: Data, password: string) => changeLock(d, await makeKey(password))

/** Checks a password against what's saved on the device. */
export async function isPassword(password: string) {
  const d = await get(KEY)
  return isLocked(d) && (await unlock(d, password)) !== null
}

/** Turns the lock off: the data is saved plainly again. False if nothing changed. */
export const removePassword = (d: Data) => changeLock(d, null)

/** Which password something is behind, or open. */
const lockOf = (v: unknown) => (isLocked(v) ? v.salt : 'open')

/** The copies that can be gone back to, newest first: ones behind the same password as what's saved. data is what's in one, or null when it can't be read just now (locked, say). */
export async function listCopies(): Promise<{ id: string; at: string; why: Copy['why']; data: Data | null }[]> {
  const saved = await get(KEY)
  const { list } = copiesOf(await get(COPIES))
  return Promise.all(list.filter((x) => saved === undefined || lockOf(x.value) === lockOf(saved)).map(async ({ id, at, why, value }) => {
    const v = isLocked(value) ? current && (await openWith(value, current))?.value : value
    return { id, at, why, data: isData(v) ? v : null }
  }))
}

/**
 * Puts a copy back as what's saved, exactly as it was, and keeps what was there as a copy too, in one step. The page has
 * to reload after: this tab saves nothing more. False if nothing changed.
 */
export async function goBackTo(id: string): Promise<boolean> {
  await writing
  try {
    let went = false, stamp = ''
    await changeBoth((saved, c) => {
      const copy = c.list.find((x) => x.id === id)
      // the password stays the one the person knows: never swaps in something open to anyone, or behind an older password
      if (!copy || (saved !== undefined && lockOf(copy.value) !== lockOf(saved))) return null
      went = true
      stamp = stampOf(copy.value)
      return { saved: copy.value, copies: { ...c, list: saved === undefined ? c.list : addCopy(c.list, saved, 'back', stampOf, undefined, countHere(saved)) } }
    })
    if (went) { seen = null; channel?.postMessage(stamp) }
    return went
  } catch { return false }
}

/** Keeps what's on the device now as a copy, before something takes its place. False if the device won't keep it. */
export async function keepCopy(why: Copy['why']): Promise<boolean> {
  await writing
  if (state === 'stale' || state === 'unreadable') return false
  try {
    let ok = false
    await changeBoth((saved, c) => {
      // someone new has nothing to keep
      if (saved === undefined) { ok = true; return null }
      if (stampOf(saved) !== seen) return null
      ok = true
      return { saved, copies: { ...c, list: addCopy(c.list, saved, why, stampOf, undefined, countHere(saved)) } }
    })
    return ok
  } catch { return false }
}

/** For a forgotten password or data that can't be read: removes everything saved, the copies too, so the app can start fresh. */
export async function eraseAll() {
  await writing
  current = null
  lockedOnDisk = false
  await delMany([KEY, COPIES])
  for (const k of OUTSIDE) try { localStorage.removeItem(k) } catch { /* nothing kept there */ }
}

/** The day and time here, for a file's name: two files saved the same day never share one. */
export const fileStamp = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** A copy of whatever is saved on the device, exactly as it is, for data this version can't read or a forgotten password. Gives the file's name. */
export async function exportRaw() {
  const d = await get(KEY)
  return download(d, `ebbaloo-saved-data-${fileStamp()}.json`)
}

function download(body: unknown, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }))
  a.download = name
  a.click()
  // some browsers only start reading it a moment later
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return name
}

/** Makes the backup file and gives its name. Throws if it couldn't be made, so it's never counted as a backup. */
export const exportFile = async (d: Data) => download(current ? await lockWith(current, d) : d, `ebbaloo-backup-${fileStamp()}.json`)

/** Thrown when a backup was made with a password that isn't this device's: ask for it, then call importFile again. */
export class NeedsPassword extends Error {}

/** For a file that isn't a backup, or can't be used. */
export const NOT_ONE = "That file isn't an Ebbaloo backup, or it's damaged. Nothing here changed."

export async function importFile(file: File, password?: string): Promise<Data> {
  let parsed: unknown
  try { parsed = JSON.parse(await file.text()) } catch { throw new Error(NOT_ONE) }
  if (isLocked(parsed)) {
    const got = (current && await openWith(parsed, current)) || (password !== undefined ? await unlock(parsed, password) : null)
    if (!got) throw new NeedsPassword(password === undefined ? 'This backup has a password.' : "That password didn't open this backup.")
    parsed = got.value
  }
  if (!isData(parsed)) throw new Error(NOT_ONE)
  try { return upgrade(strip(parsed as Plain)) } catch { throw new Error(NOT_ONE) }
}
