import { describe, expect, it } from 'vitest'
import { defaultData, type Data } from '../model'
import { IN_APP, addItem, addPat, blocks, countThisMonth, didntHelp, editItem, emptyRedesign, fixActivities, groupsOf, linkTool, migrate, patsOf, removeItem, removePat, renameSubgroup, moveSubgroup, shiftSubgroup, shiftItem, setLink, splitList, stripes, subgroupsOf, withRedesign, type Redesign } from './data'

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

describe("tools that didn't help", () => {
  const old = (): Data => ({
    ...defaultData(),
    patterns: [
      { id: 'p1', trackerId: 'migraine', kind: 'support', symptom: 'Headache', tried: 'Dark room', effect: 'lot' },
      { id: 'p2', trackerId: 'migraine', kind: 'support', symptom: 'Headache', tried: 'Scrolling', effect: 'worse' },
    ],
  })
  it('keeps them off the pattern\'s tools when moving old data in', () => {
    const r = migrate(old())
    const p = r.pats.find((x) => x.name === 'Migraine')!
    const name = (id: string) => r.items.find((x) => x.id === id)!.name
    expect(p.tools.map(name)).toEqual(['Dark room'])
    expect((p.nohelp ?? []).map(name)).toEqual(['Scrolling'])
    expect(didntHelp(r, r.items.find((x) => x.name === 'Scrolling')!.id)).toBe(true)
  })
  it('moves them off already moved-in data once', () => {
    const r = migrate(old())
    const p = r.pats[0]
    const scrolling = r.items.find((x) => x.name === 'Scrolling')!.id
    const before: Redesign = { ...r, pats: [{ ...p, tools: [...p.tools, scrolling], nohelp: [] }], fixes: undefined }
    const after = withRedesign({ ...old(), redesign: before }).redesign
    expect(after.pats[0].tools).not.toContain(scrolling)
    expect(after.pats[0].nohelp).toContain(scrolling)
    expect(after.fixes).toContain('nohelp')
  })
  it('counts a tool as helping once any log says it helped', () => {
    let [r, x] = addItem(migrate(defaultData()), 'tool', 'Walk', 'BODY')
    r = { ...r, events: [{ id: 'a', at: '2026-12-01T00:00:00Z', scan: [], triggers: [], symptoms: [], tools: [{ id: x.id, eff: 'none' }] }] }
    expect(didntHelp(r, x.id)).toBe(true)
    r = { ...r, events: [...r.events, { id: 'b', at: '2026-12-02T00:00:00Z', scan: [], triggers: [], symptoms: [], tools: [{ id: x.id, eff: 'some' }] }] }
    expect(didntHelp(r, x.id)).toBe(false)
  })
})

describe('tools from elsewhere in the app', () => {
  it('makes one tool per page and finds it again', () => {
    const r0 = emptyRedesign()
    const [r1, a] = linkTool(r0, 'Breathe', { name: 'stimFull', id: 'breathe' })
    const [r2, b] = linkTool(r1, 'Breathe again', { name: 'stimFull', id: 'breathe' })
    expect(b.id).toBe(a.id)
    expect(r2.items.length).toBe(r0.items.length + 1)
    expect(a).toMatchObject({ kind: 'tool', group: IN_APP, link: { name: 'stimFull', id: 'breathe' } })
    expect(linkTool(r2, 'Spin', { name: 'stimFull', id: 'spin' })[1].id).not.toBe(a.id)
  })
})

describe('example patterns', () => {
  it('a new app starts with the four examples, every item linked once', async () => {
    const { EXAMPLE_PATS, withExamples } = await import('./data')
    const r = withExamples(emptyRedesign())
    expect(r.pats.map((p) => p.name)).toEqual(EXAMPLE_PATS.map((p) => p.name))
    const mig = r.pats.find((p) => p.name === 'Migraines')!
    const name = (id: string) => r.items.find((x) => x.id === id)?.name
    expect(mig.triggers.map(name)).toContain('Slept poorly')
    expect(new Set(r.items.map((x) => `${x.kind}:${x.name.toLowerCase()}`)).size).toBe(r.items.length)
    const shut = r.pats.find((p) => p.name === 'Autistic shutdown')!
    expect(shut.tools.map((id) => r.items.find((x) => x.id === id)?.link?.name)).toContain('words')
  })
  it('leaves an app that already has patterns or events alone', async () => {
    const { withExamples } = await import('./data')
    const [r] = addPat(emptyRedesign(), 'Mine')
    expect(withExamples(r)).toBe(r)
  })
  it('fresh data starts on the first-visit questions instead of getting every example', () => {
    const d = withRedesign(defaultData())
    expect(d.redesign.pats).toEqual([])
    expect(d.redesign.onboard).toEqual({ step: 0, day: '' })
    expect(withRedesign(d)).toBe(d)
  })
  it('adds an example with only the parts the person confirmed', async () => {
    const { EXAMPLE_PATS, addExample } = await import('./data')
    const ex = EXAMPLE_PATS.find((e) => e.name === 'Migraines')!
    const r = addExample(emptyRedesign(), { ...ex, triggers: ['Slept poorly'], symptoms: [], tools: ['Dark room'] })
    const p = r.pats[0], name = (id: string) => r.items.find((x) => x.id === id)?.name
    expect([p.triggers.map(name), p.symptoms, p.tools.map(name)]).toEqual([['Slept poorly'], [], ['Dark room']])
  })
  it('adds only the examples picked, once each', async () => {
    const { withExamples } = await import('./data')
    const r = withExamples(emptyRedesign(), ['Asthma', 'Migraines'])
    expect(r.pats.map((p) => p.name)).toEqual(['Migraines', 'Asthma'])
    expect(withExamples(r, ['Asthma'])).toBe(r)
  })
})

describe('activities and subgroups', () => {
  it('a new app has an Activities group on Triggers, with Exercise moved there', () => {
    const r = emptyRedesign()
    expect(groupsOf(r, 'trigger')).toContain('ACTIVITIES')
    expect(r.items.find((x) => x.name === 'Exercise')?.group).toBe('ACTIVITIES')
    expect(r.items.find((x) => x.name === 'Screen time')?.kind).toBe('trigger')
  })

  it('an older app gets Activities once, keeping what the person moved and not doubling names', () => {
    let r = emptyRedesign()
    r = { ...r, items: r.items.filter((x) => x.group !== 'ACTIVITIES') }
    r = { ...r, items: [...r.items,
      { id: 'e', kind: 'trigger', name: 'Exercise', group: "HOW I'VE BEEN", sub: '3' },
      { id: 'l', kind: 'trigger', name: 'Lifting', group: 'WORK', sub: 'mine' },
      { id: 'd', kind: 'trigger', name: 'driving', group: 'OTHER', sub: 'mine' }] }
    const out = fixActivities(r)
    expect(out.items.find((x) => x.id === 'e')?.group).toBe('ACTIVITIES')
    expect(out.items.find((x) => x.id === 'l')?.group).toBe('WORK')
    expect(out.items.filter((x) => x.kind === 'trigger' && x.name.toLowerCase() === 'driving')).toHaveLength(1)
    expect(out.items.some((x) => x.name === 'Long walk' && x.group === 'ACTIVITIES')).toBe(true)
  })

  it('subgroups: move a whole one to another group, move it up or down, move things within it', () => {
    const G = 'LESS NOISE'
    let [r, ear] = addItem(emptyRedesign(), 'tool', 'Foam earplugs', G, 'Headphones')
    ;[r] = addItem(r, 'tool', 'Big headphones', G, 'Headphones')
    ;[r] = addItem(r, 'tool', 'Sit in the car', G, 'Quiet places')
    expect(subgroupsOf(r, 'tool', G)).toEqual(['Headphones', 'Quiet places'])
    r = shiftSubgroup(r, 'tool', G, 'Quiet places', -1)
    expect(subgroupsOf(r, 'tool', G)).toEqual(['Quiet places', 'Headphones'])
    expect(shiftSubgroup(r, 'tool', G, 'Quiet places', -1)).toBe(r)
    r = shiftItem(r, ear.id, 1)
    expect(stripes(r, 'tool', G).at(-1)!.map((x) => x.name)).toEqual(['Big headphones', 'Foam earplugs'])
    expect(shiftItem(r, ear.id, 1)).toBe(r)
    r = moveSubgroup(r, 'tool', G, 'Headphones', 'REST')
    expect(subgroupsOf(r, 'tool', G)).toEqual(['Quiet places'])
    expect(subgroupsOf(r, 'tool', 'REST')).toEqual(['Headphones'])
    expect(r.items.find((x) => x.id === ear.id)).toMatchObject({ group: 'REST', subgroup: 'Headphones' })
  })

  it('subgroups: add into one, list it as its own named stripe, rename it, take it away', () => {
    let [r, cheese] = addItem(emptyRedesign(), 'trigger', 'Cheese', 'WHAT I TOOK IN', 'Foods')
    ;[r] = addItem(r, 'trigger', 'Chocolate', 'WHAT I TOOK IN', 'Foods')
    expect(subgroupsOf(r, 'trigger', 'WHAT I TOOK IN')).toEqual(['Foods'])
    const bs = blocks(r.items.filter((x) => x.kind === 'trigger' && x.group === 'WHAT I TOOK IN'))
    expect(bs.at(-1)).toMatchObject({ subgroup: 'Foods' })
    expect(bs.at(-1)!.items.map((x) => x.name)).toEqual(['Cheese', 'Chocolate'])
    expect(bs.slice(0, -1).every((b) => !b.subgroup)).toBe(true)
    r = renameSubgroup(r, 'trigger', 'WHAT I TOOK IN', 'Foods', 'Food')
    expect(subgroupsOf(r, 'trigger', 'WHAT I TOOK IN')).toEqual(['Food'])
    r = editItem(r, cheese.id, { group: 'ENVIRONMENT' })
    expect(r.items.find((x) => x.id === cheese.id)?.subgroup).toBeUndefined()
    r = editItem(r, cheese.id, { group: 'WHAT I TOOK IN', subgroup: 'Food' })
    expect(r.items.find((x) => x.id === cheese.id)?.subgroup).toBe('Food')
    r = renameSubgroup(r, 'trigger', 'WHAT I TOOK IN', 'Food', '')
    expect(subgroupsOf(r, 'trigger', 'WHAT I TOOK IN')).toEqual([])
    expect(r.items.find((x) => x.id === cheese.id)?.group).toBe('WHAT I TOOK IN')
  })
})

describe('splitList', () => {
  it('splits at semicolons and leaves out blanks and repeats', () => {
    expect(splitList('Cats; Dust ;Pollen;;')).toEqual(['Cats', 'Dust', 'Pollen'])
    expect(splitList('Cats; cats ; CATS')).toEqual(['Cats'])
    expect(splitList('Bright lights, loud music')).toEqual(['Bright lights, loud music'])
  })
})
