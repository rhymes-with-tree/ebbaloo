import { describe, expect, it } from 'vitest'
import { addItem, backupIsDue, dropDraft, emptyRedesign, keepDraft, newEvent, removeItem, saveEvent, whatsLogged, type Data2 } from './data'
import { defaultData } from '../model'

describe('unfinished logs', () => {
  it('are kept until saved, and saving one takes it off the list', () => {
    const e = newEvent({ note: 'half' })
    const r = keepDraft(keepDraft(emptyRedesign(), e), { ...e, note: 'half more' })
    expect(r.drafts).toEqual([{ ...e, note: 'half more' }])
    expect(r.events).toEqual([])
    const saved = saveEvent(r, { ...e, note: 'whole' })
    expect(saved.drafts).toBeUndefined()
    expect(saved.events.map((x) => x.note)).toEqual(['whole'])
    expect(dropDraft(r, 'other')).toBe(r)
  })
})

describe('deleted items', () => {
  it('keep their name only when a past log uses them', () => {
    const [r1, a] = addItem(emptyRedesign(), 'symptom', 'Zing', 'HEAD')
    expect(removeItem(r1, a.id).gone).toBeUndefined()
    const r2 = removeItem(saveEvent(r1, newEvent({ symptoms: [{ id: a.id }] })), a.id)
    expect(r2.gone).toEqual({ [a.id]: 'Zing' })
  })
})

describe('backup reminder', () => {
  it('counts what was logged since the last backup, on every page that logs', () => {
    const r = { ...emptyRedesign(), events: Array.from({ length: 18 }, () => newEvent({ at: '2026-12-01T10:00:00.000Z' })), bleed: [{ day: '2026-12-02' }, { day: '2026-12-03' }] }
    const d: Data2 = { ...defaultData(), redesign: r }
    expect(whatsLogged(d)).toEqual({ n: 20, newest: '2026-12-03' })
    expect(backupIsDue(d)).toBe(true)
    expect(backupIsDue({ ...d, backupEvents: 5 })).toBe(false)
  })
})
