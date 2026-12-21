import { describe, expect, it } from 'vitest'
import { sensoryFrom, thisWeek } from './extras'

describe('sensory', () => {
  it('turns likes into Seek and dislikes into Avoid, under the new sense names', () => {
    const s = sensoryFrom([
      { sense: 'sight', name: 'Overhead Lights', pref: 'dislike' },
      { sense: 'balance', name: 'Rocking or Swaying', pref: 'like' },
      { sense: 'sound', name: 'Quiet' },
      { sense: 'touch', name: 'Tags', pref: 'dislike', hidden: true },
    ])
    expect(s.items.map((x) => [x.sense, x.side, x.name])).toEqual([['Light', 'avoid', 'Overhead lights'], ['Motion', 'seek', 'Rocking or swaying']])
    expect(s.levels.Sound).toBe(2)
  })
})

describe('thisWeek', () => {
  it('runs Monday to Sunday', () => {
    const w = thisWeek(new Date(2026, 11, 23)) // a Wednesday
    expect(w[0]).toBe('2026-12-21')
    expect(w[6]).toBe('2026-12-27')
  })
})
