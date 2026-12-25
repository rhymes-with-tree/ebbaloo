import { describe, expect, it } from 'vitest'
import { VALUE_CARDS, defaultRoutines, morningTeeth, sensoryFrom, thisWeek } from './extras'
import { honeySlots, phrase, splitWords, wordOrder } from './words'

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

describe('Word Help order', () => {
  it('starts with the wheel after the first feel group and Triggers, Tools last', () => {
    expect(wordOrder(['q', 'n', 'f'], ['Quick', 'I need', 'I feel'])).toEqual(['q', 'n', 'f', 'link:feelings', 'link:body', 'link:triggers', 'link:tools'])
  })
  it('keeps a saved order and puts new groups after the last group', () => {
    expect(wordOrder(['q', 'f', 'x'], ['Quick', 'I feel', 'New'], ['link:tools', 'q', 'link:feelings', 'f', 'link:triggers']))
      .toEqual(['link:tools', 'q', 'link:feelings', 'link:body', 'f', 'x', 'link:triggers'])
  })
})

describe('Word Help circles', () => {
  it('packs three then two, row by row', () => {
    const s = honeySlots(6)
    expect(s.map((p) => p.y)).toEqual([58, 58, 58, 156, 156, 254])
    expect(s[3].x).toBeGreaterThan(s[0].x)
  })
})

describe('Word Help phrases', () => {
  it('shows the whole phrase for I feel and I need groups', () => {
    expect(phrase('I need', 'Quiet')).toBe('I need quiet')
    expect(phrase('I need', 'A break')).toBe('I need a break')
    expect(phrase('I feel', 'Overwhelmed')).toBe('I feel overwhelmed')
    expect(phrase('I need', 'I need help')).toBe('I need help')
    expect(phrase('Quick', 'Yes')).toBe('Yes')
    expect(phrase('I need', 'TV')).toBe('I need TV')
  })
})

describe('value cards', () => {
  it('has no repeated names and keeps the first 24', () => {
    const names = VALUE_CARDS.map(([n]) => n)
    expect(new Set(names).size).toBe(names.length)
    expect(names.slice(0, 3)).toEqual(['Curiosity', 'Kindness', 'Creativity'])
  })
})

describe('adding several words at once', () => {
  it('splits at semicolons and drops empty bits', () => {
    expect(splitWords('Sam; Alex ;Jo;;')).toEqual(['Sam', 'Alex', 'Jo'])
    expect(splitWords('Home')).toEqual(['Home'])
  })
})

describe('sense names', () => {
  it('shows the new words but keeps saved ids', async () => {
    const { SENSE_LABEL, SENSE_REAL, senseLabel } = await import('./extras')
    expect(SENSE_LABEL.Motion).toBe('Balance')
    expect(SENSE_REAL.Inside).toBe('interoception')
    expect(senseLabel('Light')).toBe('Visual')
    expect(senseLabel('Somewhere else')).toBe('Somewhere else')
  })
})

describe('brush teeth morning and evening', () => {
  const names = (rs: ReturnType<typeof defaultRoutines>) => rs.map((r) => r.steps.map((s) => s.name))
  it('starts with Brush teeth in Getting ready and Wind down', () => {
    expect(names(defaultRoutines()).every((xs) => xs.includes('Brush teeth'))).toBe(true)
  })
  it('adds it once after Wash face to a saved Getting ready that has none', () => {
    const rs = defaultRoutines().map((r) => ({ ...r, steps: r.steps.filter((s) => !/teeth/i.test(s.name)) }))
    const out = morningTeeth(rs)!
    expect(names(out)[0]).toEqual(['Drink water', 'Meds', 'Wash face', 'Brush teeth', 'Clothes on', 'Shoes and keys'])
    expect(out[1]).toBe(rs[1])
    expect(morningTeeth(out)).toBe(out)
  })
  it('leaves routines alone when the morning one was renamed, or already has teeth', () => {
    const rs = defaultRoutines()
    expect(morningTeeth(rs)).toBe(rs)
    const renamed = [{ ...rs[0], name: 'Mornings', steps: [] }]
    expect(morningTeeth(renamed)).toBe(renamed)
    const flossing = [{ ...rs[0], steps: [{ id: 'a', name: 'Clean teeth', min: 2 }] }]
    expect(morningTeeth(flossing)).toBe(flossing)
  })
})
