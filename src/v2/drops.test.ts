import { describe, expect, it } from 'vitest'
import { COUNT, SCALE_NAMES, freqOf, letterOf, stepsOf } from './drops'

const names = (scale: string) => stepsOf(scale).map(letterOf).join('')

describe('Raindrops scales', () => {
  it('pitches are the white keys around middle C', () => {
    expect(freqOf(5)).toBeCloseTo(440, 6)
    expect(freqOf(0)).toBeCloseTo(261.63, 1)
    expect(freqOf(-2)).toBeCloseTo(220, 6)
    expect(letterOf(-2)).toBe('A')
  })
  it('each mode runs home note to home note on its own white keys', () => {
    expect(names('Major')).toBe('CDEFGABC')
    expect(names('Minor')).toBe('ABCDEFGA')
    expect(names('Dorian')).toBe('DEFGABCD')
    expect(names('Lydian')).toBe('FGABCDEF')
    expect(names('Major pentatonic')).toBe('CDEGACDE')
    expect(names('Minor pentatonic')).toBe('ACDEGACD')
  })
  it('every scale has the same number of shapes, rising', () => {
    for (const s of SCALE_NAMES) {
      const st = stepsOf(s)
      expect(st.length).toBe(COUNT)
      expect(st.every((v, i) => i === 0 || v > st[i - 1])).toBe(true)
    }
  })
})
