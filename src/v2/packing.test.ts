import { describe, expect, it } from 'vitest'
import { defaultData } from '../model'
import { withRedesign } from './data'
import { SUPPORTS, addTools, groupFor, groupName, renameGroup, copyList, groupsIn, howMany, nameOf, packableTools, starterList, toolsLeft, unpackAll } from './packing'

describe('packing lists', () => {
  it('work out how many from the days away', () => {
    expect(howMany('1', 5)).toBe(1)
    expect(howMany('day', 5)).toBe(5)
    expect(howMany('daySpare', 5)).toBe(6)
    expect(howMany('twoDay', 5)).toBe(10)
    expect(howMany('everyOther', 5)).toBe(3)
    expect(howMany('day', 0)).toBe(1)
  })
  it('put supports and tools first, and bring in My Tools but not pages in the app', () => {
    const r = withRedesign(defaultData()).redesign!
    const l = starterList()
    expect(groupsIn(l)[0]).toBe(SUPPORTS)
    const tools = packableTools(r)
    expect(tools.length).toBeGreaterThan(0)
    expect(tools.every((t) => !t.link)).toBe(true)
    const l2 = addTools(l, tools.slice(0, 2))
    expect(toolsLeft(r, l2)).toHaveLength(tools.length - 2)
    const it0 = l2.items.find((x) => x.tool === tools[0].id)!
    expect(it0.group).toBe(SUPPORTS)
    const renamed = { ...r, items: r.items.map((x) => (x.id === tools[0].id ? { ...x, name: 'Big headphones' } : x)) }
    expect(nameOf(renamed, it0)).toBe('Big headphones')
    const l3 = addTools(l, tools.slice(0, 1), 'CLOTHES')
    expect(l3.items.find((x) => x.tool === tools[0].id)!.group).toBe('CLOTHES')
    expect(toolsLeft(r, l3)).toHaveLength(tools.length - 1)
  })
  it('keep ticks until Start over, and copies start unticked', () => {
    const l = starterList()
    const packed = { ...l, items: l.items.map((x, i) => (i < 3 ? { ...x, packed: true } : x)) }
    expect(unpackAll(packed).items.some((x) => x.packed)).toBe(false)
    const c = copyList(packed, 'Overnight')
    expect(c.name).toBe('Overnight')
    expect(c.items.some((x) => x.packed)).toBe(false)
    expect(c.items[0].id).not.toBe(l.items[0].id)
  })
  it('rename groups, and tools still go in the renamed supports group', () => {
    const l = renameGroup(renameGroup(starterList(), SUPPORTS, 'My supports'), 'CLOTHES', 'Wear')
    expect(groupName(l, SUPPORTS)).toBe('MY SUPPORTS')
    expect(groupName(l, 'CLOTHES')).toBe('WEAR')
    expect(groupFor(l, groupsIn(l), 'my supports')).toBe(SUPPORTS)
    expect(groupFor(l, groupsIn(l), 'Snacks')).toBe('SNACKS')
    expect(groupName(renameGroup(l, 'CLOTHES', ' '), 'CLOTHES')).toBe('CLOTHES')
    expect(addTools(l, [{ id: 't', kind: 'tool', name: 'Earplugs', group: 'LESS NOISE' }]).items.at(-1)!.group).toBe(SUPPORTS)
  })
})
