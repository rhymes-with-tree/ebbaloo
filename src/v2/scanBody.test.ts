import { describe, expect, it } from 'vitest'
import { isBodyGroup, scanPlaces } from './scanBody'
import { RING_MAX } from './circles'

describe('Scan on the body', () => {
  it('puts starter items where they are felt, and anything else all over', () => {
    expect(scanPlaces('Breathing')).toEqual(['chest'])
    expect(scanPlaces('Pain')).toContain('legs')
    expect(scanPlaces('Pain')).toContain('all')
    expect(scanPlaces('Something new')).toEqual(['all'])
  })
  it('keeps the chest few enough to go round its circle', () => {
    const names = ['Breathing', 'Heartbeat', 'Muscle tension', 'Pain', 'Pressure', 'Numb', 'Itchy', 'Buzzy', 'Tingling', 'Hungry']
    expect(names.filter((n) => scanPlaces(n).includes('chest')).length).toBeLessThanOrEqual(RING_MAX)
  })
  it('knows the In my body group', () => {
    expect(isBodyGroup('IN MY BODY')).toBe(true)
    expect(isBodyGroup('ENVIRONMENT')).toBe(false)
  })
})
