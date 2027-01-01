/** What the second review of eight people found in saving, backups and the lock (see also v2/second.test.ts). */
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clear, get, set } from 'idb-keyval'
import { addFavorite, addFavoriteList, defaultData, type Data } from './model'
import { isLocked } from './lock'
import { KEEP, copiesOf, letGo, type Copies, type Copy } from './copies'
import { backupIsDue, emptyRedesign, newEvent, newSinceBackup, withBackup, withRedesign, type Data2 } from './v2/data'
import { VERSION } from './version'
import pkg from '../package.json'

const KEY = 'symptom-tracker:data', COPIES = 'ebbaloo:copies'
type Store = typeof import('./store')
async function tab(): Promise<Store> { vi.resetModules(); return import('./store') }
const withEvents = (d: Data, ...days: string[]): Data2 => ({ ...d, redesign: { ...emptyRedesign(), events: days.map((x) => newEvent({ at: `${x}T12:00:00.000Z` })) } })
const count = (v: unknown) => (v as Data2).redesign?.events.length
const opened = async (s: Store, build = 'one') => { const o = await s.open(build); if (!('data' in o)) throw new Error('not open'); return o.data }
const copies = async () => copiesOf(await get<Copies>(COPIES)).list
const file = (x: unknown) => new File([typeof x === 'string' ? x : JSON.stringify(x)], 'x.json')

beforeEach(() => clear())

it('the version on the Backup page is the one being built', () => expect(VERSION).toBe(pkg.version))

describe('restoring a backup', () => {
  it('keeps what was here as a copy, to go back to', async () => {
    const a = await tab(); const d = await opened(a)
    await a.save(withEvents(d, '2026-12-30', '2026-12-31'))
    expect(await a.keepCopy('restore')).toBe(true)
    await a.save(withEvents(d, '2026-11-01'))
    const [c] = await a.listCopies()
    expect([c.why, count(c.data)]).toEqual(['restore', 2])
    expect(await a.goBackTo(c.id)).toBe(true)
    expect(count(await opened(await tab()))).toBe(2)
  })

  it('says so when the copy is refused, and changes nothing', async () => {
    const a = await tab(); const d = await opened(a)
    await a.save(withEvents(d, '2026-12-30'))
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    expect(await a.keepCopy('restore')).toBe(false)
    put.mockRestore()
    expect(count(await get(KEY))).toBe(1)
  })

  it('needs no copy where nothing was ever saved', async () => {
    const a = await tab(); await opened(a)
    expect(await a.keepCopy('restore')).toBe(true)
    expect(await copies()).toEqual([])
  })

  it('says plainly when a file is the wrong kind or damaged', async () => {
    const a = await tab(); await opened(a)
    for (const x of ['{"version":1,"trac', 'hello', { some: 'thing' }, [1], null]) await expect(a.importFile(file(x))).rejects.toThrow("isn't an Ebbaloo backup")
  })

  it('opens a backup from before this version as it was', async () => {
    const a = await tab(); await opened(a)
    const old = { ...withEvents(defaultData(), '2026-12-01'), ebbalooStamp: 'zz' }
    const d = await a.importFile(file(old)) as Data2
    expect(d.redesign).toEqual(old.redesign)
    expect('ebbalooStamp' in d).toBe(false)
  })
})

describe('copies', () => {
  const c = (at: string, more: Partial<Copy> = {}): Copy => ({ id: at, at: `${at}T12:00:00`, why: 'update', value: {}, ...more })
  it('never let go of the one with the newest entries', () => {
    const list = ['2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05'].map((d) => c(d, { n: 1, newest: '2026-01-01' }))
    const full = c('2026-11-01', { n: 90, newest: '2026-10-31' })
    const left = letGo([...list, full, c('2026-10-01', { n: 80, newest: '2026-09-30' })])
    expect(left).toEqual([...list, full])
    expect(left.length).toBe(KEEP.update + 1)
  })
  it('go by age alone while none can be counted', () => {
    expect(letGo(Array.from({ length: 8 }, (_, i) => c(`2026-12-${20 - i}`)))).toHaveLength(KEEP.update)
  })
  it('made while locked are counted once the password is typed', async () => {
    const a = await tab(); const d = await opened(a)
    await a.setPassword(withEvents(d, '2026-12-30', '2026-12-31'), 'abcd')
    const b = await tab(); await b.open('two')
    expect((await copies())[0].n).toBeUndefined()
    await b.tryPassword('abcd')
    expect((await copies())[0]).toMatchObject({ n: 2, newest: '2026-12-31T12:00:00.000Z' })
    expect(isLocked((await copies())[0].value)).toBe(true)
  }, 20000)
  it('say when the one before an update was refused', async () => {
    await set(KEY, { ...defaultData(), ebbalooStamp: 's1' })
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    const a = await tab(); await opened(a)
    put.mockRestore()
    expect(a.copyRefused()).toBe(true)
    const b = await tab(); await opened(b)
    expect(b.copyRefused()).toBe(false)
  })
})

describe('locking without closing the app', () => {
  it('saves what was waiting, then nothing more is saved or read until the password', async () => {
    const a = await tab(); const d = await opened(a)
    expect(await a.lockNow()).toBeNull() // no password
    await a.setPassword(d, 'abcd')
    a.save(withEvents(d, '2026-12-31'))
    expect(isLocked(await a.lockNow())).toBe(true)
    const disk = await get(KEY)
    expect(await a.save(d)).toBe(false)
    expect(await get(KEY)).toEqual(disk)
    expect((await a.listCopies()).every((x) => x.data === null)).toBe(true)
    const back = await a.tryPassword('abcd')
    expect(count(back)).toBe(1)
    expect(await a.save(withEvents(d, '2026-12-30', '2026-12-31'))).toBe(true)
  }, 20000)

  it('stays open rather than lose what the device would not save', async () => {
    const a = await tab(); const d = await opened(a)
    await a.setPassword(d, 'abcd')
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    await a.save(withEvents(d, '2026-12-31'))
    expect(await a.lockNow()).toBeNull()
    put.mockRestore()
    expect(a.canLock()).toBe(true)
  }, 20000)
})

describe('the backup reminder', () => {
  it('counts Things I Love, and entries filled in later for earlier days', () => {
    let d = withRedesign(addFavoriteList(defaultData(), 'Books')) as Data2
    const id = d.favorites[0].id
    for (let i = 0; i < 20; i++) d = addFavorite(d, id, `Book ${i}`) as Data2
    expect(backupIsDue(d)).toBe(true)
    d = withBackup(d)
    expect(newSinceBackup(d)).toBe(0)
    d = { ...d, redesign: { ...d.redesign!, events: Array.from({ length: 21 }, () => newEvent({ at: '2020-01-01T12:00:00.000Z' })) } }
    expect(newSinceBackup(d)).toBe(21)
    expect(backupIsDue(d)).toBe(true)
  })

  it('starts counting from now for a backup saved by an older version', () => {
    const d = { ...withEvents(defaultData(), '2026-12-01', '2026-12-20'), lastBackup: '2026-12-10T00:00:00.000Z' }
    const e = withRedesign(d)
    expect(newSinceBackup(e)).toBe(1)
    expect(newSinceBackup({ ...e, redesign: { ...e.redesign, events: [...e.redesign.events, newEvent({ at: '2026-12-02T00:00:00.000Z' })] } })).toBe(2)
  })
})

it('a file is named with the day and time here', async () => {
  const { fileStamp } = await tab()
  expect(fileStamp(new Date(2027, 0, 1, 9, 5))).toBe('2027-01-01-0905')
})
