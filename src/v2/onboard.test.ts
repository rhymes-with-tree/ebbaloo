import { describe, expect, it } from 'vitest'
import { STONES, next, notYet, onFirstVisit, onVisit, question, started } from './onboard'

const fresh = { step: 0, day: '' }

describe('first visits', () => {
  it('starts on the first-visit questions with nothing else asked', () => {
    expect(onFirstVisit(fresh)).toBe(true)
    expect(question(fresh)).toBeNull()
  })
  it('Everything now ends the steps and hides nothing', () => {
    const o = started(fresh, true, '2026-12-23')
    expect(o.done).toBe(true)
    expect(notYet(o)).toEqual([])
    expect(onFirstVisit(o)).toBe(false)
  })
  it('A little at a time shows only the first stone\u2019s parts, and asks its question', () => {
    const o = started(fresh, false, '2026-12-23')
    expect(notYet(o)).toContain('scan')
    expect(notYet(o)).not.toContain('events')
    expect(question(o)?.id).toBe('track')
    expect(question({ ...o, asked: ['track'] })).toBeNull()
  })
  it('a new day brings the next stone; the same day brings nothing', () => {
    const o = started(fresh, false, '2026-12-23')
    expect(onVisit(o, '2026-12-23')).toBe(o)
    const o2 = onVisit(o, '2026-12-24')
    expect(o2.step).toBe(1)
    expect(notYet(o2)).not.toContain('scan')
    expect(question(o2)?.id).toBe('scan')
  })
  it('ends after the last stone', () => {
    let o = started(fresh, false, '2026-12-23')
    for (let i = 0; i < STONES.length; i++) o = next(o)
    expect(o.done).toBe(true)
    expect(notYet(o)).toEqual([])
  })
})
