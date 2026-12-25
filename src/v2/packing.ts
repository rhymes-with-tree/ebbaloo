import { newId } from '../model'
import { IN_APP, type Item, type Redesign } from './data'

/** How many of something to bring, worked out from the days away. */
export type Amount = '1' | '2' | 'day' | 'daySpare' | 'twoDay' | 'everyOther'

/** The choices in an item's dropdown, in order. */
export const AMOUNTS: [Amount, string][] = [
  ['1', 'Just 1'], ['2', '2'], ['day', '1 a day'], ['daySpare', '1 a day + 1'], ['twoDay', '2 a day'], ['everyOther', '1 every 2 days'],
]

export interface PackItem {
  id: string; name: string; group: string; amount: Amount
  /** A tool from My Tools, by id: its name follows the tool's. */
  tool?: string
  packed?: boolean
}

/** A packing list kept for every trip. Ticks stay until Start over. */
export interface PackList { id: string; name: string; days: number; items: PackItem[]
  /** Groups the person renamed, by the group's first name. Items keep that first name, so SUPPORTS AND TOOLS stays where tools go. */
  names?: Record<string, string> }

/** A group's name as shown. */
export const groupName = (l: PackList, g: string) => l.names?.[g] ?? g

/** Renames a group; a blank name puts the first one back. */
export const renameGroup = (l: PackList, g: string, to: string): PackList => {
  const { [g]: _, ...rest } = l.names ?? {}
  const name = to.trim().toUpperCase()
  return { ...l, names: name && name !== g ? { ...rest, [g]: name } : rest }
}

/** The group a name from the Add panel means: one already there (by its shown name), or a new one. */
export const groupFor = (l: PackList, groups: string[], name: string) => groups.find((g) => groupName(l, g) === name.toUpperCase()) ?? name.toUpperCase()

/** The group a list's supports and tools go in. */
export const SUPPORTS = 'SUPPORTS AND TOOLS'

export const howMany = (a: Amount, days: number) => {
  const d = Math.max(1, days)
  switch (a) {
    case '1': return 1
    case '2': return 2
    case 'day': return d
    case 'daySpare': return d + 1
    case 'twoDay': return d * 2
    case 'everyOther': return Math.ceil(d / 2)
  }
}

const STARTER: [string, [string, Amount][]][] = [
  [SUPPORTS, []],
  ['CLOTHES', [['Underwear', 'daySpare'], ['Socks', 'daySpare'], ['Shirts', 'day'], ['Pants', 'everyOther'], ['Pajamas', '1'], ['Shoes', '1'], ['Jacket', '1']]],
  ['WASHING UP', [['Toothbrush', '1'], ['Toothpaste', '1'], ['Deodorant', '1'], ['Hairbrush', '1'], ['Shampoo', '1']]],
  ['CHARGERS', [['Phone charger', '1'], ['Laptop charger', '1']]],
  ['TAKE WITH ME', [['Wallet', '1'], ['Keys', '1'], ['ID', '1'], ['Water bottle', '1'], ['Snacks', 'day']]],
]

/** The groups a new list starts with, in order (SUPPORTS AND TOOLS first, so they aren't forgotten). */
export const STARTER_GROUPS = STARTER.map(([g]) => g)

export function starterList(name = 'Trip'): PackList {
  return { id: newId(), name, days: 3, items: STARTER.flatMap(([group, xs]) => xs.map(([n, amount]) => ({ id: newId(), name: n, group, amount }))) }
}

/** One starter list, so its ids stay the same between pages until it's saved. */
const FIRST = [starterList()]
export const packsOf = (r: Redesign) => r.packing ?? FIRST

/** Groups in the order they first appear, SUPPORTS AND TOOLS always first. */
export const groupsIn = (l: PackList) => [SUPPORTS, ...new Set(l.items.map((x) => x.group).filter((g) => g !== SUPPORTS))]

/** Tools you can pack: everything on My Tools but the pages inside this app (stims, sounds, timers). Favorites and Sensory seeks count. */
export const packableTools = (r: Redesign): Item[] =>
  r.items.filter((x) => x.kind === 'tool' && x.group !== IN_APP && (!x.link || x.link.name === 'favorite' || x.link.name === 'sense'))

/** The tools not on this list yet. */
export const toolsLeft = (r: Redesign, l: PackList) => {
  const have = new Set(l.items.map((x) => x.tool).filter(Boolean))
  return packableTools(r).filter((t) => !have.has(t.id))
}

/** An item's name: a tool's follows the tool, and a tool that was deleted keeps the last name. */
export const nameOf = (r: Redesign, x: PackItem) => (x.tool && r.items.find((t) => t.id === x.tool)?.name) || x.name

/** Tools onto the list, in SUPPORTS AND TOOLS unless another group is picked. */
export const addTools = (l: PackList, tools: Item[], group = SUPPORTS): PackList => ({
  ...l, items: [...l.items, ...tools.map((t) => ({ id: newId(), name: t.name, group, amount: (/\bdaily\b/i.test(t.name) ? 'day' : '1') as Amount, tool: t.id }))],
})

export const counts = (l: PackList) => ({ packed: l.items.filter((x) => x.packed).length, all: l.items.length })

export const unpackAll = (l: PackList): PackList => ({ ...l, items: l.items.map(({ packed: _, ...x }) => x) })

/** A copy for a new trip: same things and days, nothing ticked. */
export const copyList = (l: PackList, name: string): PackList => ({ ...unpackAll(l), id: newId(), name, items: l.items.map(({ packed: _, ...x }) => ({ ...x, id: newId() })) })
