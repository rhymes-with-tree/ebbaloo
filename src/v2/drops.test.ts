import { describe, expect, it } from 'vitest'
import { STEPS, freqOf, inFive, letterOf } from './drops'

describe('Raindrops staff', () => {
  it('runs from middle C to high C on the white keys', () => {
    expect(STEPS).toBe(15)
    expect(letterOf(0) + letterOf(5) + letterOf(14)).toBe('CAC')
    expect(freqOf(5)).toBeCloseTo(440, 6)
    expect(freqOf(0)).toBeCloseTo(261.63, 1)
    expect(freqOf(14)).toBeCloseTo(1046.5, 1)
  })
  it('five-note scale leaves out F and B', () => {
    expect([...Array(STEPS).keys()].filter((s) => !inFive(s)).map(letterOf).join('')).toBe('FBFB')
  })
})
