import { describe, expect, it } from 'vitest'
import { SCALE_NAMES, STEPS, freqOf, inScale, letterOf, markOf } from './drops'

const names = (scale: string) => STEPS.filter((s) => s >= 0 && s < 7 && inScale(scale, s)).map((s) => letterOf(s) + markOf(scale, s)).join(' ')

describe('Birdsong notes', () => {
  it('17 birds from the A below the staff to the C above it', () => {
    expect(STEPS.length).toBe(17)
    expect(letterOf(STEPS[0]) + letterOf(STEPS[16])).toBe('AC')
    expect(freqOf(-2)).toBeCloseTo(220, 6)
    expect(freqOf(5)).toBeCloseTo(440, 6)
    expect(freqOf(14)).toBeCloseTo(1046.5, 1)
  })
  it('scales are on C', () => {
    expect(names('Major')).toBe('C D E F G A B')
    expect(names('Minor')).toBe('C D E♭ F G A♭ B♭')
    expect(names('Dorian')).toBe('C D E♭ F G A B♭')
    expect(names('Lydian')).toBe('C D E F♯ G A B')
    expect(names('Major pentatonic')).toBe('C D E G A')
    expect(names('Minor pentatonic')).toBe('C E♭ F G B♭')
    expect(freqOf(2, 'Minor')).toBeCloseTo(311.13, 1)
  })
  it('every scale keeps C', () => {
    for (const s of SCALE_NAMES) expect(inScale(s, 0) && markOf(s, 0) === '').toBe(true)
  })
})

describe('Birdsong extras', () => {
  it('every scale has a feeling word, and there is no harp', async () => {
    const m = await import('./drops')
    for (const s of SCALE_NAMES) expect(m.SCALE_FEEL[s]).toBeTruthy()
    expect(m.INSTRUMENTS.map((i) => i.name)).toEqual(['Drop', 'Bell', 'Marimba', 'Flute', 'Steel drum'])
  })
})

describe('Saved melodies', () => {
  it('read back from Birdsong settings, and bad data gives none', async () => {
    const { songsOf } = await import('./melodies')
    const song = { id: 'a', name: 'Morning', scale: 'Lydian', Loop: 8, notes: [{ b: 3, i: 1, o: 1.5, d: 0 }] }
    expect(songsOf({ songs: JSON.stringify([song]) })).toEqual([song])
    expect(songsOf({ songs: 'nope' })).toEqual([])
    expect(songsOf({})).toEqual([])
  })
})

describe('Mood words', () => {
  it('start with the built-in word and can be changed per scale', async () => {
    const { moodOf } = await import('./drops')
    expect(moodOf({}, 'Lydian')).toBe('dreamy')
    expect(moodOf({ moods: JSON.stringify({ Lydian: 'floaty' }) }, 'Lydian')).toBe('floaty')
    expect(moodOf({ moods: JSON.stringify({ Lydian: 'floaty' }) }, 'Minor')).toBe('sad')
  })
})
