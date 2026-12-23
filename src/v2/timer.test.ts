import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sound', () => ({ CHIME_END: [], CHIME_STEP: [], chime: () => {}, unlockAudio: () => {} }))
const { prepare, reset, startPause } = await import('./timer')

describe('routine steps that play something', () => {
  afterEach(() => { reset(); vi.useRealTimers() })
  it('start with their step and stop when it ends, pauses or resets', () => {
    vi.useFakeTimers()
    vi.stubGlobal('window', globalThis)
    const log: string[] = []
    const step = (name: string, plays = false) => ({
      name, sec: 60, color: '', ...(plays ? { onStart: () => log.push(`start ${name}`), onEnd: () => log.push(`end ${name}`) } : {}),
    })
    prepare('rt', [step('Teeth'), step('Rain', true), step('Bed')])
    startPause()
    vi.advanceTimersByTime(60_000)
    expect(log).toEqual(['start Rain'])
    startPause() // pause
    startPause() // resume
    expect(log).toEqual(['start Rain', 'end Rain', 'start Rain'])
    vi.advanceTimersByTime(60_000)
    expect(log).toEqual(['start Rain', 'end Rain', 'start Rain', 'end Rain'])
    reset()
    startPause(); vi.advanceTimersByTime(60_000); reset()
    expect(log.slice(-2)).toEqual(['start Rain', 'end Rain'])
  })
})
