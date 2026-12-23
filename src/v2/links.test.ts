import { describe, expect, it } from 'vitest'
import { defaultData } from '../model'
import {
  addItem, addPat, emptyRedesign, eventsFelt, feelKey, feelNamed, feelsOf, feltLog, likelyFeelings, linkNames, mergeItems, mergePats, mergeable, migrate, newEvent, removeItem,
  senseItem, sensesThisMonth, setFeel, setLink, setValueFeel, withRedesign, type Item, type Redesign,
} from './data'
import { WHEEL, sensoryFrom } from './extras'
import { MEANING, newWord } from './meanings'
import { playable } from './playable'
import { causeLines, needLine, sayIt } from './say'

const named = (r: Redesign, kind: Item['kind'], name: string) => r.items.find((x) => x.kind === kind && x.name === name)!
const over = feelKey('Scared', 'Overwhelmed')

describe('senses', () => {
  it('match starter items, for new and already saved data', () => {
    expect(named(emptyRedesign(), 'scan', 'Loud').sense).toBe('Sound')
    const old = migrate(defaultData())
    const before: Redesign = { ...old, items: old.items.map(({ sense: _, ...x }) => x), fixes: ['nohelp'] }
    const after = withRedesign({ ...defaultData(), redesign: before }).redesign
    expect(named(after, 'symptom', 'Light sensitive').sense).toBe('Light')
    expect(named(after, 'trigger', 'Stress').sense).toBeUndefined()
  })
  it('stay as the person set them once the fix has run', () => {
    const d = withRedesign(defaultData())
    const mine = { ...d, redesign: { ...d.redesign, items: d.redesign.items.map((x) => (x.name === 'Loud' ? { ...x, sense: undefined } : x)) } }
    expect(withRedesign(mine)).toBe(mine)
  })
  it('come along when something avoided becomes a trigger, once', () => {
    const s = sensoryFrom([{ sense: 'sound', name: 'Vacuum cleaner', pref: 'dislike' }])
    const [r1, a] = senseItem(emptyRedesign(), s, s.items[0])
    const [r2, b] = senseItem(r1, r1.sensory!, r1.sensory!.items[0])
    expect(a).toMatchObject({ kind: 'trigger', sense: 'Sound', group: 'ENVIRONMENT' })
    expect(b.id).toBe(a.id)
    expect(r2.items.length).toBe(r1.items.length)
    expect(r1.sensory!.items[0].trigger).toBe(a.id)
  })
  it('are counted once per event, this month only', () => {
    const r = emptyRedesign(), now = new Date(2026, 11, 20)
    const loud = named(r, 'scan', 'Loud').id, noise = named(r, 'trigger', 'Loud noise').id, bright = named(r, 'scan', 'Too bright').id
    const at = (m: number, d: number) => new Date(2026, m, d, 12).toISOString()
    const events = [newEvent({ at: at(11, 2), scan: [loud, bright], triggers: [noise] }), newEvent({ at: at(11, 3), scan: [loud] }), newEvent({ at: at(10, 3), scan: [loud] })]
    expect(sensesThisMonth({ ...r, events }, now)).toEqual({ Sound: 2, Light: 1 })
  })
})

describe('feelings', () => {
  it('link both ways and clean up on delete', () => {
    let r = emptyRedesign()
    const noise = named(r, 'trigger', 'Loud noise'), phones = named(r, 'tool', 'Headphones'), heart = named(r, 'scan', 'Heartbeat')
    for (const x of [noise, phones, heart]) r = setFeel(r, over, x, true)
    expect(r.feelingNotes![over]).toEqual({ from: [noise.id], tools: [phones.id], bodyItems: [heart.id] })
    expect(feelsOf(r, heart)).toEqual([over])
    const [r2, p] = addPat(r, 'Migraine')
    expect(linkNames(setLink(r2, p.id, noise, true), noise)).toBe('Migraine, Overwhelmed')
    expect(removeItem(r, phones.id).feelingNotes![over].tools).toEqual([])
    expect(feelsOf(setFeel(r, over, noise, false), noise)).toEqual([])
  })
  it('are suggested in a log from its body signs and triggers', () => {
    const r0 = emptyRedesign(), heart = named(r0, 'scan', 'Heartbeat')
    expect(likelyFeelings(setFeel(r0, over, heart, true), newEvent({ scan: [heart.id] }))).toEqual([over])
  })
  it('show events with the feeling before, after, or as a symptom of the same name', () => {
    const r = emptyRedesign(), anxious = feelKey('Scared', 'Anxious')
    const events = [newEvent({ felt: [anxious] }), newEvent({ then: [anxious] }), newEvent({ symptoms: [{ id: named(r, 'symptom', 'Anxious').id }] }), newEvent()]
    expect(eventsFelt({ ...r, events }, anxious)).toHaveLength(3)
    // Tired as a symptom is about the body, not the feeling under Sad.
    expect(eventsFelt({ ...r, events: [newEvent({ symptoms: [{ id: named(r, 'symptom', 'Tired').id }] })] }, feelKey('Sad', 'Tired'))).toEqual([])
  })
  it('list ones added on their own and ones in events together', () => {
    const r = { ...emptyRedesign(), feelings: [{ id: 'f', at: '2026-12-01T10:00:00Z', core: 'Calm', word: 'Cozy' }], events: [newEvent({ at: '2026-12-02T10:00:00Z', felt: [over], then: [over] })] }
    expect(feltLog(r).map((x) => x.key)).toEqual([over, 'Calm:Cozy'])
  })
  it('have words that each appear once on the wheel', () => {
    const words = WHEEL.flatMap((w) => [w.core, ...w.cols.flat()])
    expect(new Set(words).size).toBe(words.length)
  })
  it('replace the note older versions left, and nothing else', () => {
    const r0 = migrate(defaultData())
    const redesign: Redesign = { ...r0, fixes: ['nohelp'], events: [newEvent({ id: 'a', note: 'Felt frustrated' }), newEvent({ id: 'b', note: 'Felt weird' }), newEvent({ id: 'c', note: 'Felt frustrated at lunch' })] }
    const [a, b, c] = withRedesign({ ...defaultData(), redesign }).redesign.events
    expect(a.felt).toEqual([feelNamed('Frustrated')])
    expect(a.note).toBeUndefined()
    expect([b.note, c.note]).toEqual(['Felt weird', 'Felt frustrated at lunch'])
  })
})

describe('say more', () => {
  it('builds the sentence', () => {
    const [r, x] = addItem(emptyRedesign(), 'tool', 'Headphones', 'LESS NOISE')
    expect(r.items).toContain(x)
    expect(causeLines('Loud restaurant', 'Sound')).toEqual(['It’s too loud.', 'Loud restaurant.'])
    expect(sayIt('Overwhelmed', ['It’s too loud.', needLine(x.name)])).toBe('I feel overwhelmed.\n\nIt’s too loud.\n\nI need headphones.')
    expect(sayIt('Overwhelmed', [])).toBe('I feel overwhelmed')
  })
  it('fits how a tool is worded', () => {
    expect(['Lie down', 'Dark room', 'Take a break', 'Water', 'My blanket'].map(needLine)).toEqual(['I need to lie down.', 'I need a dark room.', 'I need to take a break.', 'I need water.', 'I need my blanket.'])
  })
})

it('plays rain and fire only as sounds', () => {
  expect(playable('Rain', 'Sound')).toEqual({ sound: 'rain' })
  expect(playable('Cat purring', 'Sound')).toEqual({ sound: 'purr' })
  expect(playable('Campfire smell', 'Smell')).toBeNull()
  expect(playable('Fireflies', 'Sound')).toEqual({ stim: 'fireflies' })
})

describe('merging', () => {
  it('moves patterns, logs, feelings and Sensory onto one item', () => {
    let [r, loops] = addItem(emptyRedesign(), 'tool', 'Loops', 'OTHER')
    const plugs = named(r, 'tool', 'Earplugs')
    let p, q
    ;[r, p] = addPat(r, 'Migraine');[r, q] = addPat(r, 'Overload')
    r = setLink(setLink(setLink(r, p.id, loops, true), p.id, plugs, true), q.id, loops, true)
    r = setFeel(r, over, loops, true)
    const s = sensoryFrom([])
    r = {
      ...r, sensory: { ...s, items: [{ id: 's', sense: 'Sound', side: 'seek', name: 'Loops', tool: loops.id }] },
      pats: r.pats.map((x) => (x.id === q.id ? { ...x, nohelp: [plugs.id] } : x)),
      events: [
        newEvent({ id: 'both', tools: [{ id: loops.id, eff: 'lot' }, { id: plugs.id, eff: 'little' }] }),
        newEvent({ id: 'one', tools: [{ id: loops.id, eff: 'some' }] }),
      ],
    }
    const m = mergeItems(r, loops.id, plugs.id, 'Earplugs')
    expect(m.items.filter((x) => /loops|earplugs/i.test(x.name))).toEqual([expect.objectContaining({ id: loops.id, name: 'Earplugs', group: 'LESS NOISE', sense: 'Sound' })])
    expect(m.pats.map((x) => x.tools)).toEqual([[loops.id], [loops.id]])
    expect(m.pats[1].nohelp).toEqual([])
    expect(m.events.map((e) => e.tools)).toEqual([[{ id: loops.id, eff: 'lot' }], [{ id: loops.id, eff: 'some' }]])
    // The other way round, everything Loops had moves over too.
    const w = mergeItems(r, plugs.id, loops.id, 'Loops (earplugs)')
    expect(JSON.stringify(w)).not.toContain(loops.id)
    expect(w.feelingNotes![over].tools).toEqual([plugs.id])
    expect(w.sensory!.items[0].tool).toBe(plugs.id)
    expect(named(w, 'tool', 'Loops (earplugs)').group).toBe('LESS NOISE')
  })
  it('keeps the worse severity, and only offers the same kind of thing', () => {
    const r = emptyRedesign(), a = named(r, 'symptom', 'Foggy'), b = named(r, 'symptom', 'Dizzy')
    const m = mergeItems({ ...r, events: [newEvent({ symptoms: [{ id: a.id }, { id: b.id, sev: 'severe' }] })] }, a.id, b.id, 'Foggy')
    expect(m.events[0].symptoms).toEqual([{ id: a.id, sev: 'severe' }])
    expect(mergeable(r, a).every((x) => x.kind === 'symptom' && x.id !== a.id)).toBe(true)
    expect(mergeItems(r, a.id, named(r, 'tool', 'Nap').id, 'x')).toBe(r)
  })
})

describe('the wheel in Word Help', () => {
  it('replaces the starting I feel words once, keeping added ones', () => {
    const d = defaultData()
    d.words = d.words!.map((c) => (c.id === 'feel' ? { ...c, words: [...c.words, { id: 'mine', text: 'Floaty', glyph: '' }] } : c))
    const feel = (x: { words?: typeof d.words }) => x.words!.find((c) => c.id === 'feel')!.words.map((w) => w.text)
    const once = withRedesign(d)
    expect(feel(once)).toEqual(['Floaty'])
    expect(once.words!.find((c) => c.id === 'need')).toBe(d.words!.find((c) => c.id === 'need'))
    const again = { ...once, words: once.words!.map((c) => (c.id === 'feel' ? { ...c, words: [{ id: 's', text: 'Sad', glyph: '' }] } : c)) }
    expect(feel(withRedesign(again))).toEqual(['Sad'])
  })
})

describe('merging patterns', () => {
  it('moves everything onto one pattern, keeping tools that help either', () => {
    let r = emptyRedesign(), p, q
    ;[r, p] = addPat(r, 'Migraine');[r, q] = addPat(r, 'Bad headache')
    const nap = named(r, 'tool', 'Nap'), foggy = named(r, 'symptom', 'Foggy'), dizzy = named(r, 'symptom', 'Dizzy')
    r = setLink(setLink(setLink(setLink(r, p.id, foggy, true), q.id, foggy, true), q.id, dizzy, true), q.id, nap, true)
    r = {
      ...r, pats: r.pats.map((x) => (x.id === p.id ? { ...x, nohelp: [nap.id] } : { ...x, feelings: [over] })),
      events: [newEvent({ id: 'a', pat: q.id }), newEvent({ id: 'b', pat: p.id }), newEvent({ id: 'c' })],
    }
    const m = mergePats(r, p.id, q.id, ' Migraines ')
    expect(m.pats).toEqual([{ id: p.id, name: 'Migraines', triggers: [], symptoms: [foggy.id, dizzy.id], tools: [nap.id], nohelp: [], feelings: [over] }])
    expect(m.events.map((e) => e.pat)).toEqual([p.id, p.id, undefined])
    expect(mergePats(r, p.id, p.id, 'x')).toBe(r)
  })
})

describe('values and new words', () => {
  it('links a value to a feeling and back', () => {
    const r: Redesign = { ...emptyRedesign(), values: { sort: {}, mine: [{ name: 'Rest' }, { name: 'Fun' }] } }
    const on = setValueFeel(r, 'Rest', over, true)
    expect(on.values!.mine).toEqual([{ name: 'Rest', feelings: [over] }, { name: 'Fun' }])
    expect(setValueFeel(on, 'Rest', over, false).values!.mine[0].feelings).toEqual([])
  })
  it('has a meaning for every word on the wheel, and no others', () => {
    expect(Object.keys(MEANING).sort()).toEqual(WHEEL.flatMap((w) => [w.core, ...w.cols.flat()]).sort())
  })
  it('spins to each new word once before repeating, skipping ones already used', () => {
    let r: Redesign = { ...emptyRedesign(), feelings: [{ id: 'f', at: '2026-12-01T10:00:00Z', core: 'Calm', word: 'Cozy' }] }
    const got: string[] = []
    for (let i = 0; i < 143; i++) { const n = newWord(r); got.push(n.key); r = { ...r, spun: n.spun } }
    expect(new Set(got).size).toBe(143)
    expect(got).not.toContain('Calm:Cozy')
    const next = newWord(r)
    expect(next.key).not.toBe(got[142])
    expect(next.spun).toEqual([next.key])
  })
})
