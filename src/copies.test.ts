import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clear, get, set } from 'idb-keyval'
import { defaultData, type Data } from './model'
import { isLocked, unlock, type Locked } from './lock'
import { KEEP, copiesOf, type Copies } from './copies'

const KEY = 'symptom-tracker:data', COPIES = 'ebbaloo:copies'
type Store = typeof import('./store')
/** Each call is like opening the app fresh: its own copy of the store, the same device storage. */
async function tab(): Promise<Store> { vi.resetModules(); return import('./store') }
const withNote = (d: Data, note: string): Data => ({ ...d, entries: [...d.entries, { note } as Data['entries'][number]] })
const notes = (d: unknown) => (d as Data).entries.map((e) => e.note)
const opened = async (s: Store, build: string) => { const o = await s.open(build); if (!('data' in o)) throw new Error('not open'); return o.data }
const copies = async () => copiesOf(await get<Copies>(COPIES)).list

beforeEach(() => clear())

describe('copies before updates', () => {
  it('copies what was saved, exactly, the first time a new build opens, and once only', async () => {
    const old = { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' }
    await set(KEY, old)
    const a = await tab(); const d = await opened(a, 'one')
    expect((await copies()).map((c) => c.value)).toEqual([old])
    await a.save(withNote(d, 'later'))
    await opened(await tab(), 'one')
    expect(await copies()).toHaveLength(1)
    await opened(await tab(), 'two')
    expect((await copies()).map((c) => notes(c.value))).toEqual([['mine', 'later'], ['mine']])
  })

  it('copies the oldest saved data too, from before saves were stamped', async () => {
    const old = withNote(defaultData(), 'old')
    await set(KEY, old)
    await opened(await tab(), 'one')
    expect((await copies())[0].value).toEqual(old)
  })

  it('makes no copy for someone new, or when nothing was saved since the last one', async () => {
    const a = await tab(); const d = await opened(a, 'one')
    expect(await copies()).toEqual([])
    await a.save(withNote(d, 'first'))
    for (const b of ['one', 'two', 'three', 'four']) await opened(await tab(), b)
    expect(await copies()).toHaveLength(1)
  })

  it('keeps the newest few', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    for (let i = 0; i < KEEP.update + 3; i++) {
      vi.setSystemTime(new Date(2026, 11, 1 + i, 12))
      const a = await tab(); await a.save(withNote(await opened(a, `b${i}`), `n${i}`))
    }
    vi.useRealTimers()
    const list = await copies()
    expect(list).toHaveLength(KEEP.update)
    expect(notes(list[0].value)).toHaveLength(KEEP.update + 2)
  })

  it('takes up at most two places a day: the first one and the newest', async () => {
    for (let i = 0; i < KEEP.update + 3; i++) { const a = await tab(); await a.save(withNote(await opened(a, `b${i}`), `n${i}`)) }
    expect((await copies()).map((c) => notes(c.value).length)).toEqual([KEEP.update + 2, 1])
  })

  it('goes back to a copy, and keeps what was there so that can be gone back to as well', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    const a = await tab(); const d = await opened(a, 'one')
    const before = await get(KEY)
    await a.save(withNote({ ...d, entries: [] }, 'spoiled'))
    const [copy] = await a.listCopies()
    expect(notes(copy.data)).toEqual(['mine'])
    expect(await a.goBackTo(copy.id)).toBe(true)
    expect(await get(KEY)).toEqual(before)
    // the tab that went back saves nothing over it before it reloads
    expect(await a.save(withNote(d, 'stray'))).toBe(false)
    const b = await tab()
    expect(notes(await opened(b, 'one'))).toEqual(['mine'])
    const list = await b.listCopies()
    expect(list.map((x) => [x.why, notes(x.data)])).toEqual([['back', ['spoiled']], ['update', ['mine']]])
    expect(await b.goBackTo(list[0].id)).toBe(true)
    expect(notes(await opened(await tab(), 'one'))).toEqual(['spoiled'])
  })

  it('another open tab saves nothing over a copy just gone back to', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    const a = await tab(); await a.save(withNote(await opened(a, 'one'), 'more'))
    const b = await tab(); const db = await opened(b, 'one')
    await a.goBackTo((await a.listCopies())[0].id)
    expect(await b.save(withNote(db, 'stray'))).toBe(false)
    expect(notes(await get(KEY))).toEqual(['mine'])
  })

  it('leaves everything alone for a copy that is gone, or a damaged list', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    await set(COPIES, { list: [null, { id: 4 }, 'x'] })
    const a = await tab(); await opened(a, 'one')
    expect(await copies()).toHaveLength(1)
    expect(await a.goBackTo('nope')).toBe(false)
    expect(notes(await get(KEY))).toEqual(['mine'])
    await set(COPIES, 'nonsense')
    expect(await a.listCopies()).toEqual([])
    expect(notes(await opened(await tab(), 'one'))).toEqual(['mine'])
  })

  it('still opens when the copy is refused, and tries again next time', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    expect(notes(await opened(await tab(), 'one'))).toEqual(['mine'])
    put.mockRestore()
    expect(await copies()).toHaveLength(0)
    await opened(await tab(), 'one')
    expect(await copies()).toHaveLength(1)
  })

  it("never copies over or changes data this version can't read", async () => {
    await set(KEY, { some: 'thing' })
    const a = await tab()
    expect(await a.open('one')).toHaveProperty('unreadable')
    expect(await get(KEY)).toEqual({ some: 'thing' })
    expect(await copies()).toHaveLength(0)
  })

  it("can go back from data this version can't read", async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    await opened(await tab(), 'one')
    await set(KEY, { broken: true })
    const a = await tab(); await a.open('two')
    const list = await a.listCopies()
    expect(await a.goBackTo(list[0].id)).toBe(true)
    expect(notes(await opened(await tab(), 'two'))).toEqual(['mine'])
    expect((await copies())[0]).toMatchObject({ why: 'back', value: { broken: true } })
  })

  it('erasing everything erases the copies', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    const a = await tab(); await opened(a, 'one')
    await a.eraseAll()
    expect(await get(KEY)).toBeUndefined()
    expect(await get(COPIES)).toBeUndefined()
  })
})

describe('copies with a password', () => {
  it('turning a password on locks the copies too, changing it moves them to the new one, and turning it off opens them', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    const a = await tab(); const d = await opened(a, 'one')
    expect(await a.setPassword(d, 'first-made-up')).toBe(true)
    let v = (await copies())[0].value
    expect(isLocked(v)).toBe(true)
    expect(JSON.stringify(await get(COPIES))).not.toContain('mine')
    expect(await a.setPassword(d, 'second-made-up')).toBe(true)
    v = (await copies())[0].value
    expect(await unlock(v as Locked, 'first-made-up')).toBeNull()
    expect(notes((await unlock(v as Locked, 'second-made-up'))!.value)).toEqual(['mine'])
    expect(notes((await a.listCopies())[0].data)).toEqual(['mine'])
    expect(await a.removePassword(d)).toBe(true)
    expect(notes((await copies())[0].value)).toEqual(['mine'])
  }, 30000)

  it('an update copies locked data still locked, before the password is typed, and going back needs the same password', async () => {
    const a = await tab(); await a.setPassword(withNote(await opened(a, 'one'), 'mine'), 'made-up-one')
    const before = await get(KEY)
    const b = await tab(); expect(await b.open('two')).toHaveProperty('locked')
    expect((await copies())[0].value).toEqual(before)
    const d = await b.tryPassword('made-up-one') as Data
    await b.save({ ...d, entries: [] })
    const list = await b.listCopies()
    expect(notes(list[0].data)).toEqual(['mine'])
    expect(await b.goBackTo(list[0].id)).toBe(true)
    const c = await tab(); expect(await c.open('two')).toHaveProperty('locked')
    expect(await c.tryPassword('wrong')).toBe('wrong')
    expect(notes(await c.tryPassword('made-up-one'))).toEqual(['mine'])
  }, 30000)

  it('locks a copy left open by an older version that added a password, and never offers it to swap in unlocked', async () => {
    const plain = { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' }
    await set(KEY, plain)
    const a = await tab(); const d = await opened(a, 'one')
    const open = await get(COPIES)
    await a.setPassword(d, 'made-up-one')
    await set(COPIES, open) // as the older version would leave it
    const b = await tab(); await b.open('one')
    expect(await b.listCopies()).toEqual([])
    expect(await b.goBackTo((await copies())[0].id)).toBe(false)
    await b.tryPassword('made-up-one')
    expect(isLocked((await copies())[0].value)).toBe(true)
    expect(notes((await b.listCopies())[0].data)).toEqual(['mine'])
  }, 30000)

  it('a password change refused by another tab leaves the copies as they were', async () => {
    await set(KEY, { ...withNote(defaultData(), 'mine'), ebbalooStamp: 's1' })
    const a = await tab(); const da = await opened(a, 'one')
    const b = await tab(); await b.save(withNote(await opened(b, 'one'), 'more'))
    const was = await get(COPIES), saved = await get(KEY)
    expect(await a.setPassword(da, 'made-up-one')).toBe(false)
    expect(await get(COPIES)).toEqual(was)
    expect(await get(KEY)).toEqual(saved)
  }, 30000)
})
