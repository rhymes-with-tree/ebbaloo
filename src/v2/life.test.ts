import { describe, expect, it } from 'vitest'
import { newEvent, type Redesign } from './data'
import { activitiesOf, affectedDays, dayLevels, harderWith, hows, lifeForPat, lifeLine, removeActivity } from './life'

const at = (d: string) => new Date(`${d}T12:00`).toISOString()
const r0 = (events = [] as Redesign['events']): Redesign => ({ items: [], pats: [{ id: 'p', name: 'Back pain', triggers: [], symptoms: [], tools: [] }], events })

describe('daily life', () => {
  const evs = [
    newEvent({ at: at('2026-12-02'), pat: 'p', life: [{ id: 'life:cook', level: 'harder', how: 'Microwave meal · sat on a stool' }] }),
    newEvent({ at: at('2026-12-02'), pat: 'p', life: [{ id: 'life:cook', level: 'couldnt', how: 'Partner cooked' }] }),
    newEvent({ at: at('2026-12-05'), life: [{ id: 'life:cook', level: 'fine' }, { id: 'life:shower', level: 'help' }] }),
    newEvent({ at: at('2026-11-30'), pat: 'p', life: [{ id: 'life:cook', level: 'harder', how: 'microwave meal' }] }),
  ]
  it('keeps the hardest level for a day', () => {
    const d = dayLevels(evs, 'life:cook')
    expect(d.get('2026-12-02')?.level).toBe('couldnt')
    expect(d.get('2026-12-05')?.level).toBe('fine')
  })
  it('counts days it got in the way, not Fine ones', () => {
    expect(affectedDays(evs, 'life:cook', '2026-12')).toBe(1)
    expect(affectedDays(evs, 'life:cook', '2026-11')).toBe(1)
  })
  it('splits and counts the ways I got it done', () => {
    expect(hows(evs, 'life:cook')).toEqual([{ text: 'Microwave meal', n: 2 }, { text: 'Sat on a stool', n: 1 }, { text: 'Partner cooked', n: 1 }])
    expect(hows(evs, 'life:cook', '2026-12').map((x) => x.text)).toEqual(['Microwave meal', 'Sat on a stool', 'Partner cooked'])
  })
  it('lists patterns it gets harder with by days', () => {
    expect(harderWith(evs, 'life:cook')).toEqual([{ pat: 'p', days: 2 }])
    expect(lifeForPat(r0(evs), 'p').map((x) => [x.a.name, x.days])).toEqual([['Cooking', 2]])
  })
  it('writes a short line for the event row', () => {
    expect(lifeLine(r0(), evs[2])).toBe('Showering (needed help)')
  })
  it('removing an activity takes it out of logs too', () => {
    const r = removeActivity(r0(evs), 'life:cook')
    expect(activitiesOf(r).some((a) => a.id === 'life:cook')).toBe(false)
    expect(r.events.every((e) => !e.life?.some((x) => x.id === 'life:cook'))).toBe(true)
  })
})
