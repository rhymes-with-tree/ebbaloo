import { describe, expect, it } from 'vitest'
import { defaultData, type Data } from '../model'
import { addItem, addPat, countThisMonth, migrate, patsOf, removeItem, removePat, setLink, stripes, withRedesign } from './data'

describe('migrate', () => {
  it('starts a new person with starter lists and no patterns or events', () => {
    const r = migrate(defaultData())
    expect(r.pats).toEqual([])
    expect(r.events).toEqual([])
    expect(r.items.some((x) => x.kind === 'scan' && x.name === 'Hot')).toBe(true)
    expect(stripes(r, 'scan', 'ENVIRONMENT')[0].map((x) => x.name)).toEqual(['Hot', 'Cold', 'Humid', 'Dry air'])
  })

  it('keeps every old event and turns used categories into patterns', () => {
    const d: Data = {
      ...defaultData(),
      trackers: [...defaultData().trackers, { id: 'flare', name: 'Flare', icon: 'x' }],
      entries: [
        { id: 'e1', trackerId: 'migraine', at: '2026-12-01T10:00:00Z', triggers: ['Slept poorly', 'Red wine'], symptoms: [{ name: 'Headache', severity: 'severe' }], tried: [{ name: 'Dark room', effect: 'lot' }], note: 'bad one' },
        { id: 'e2', trackerId: 'unsure', at: '2026-12-02T10:00:00Z', triggers: [], symptoms: [{ name: 'Dizzy' }], tried: [] },
      ],
      patterns: [{ id: 'p1', trackerId: 'migraine', kind: 'trigger', trigger: 'Red wine', symptom: 'Headache' }],
    }
    const r = migrate(d)
    expect(r.pats.map((p) => p.name).sort()).toEqual(['Flare', 'Migraine'])
    expect(r.events).toHaveLength(2)
    const e1 = r.events.find((e) => e.id === 'e1')!
    const name = (id: string) => r.items.find((x) => x.id === id)!.name
    expect(e1.triggers.map(name)).toEqual(['Slept poorly', 'Red wine'])
    expect(e1.symptoms).toEqual([{ id: expect.any(String), sev: 'severe' }])
    expect(e1.tools[0].eff).toBe('lot')
    expect(e1.note).toBe('bad one')
    expect(r.events.find((e) => e.id === 'e2')!.pat).toBeUndefined()
    // "Slept poorly" matched the starter item instead of making a second one
    expect(r.items.filter((x) => x.name === 'Slept poorly')).toHaveLength(1)
    // only the saved pattern links things to Migraine, not every event
    const mig = r.pats.find((p) => p.name === 'Migraine')!
    expect(mig.triggers.map(name)).toEqual(['Red wine'])
    expect(mig.symptoms.map(name)).toEqual(['Headache'])
    expect(mig.tools).toEqual([])
    expect(r.items.find((x) => x.name === 'Red wine')!.group).toBe('OTHER')
  })

  it('brings tools put in a category along with their group, and leaves sensory likes on Sensory', () => {
    const d: Data = {
      ...defaultData(),
      entries: [{ id: 'e', trackerId: 'migraine', at: '2026-12-01T10:00:00Z', triggers: [], symptoms: [], tried: [] }],
      tools: [{ id: 't', name: 'Ice pack', cats: ['migraine'], groups: { migraine: 'Cold things' } }, { id: 's', name: 'Weighted blanket', sense: 'touch' }],
    }
    const r = migrate(d)
    const ice = r.items.find((x) => x.name === 'Ice pack')!
    expect(ice.group).toBe('COLD THINGS')
    expect(patsOf(r, ice).map((p) => p.name)).toEqual(['Migraine'])
    expect(r.items.some((x) => x.name === 'Weighted blanket')).toBe(false)
  })

  it('runs once and leaves the old fields in place', () => {
    const d = { ...defaultData(), entries: [{ id: 'e', trackerId: 'unsure', at: '2026-12-01T10:00:00Z', triggers: ['x'], symptoms: [], tried: [] }] }
    const once = withRedesign(d)
    expect(once.entries).toEqual(d.entries)
    expect(withRedesign(once)).toBe(once)
  })
})

describe('links', () => {
  it('link both ways and clean up on delete', () => {
    let r = migrate(defaultData())
    const [r1, p] = addPat(r, 'Migraine')
    const [r2, wine] = addItem(r1, 'trigger', 'Red wine', 'WHAT I TOOK IN')
    r = setLink(r2, p.id, wine, true)
    expect(patsOf(r, wine).map((x) => x.name)).toEqual(['Migraine'])
    expect(removeItem(r, wine.id).pats[0].triggers).toEqual([])
    r = { ...r, events: [{ id: 'e', at: new Date().toISOString(), pat: p.id, scan: [], triggers: [], symptoms: [], tools: [] }] }
    expect(countThisMonth(r, p.id)).toBe(1)
    expect(removePat(r, p.id).events[0].pat).toBeUndefined()
  })
})
