import { describe, expect, it } from 'vitest'
import { isLocked, lockWith, makeKey, openWith, unlock } from './lock'

describe('password lock', () => {
  it('scrambles data so it opens only with the right password', async () => {
    const k = await makeKey('cat purr', undefined, 1000)
    const l = await lockWith(k, { entries: [{ note: 'migraine after lunch' }] })
    expect(isLocked(l)).toBe(true)
    expect(JSON.stringify(l)).not.toContain('migraine')
    expect(await unlock(l, 'wrong')).toBeNull()
    expect((await unlock(l, 'cat purr'))?.value).toEqual({ entries: [{ note: 'migraine after lunch' }] })
  })
  it('reuses the key for later saves, and refuses a key from another password', async () => {
    const k = await makeKey('one', undefined, 1000)
    const other = await makeKey('two', undefined, 1000)
    const l = await lockWith(k, [1, 2])
    expect((await openWith(l, k))?.value).toEqual([1, 2])
    expect(await openWith(l, other)).toBeNull()
  })
})
