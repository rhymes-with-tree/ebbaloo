import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { del, get, set } from 'idb-keyval'
import { defaultData, type Data } from './model'
import { isLocked, unlock } from './lock'

const KEY = 'symptom-tracker:data'
type Store = typeof import('./store')
/** Each call is like opening the app in a new tab: its own copy of the store, the same device storage. */
async function tab(): Promise<Store> { vi.resetModules(); return import('./store') }
const withNote = (d: Data, note: string): Data => ({ ...d, entries: [...d.entries, { note } as Data['entries'][number]] })
const notes = (d: unknown) => (d as Data).entries.map((e) => e.note)
const opened = async (s: Store) => { const o = await s.open(); if (!('data' in o)) throw new Error('not open'); return o.data }
const wait = () => new Promise((r) => setTimeout(r, 30))

beforeEach(async () => { await del(KEY) })

describe('saving with more than one tab open', () => {
  it("an older tab can't undo a password added in another tab", async () => {
    const a = await tab(); const da = await opened(a)
    const b = await tab(); const db = await opened(b)
    expect(await b.setPassword(db, 'abcd')).toBe(true)
    expect(await a.save(withNote(da, 'later'))).toBe(false)
    expect(a.saveState()).toBe('stale')
    expect(isLocked(await get(KEY))).toBe(true)
  }, 20000)

  it('after a password change, an older tab leaves the new password as the working one', async () => {
    const a = await tab(); await a.setPassword(await opened(a), 'one1')
    const b = await tab(); await b.open()
    const db = await b.tryPassword('one1'); if (typeof db === 'string') throw new Error(db)
    expect(await b.setPassword(db, 'two2')).toBe(true)
    expect(await a.save(withNote(db, 'from the old tab'))).toBe(false)
    const disk = await get(KEY)
    expect(await unlock(disk, 'one1')).toBeNull()
    expect(await unlock(disk, 'two2')).not.toBeNull()
  }, 30000)

  it("two tabs don't overwrite each other's logs: the second is told instead", async () => {
    const a = await tab(); const da = await opened(a)
    const b = await tab(); const db = await opened(b)
    expect(await a.save(withNote(da, 'from A'))).toBe(true)
    await wait()
    expect(b.saveState()).toBe('stale') // told right away, before anything changes there
    expect(await b.save(withNote(db, 'from B'))).toBe(false)
    expect(notes(await get(KEY))).toEqual(['from A'])
  })

  it('a lock screen left open opens the newest data, not what was there when it appeared', async () => {
    const a = await tab(); await a.setPassword(await opened(a), 'abcd')
    const b = await tab(); await b.open()
    const c = await tab(); await c.open()
    const db = await b.tryPassword('abcd'); if (typeof db === 'string') throw new Error(db)
    await b.save(withNote(db, 'logged in B'))
    const dc = await c.tryPassword('abcd'); if (typeof dc === 'string') throw new Error(dc)
    expect(notes(dc)).toEqual(['logged in B'])
  }, 30000)
})

describe('saves that fail', () => {
  it("say so, and adding a password that wasn't saved leaves the lock off", async () => {
    const a = await tab(); const d = await opened(a)
    await a.save(d)
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    expect(await a.save(withNote(d, 'x'))).toBe(false)
    expect(a.saveState()).toBe('failed')
    expect(await a.setPassword(d, 'abcd')).toBe(false)
    expect(a.hasPassword()).toBe(false)
    put.mockRestore()
    expect(await a.retry()).toBe(true)
    expect(a.saveState()).toBe('ok')
    expect(isLocked(await get(KEY))).toBe(false)
  }, 20000)
})

describe("data the app can't read", () => {
  it('is never saved over', async () => {
    const newer = { version: 2, trackers: [], entries: [{ note: 'precious' }] }
    await set(KEY, newer)
    const a = await tab()
    expect('unreadable' in (await a.open())).toBe(true)
    expect(await a.save(defaultData())).toBe(false)
    expect(await a.load()).toBeTruthy() // the old app opens empty...
    expect(await a.save(defaultData())).toBe(false) // ...and still can't save over it
    expect(await get(KEY)).toEqual(newer)
  })
  it('opens saved data from before stamps, and keeps the stamp out of the data', async () => {
    await set(KEY, withNote(defaultData(), 'old'))
    const a = await tab(); const d = await opened(a)
    expect(notes(d)).toEqual(['old'])
    expect(await a.save(withNote(d, 'new'))).toBe(true)
    const b = await tab(); const d2 = await opened(b)
    expect(notes(d2)).toEqual(['old', 'new'])
    expect('ebbalooStamp' in d2).toBe(false)
  })
})
