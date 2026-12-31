import { del, get, set } from 'idb-keyval'
import { defaultData, isData, upgrade, type Data } from './model'
import { isLocked, lockWith, makeKey, openWith, unlock, type Key, type Locked } from './lock'

const KEY = 'symptom-tracker:data'

/** The key from the password typed this visit. Only in memory: closing the app forgets it. */
let current: Key | null = null
/** True when what's saved on the device is locked, so nothing may be saved over it without the key. */
let lockedOnDisk = false

export const hasPassword = () => lockedOnDisk

/** What's on the device: the data, or a lock waiting for its password. */
export async function open(): Promise<{ data: Data } | { locked: Locked }> {
  const d = await get(KEY)
  if (isLocked(d)) { lockedOnDisk = true; return { locked: d } }
  return { data: isData(d) ? upgrade(d) : defaultData() }
}

/** Opens the saved data with a password. Null when the password is wrong. */
export async function tryPassword(l: Locked, password: string): Promise<Data | null> {
  const got = await unlock(l, password)
  if (!got || !isData(got.value)) return null
  current = got.key
  return upgrade(got.value)
}

/** For the old app only; the lock isn't offered there, so locked data opens as empty and is never saved over. */
export async function load(): Promise<Data> {
  const o = await open()
  return 'data' in o ? o.data : defaultData()
}

// Saves run one at a time and only the newest waiting one is written, so an older save can't land after a newer one.
let writing: Promise<void> = Promise.resolve()
let waiting: Data | null = null

export function save(d: Data) {
  const first = waiting === null
  waiting = d
  if (first) writing = writing.then(async () => {
    const next = waiting!
    waiting = null
    if (current) await set(KEY, await lockWith(current, next))
    else if (!lockedOnDisk) await set(KEY, next)
  }).catch(() => {})
  return writing
}

/** Turns the lock on, or changes the password: everything is saved again under the new one. */
export async function setPassword(d: Data, password: string) {
  current = await makeKey(password)
  lockedOnDisk = true
  await save(d)
}

/** Checks a password against what's saved on the device. */
export async function isPassword(password: string) {
  const d = await get(KEY)
  return isLocked(d) && (await unlock(d, password)) !== null
}

/** Turns the lock off: the data is saved plainly again. */
export async function removePassword(d: Data) {
  current = null
  lockedOnDisk = false
  await save(d)
}

/** For a forgotten password: removes everything saved so the app can start fresh. */
export async function eraseAll() {
  await writing
  current = null
  lockedOnDisk = false
  await del(KEY)
}

export async function exportFile(d: Data) {
  const body = current ? await lockWith(current, d) : d
  const blob = new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `ebbaloo-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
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
