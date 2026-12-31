import { describe, expect, it } from 'vitest'
import { emptyRedesign } from './data'
import { defaultData } from '../model'
import { lockWith, makeKey, unlock } from '../lock'
import { addTag, entriesWith, entryName, eventFrom, hasContent, marks, partsFor, saveEntry, snippet, type Entry } from './journal'

const entry = (p: Partial<Entry> = {}): Entry => ({ id: 'e1', at: '2026-12-30T21:40:00.000Z', text: '', tags: [], ...p })

describe('journal', () => {
  it('finds body parts from loose words', () => {
    expect(partsFor('left eye')).toEqual(['Eyes'])
    expect(partsFor('shoulders')).toEqual(['Neck and shoulders'])
    expect(partsFor('Chest')).toEqual(['Chest'])
    expect(partsFor('wired')).toEqual([])
  })

  it('underlines every place a tagged word shows up, without overlaps', () => {
    const m = marks('Wired. Still wired, so wired up.', [{ kind: 'feel', id: 'Scared:Jittery', word: 'wired' }, { kind: 'feel', id: 'x:y', word: 'wired up' }])
    expect(m.map((x) => [x.from, x.to])).toEqual([[0, 5], [13, 18], [23, 31]])
  })

  it('adds a tag once, keeping the word it came from', () => {
    const t = addTag(addTag([], { kind: 'body', id: 'Eyes' }), { kind: 'body', id: 'Eyes', word: 'left eye' })
    expect(t).toEqual([{ kind: 'body', id: 'Eyes', word: 'left eye' }])
  })

  it('names an entry by its title, or the start of the writing', () => {
    expect(entryName(entry({ title: 'Long day' }))).toBe('Long day')
    expect(entryName(entry({ text: 'Jaw sore when I woke up.\nMore' }))).toBe('Jaw sore when I woke up.')
    expect(hasContent(entry())).toBe(false)
    expect(snippet(entry({ title: 'T', text: 'Meeting ran over. By the drive home my shoulders were up.' }), 'shoulders')).toBe('By the drive home my shoulders were up.')
  })

  it('makes an event from its tags', () => {
    let r = emptyRedesign()
    const sym = r.items.find((x) => x.kind === 'symptom')!
    r = { ...r, pats: [{ id: 'p', name: 'Migraine', triggers: [], symptoms: [], tools: [] }] }
    const e = entry({ text: 'Head pounding', tags: [{ kind: 'sym', id: sym.id }, { kind: 'feel', id: 'Scared:Worried' }, { kind: 'pat', id: 'p' }, { kind: 'body', id: 'Eyes' }] })
    r = saveEntry(r, e)
    const ev = eventFrom(r, e, { id: 'v', at: 'x', scan: [], triggers: [], symptoms: [], tools: [] })
    expect(ev).toMatchObject({ pat: 'p', symptoms: [{ id: sym.id }], felt: ['Scared:Worried'], note: 'Head pounding\nIn my body: Eyes', at: e.at })
    expect(entriesWith(r, { kind: 'body', id: 'Eyes' })).toHaveLength(1)
  })

  it('is scrambled by the password lock along with everything else (saves and backups use the same lock)', async () => {
    const d = { ...defaultData(), redesign: saveEntry(emptyRedesign(), entry({ text: 'Secret jaw pain', tags: [{ kind: 'body', id: 'Face and jaw', word: 'jaw' }] })) }
    const k = await makeKey('pw', undefined, 1000)
    const l = await lockWith(k, d)
    expect(JSON.stringify(l)).not.toContain('Secret')
    expect(((await unlock(l, 'pw'))?.value as typeof d).redesign.journal?.[0].text).toBe('Secret jaw pain')
  })
})
