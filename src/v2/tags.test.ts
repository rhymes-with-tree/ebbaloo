import { describe, expect, it } from 'vitest'
import {
  addPat, dropFavTools, emptyRedesign, favLink, favTagsToItems, feelNamed, feelsOf, linkNames, linkTool, mergeItems, newEvent, patsOf, removeItem,
  renameFavTool, sameLink, setFeel, setForSymptom, setLink, symptomsFor, toolsForSymptom, type Item, type Redesign,
} from './data'
import { applyTags, tagNames, tagsOf, toggleTag, NO_TAGS } from './tags'

const named = (r: Redesign, kind: Item['kind'], name: string) => r.items.find((x) => x.kind === kind && x.name === name)!
const tool = (r: Redesign, id: string) => r.items.find((x) => x.id === id)!

describe('tools for symptoms', () => {
  it('link both ways, and go when either side is deleted', () => {
    const [r0, t] = linkTool(emptyRedesign(), 'Dune', favLink('books', 'Dune'))
    const nausea = named(r0, 'symptom', 'Nausea')
    const r1 = setForSymptom(r0, t, nausea, true)
    expect(symptomsFor(r1, tool(r1, t.id)).map((x) => x.name)).toEqual(['Nausea'])
    expect(toolsForSymptom(r1, nausea).map((x) => x.id)).toEqual([t.id])
    expect(linkNames(r1, tool(r1, t.id))).toBe('Nausea')
    expect(tool(removeItem(r1, nausea.id), t.id).forSymptoms ?? []).toEqual([])
    expect(toolsForSymptom(removeItem(r1, t.id), nausea)).toEqual([])
    expect(tool(setForSymptom(r1, tool(r1, t.id), nausea, false), t.id).forSymptoms).toBeUndefined()
  })
  it('treat a symptom named like a feeling as that feeling, so the word is one tag', () => {
    const [r0, t] = linkTool(emptyRedesign(), 'Dune', favLink('books', 'Dune'))
    const anxious = named(r0, 'symptom', 'Anxious')
    const k = feelNamed('Anxious')!
    const r1 = setForSymptom(r0, t, anxious, true)
    expect(feelsOf(r1, tool(r1, t.id))).toEqual([k])
    expect(tool(r1, t.id).forSymptoms).toBeUndefined()
    expect(toolsForSymptom(r1, anxious).map((x) => x.id)).toEqual([t.id])
    // ticked as a feeling: shows on the symptom too, and the name shows once
    const r2 = setFeel(r0, k, t, true, 'tools')
    expect(toolsForSymptom(r2, anxious).map((x) => x.id)).toEqual([t.id])
    expect(tagNames(r2, tagsOf(r2, tool(r2, t.id)))).toEqual(['Anxious'])
    expect(toggleTag(r0, NO_TAGS, 'syms', anxious.id, true)).toEqual({ pats: [], syms: [], feels: [k] })
  })
  it('follow a merge of two symptoms', () => {
    const [r0, t] = linkTool(emptyRedesign(), 'Dune', favLink('books', 'Dune'))
    const a = named(r0, 'symptom', 'Nausea'), b = named(r0, 'symptom', 'No appetite')
    const r1 = mergeItems(setForSymptom(r0, t, b, true), a.id, b.id, 'Nausea')
    expect(tool(r1, t.id).forSymptoms).toEqual([a.id])
  })
})

describe('single favorites as tools', () => {
  it('get all their tags at once when added', () => {
    const [r0, p] = addPat(emptyRedesign(), 'Migraine')
    const nausea = named(r0, 'symptom', 'Nausea')
    const [r1, t] = linkTool(r0, 'Dune', favLink('books', 'Dune'))
    const r2 = applyTags(r1, t, { pats: [p.id], syms: [nausea.id], feels: [feelNamed('Calm') ?? 'Peaceful:Calm'] })
    expect(tagNames(r2, tagsOf(r2, tool(r2, t.id)))).toEqual(['Migraine', 'Nausea', 'Calm'])
  })
  it('keep their tags when renamed and lose them when deleted', () => {
    const [r0, p] = addPat(emptyRedesign(), 'Migraine')
    const [r1, t] = linkTool(r0, 'Dune', favLink('books', 'Dune'))
    const r2 = renameFavTool(setLink(r1, p.id, t, true), 'books', 'Dune', 'Dune Messiah')
    expect(tool(r2, t.id).name).toBe('Dune Messiah')
    expect(sameLink(tool(r2, t.id).link, favLink('books', 'Dune Messiah'))).toBe(true)
    expect(r2.pats[0].tools).toEqual([t.id])
    expect(dropFavTools(r2, 'books', 'Dune Messiah').pats[0].tools).toEqual([])
    expect(dropFavTools(r2, 'books').items.some((x) => x.id === t.id)).toBe(false)
  })
  it('take over a whole list\'s tags, so none are lost', () => {
    const [r0, p] = addPat(emptyRedesign(), 'Migraine')
    const [r1, list] = linkTool(r0, 'Books', { name: 'favorite', id: 'books' })
    const r2 = setFeel(setLink(r1, p.id, list, true), 'Peaceful:Calm', list, true)
    const out = favTagsToItems(r2, [{ id: 'books', items: ['Dune'], groups: [{ items: ['Emma'] }] }])
    expect(out.items.some((x) => x.id === list.id)).toBe(false)
    for (const name of ['Dune', 'Emma']) {
      const t = out.items.find((x) => sameLink(x.link, favLink('books', name)))!
      expect(patsOf(out, t).map((x) => x.name)).toEqual(['Migraine'])
      expect(feelsOf(out, t)).toEqual(['Peaceful:Calm'])
    }
  })
  it('leave an empty list\'s tags alone, and keep a list tool past events used (untagged)', () => {
    const [r0, p] = addPat(emptyRedesign(), 'Migraine')
    const [r1, list] = linkTool(r0, 'Books', { name: 'favorite', id: 'books' })
    const r2 = setLink(r1, p.id, list, true)
    expect(favTagsToItems(r2, [{ id: 'books', items: [] }])).toBe(r2)
    const used = { ...r2, events: [newEvent({ tools: [{ id: list.id }] })] }
    const out = favTagsToItems(used, [{ id: 'books', items: ['Dune'] }])
    expect(out.items.some((x) => x.id === list.id)).toBe(true)
    expect(out.pats[0].tools).not.toContain(list.id)
  })
})
