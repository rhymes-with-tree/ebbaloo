import type { Data, Effect, Severity } from '../model'
import { newId } from '../model'
import type { Opts } from './stims'
import type { FeelingLog, FeelingNote, Meal, Night, Practice, Routine, Sensory, SleepLists, TimerPrefs, Values } from './extras'

/** The four lists that link to patterns: what you notice (Scan), what sets things off, what you feel, what you try. */
export type Kind = 'scan' | 'trigger' | 'symptom' | 'tool'

/**
 * One thing on a list page. group is the colored bar it sits under ("ENVIRONMENT");
 * sub puts items that belong together in the same light stripe. Items added later get sub 'mine'.
 */
export interface Item { id: string; kind: Kind; name: string; group: string; sub?: string; link?: AppLink }

/** A page elsewhere in the app (a stim, an exercise, a routine...). A tool with a link opens that page. */
export interface AppLink { name: string; id?: string }

/** The Tools bar that tools picked from elsewhere in the app go under. */
export const IN_APP = 'IN THIS APP'

export const sameLink = (a?: AppLink, b?: AppLink) => !!a && !!b && a.name === b.name && (a.id ?? '') === (b.id ?? '')

/** A named pattern, like Migraine: the triggers that can lead to it, the symptoms that are part of it, the tools to try. */
export interface Pat {
  id: string; name: string; triggers: string[]; symptoms: string[]; tools: string[]
  /** Tools tried for this pattern that didn't help: kept out of its tools, listed on its own. */
  nohelp?: string[]
}

/** One logged incident. pat is left out for "Not sure yet". */
export interface Ev {
  id: string
  at: string
  pat?: string
  scan: string[]
  triggers: string[]
  symptoms: { id: string; sev?: Severity }[]
  tools: { id: string; eff?: Effect }[]
  note?: string
}

/** The redesigned app keeps its lists here, alongside the older fields (which stay in place, untouched). */
export interface Redesign {
  items: Item[]; pats: Pat[]; events: Ev[]
  /** Each stim's settings (colors, speed, breath counts), by stim id. */
  stim?: Record<string, Opts>
  timer?: TimerPrefs
  routines?: Routine[]
  /** Routine steps tapped as done today; they fade until the day changes. */
  routineDone?: { day: string; ids: string[] }
  meals?: Meal[]
  sleep?: SleepLists
  nights?: Night[]
  sensory?: Sensory
  values?: Values
  practice?: Practice
  feelings?: FeelingLog[]
  /** Notes per feeling word (core:word): where it shows up in the body, tools that help. */
  feelingNotes?: Record<string, FeelingNote>
  /** The words at the top of Home; undefined means the starting words. */
  motto?: string
  /** Word Help's groups and links (link:feelings, link:triggers, link:tools) in page order. */
  wordOrder?: string[]
  /** One-time fixes already run on this data. */
  fixes?: string[]
}

export type Data2 = Data & { redesign?: Redesign }

export const KINDS: Kind[] = ['scan', 'trigger', 'symptom', 'tool']

type Starter = [group: string, subs: string[][]][]

/** Starter lists, in the groups Stellyn sketched. Everything can be renamed, moved or deleted. */
export const STARTER: Record<Kind, Starter> = {
  scan: [
    ['ENVIRONMENT', [['Hot', 'Cold', 'Humid', 'Dry air'], ['Loud', 'Background noise'], ['Too bright', 'Too dim', 'Visual clutter'], ['Odors', 'Crowded']]],
    ['IN MY BODY', [['Breathing', 'Heartbeat'], ['Need to move', 'Need to be still', 'Need to curl up'], ['Muscle tension', 'Pain', 'Pressure'],
      ['Clothing', 'Furniture texture'], ['Hungry', 'Thirsty', 'Bathroom'], ['Sleepy', 'Fatigued'], ['Numb', 'Itchy', 'Buzzy', 'Tingling']]],
  ],
  trigger: [
    ['WHAT I TOOK IN', [['Caffeine', 'Alcohol', 'Sugar'], ['New medicine', 'Missed medicine']]],
    ['HOW I\'VE BEEN', [['Slept poorly', 'Went to bed late'], ['Skipped meal', 'Dehydrated'], ['Stress', 'Busy day']]],
    ['ENVIRONMENT', [['Bright light', 'Loud noise'], ['Strong smell', 'Weather change'], ['Crowds']]],
    ['PEOPLE AND PLANS', [['Plans changed', 'Social event'], ['Conflict', 'Too many tasks']]],
  ],
  symptom: [
    ['HEAD', [['Headache', 'Dizzy', 'Foggy']]],
    ['SENSES', [['Light sensitive', 'Sound sensitive', 'Smell sensitive']]],
    ['STOMACH', [['Nausea', 'No appetite']]],
    ['BODY', [['Tired', 'Tense muscles', 'Shaky']]],
    ['MIND AND MOOD', [['Irritable', 'Anxious', 'Racing thoughts'], ['Overload', 'Shutdown']]],
  ],
  tool: [
    ['LESS LIGHT', [['Dark room', 'Sunglasses']]],
    ['LESS NOISE', [['Headphones', 'Earplugs', 'Quiet room']]],
    ['MEDICINE', [['Pain reliever']]],
    ['BODY', [['Water', 'Snack', 'Stretch', 'Cold pack']]],
    ['REST', [['Lie down', 'Nap', 'Take a break']]],
  ],
}

/** Where things from the older app go when they don't match a starter item. */
export const OTHER = 'OTHER'

export const norm = (s: string) => s.trim().toLowerCase()

export function starterItems(): Item[] {
  const out: Item[] = []
  for (const kind of KINDS)
    for (const [group, subs] of STARTER[kind])
      subs.forEach((names, i) => names.forEach((name) => out.push({ id: newId(), kind, name, group, sub: String(i) })))
  return out
}

export const emptyRedesign = (): Redesign => ({ items: starterItems(), pats: [], events: [] })

/** Groups of one kind in page order: starter groups first, then any the person made. */
export function groupsOf(r: Redesign, kind: Kind): string[] {
  const seen = STARTER[kind].map(([g]) => g)
  for (const x of r.items) if (x.kind === kind && !seen.includes(x.group)) seen.push(x.group)
  return seen.filter((g) => r.items.some((x) => x.kind === kind && x.group === g) || STARTER[kind].some(([s]) => s === g))
}

/** Items of one group, split into stripes (items sharing a sub), in list order. */
export function stripes(r: Redesign, kind: Kind, group: string): Item[][] {
  const out = new Map<string, Item[]>()
  for (const x of r.items) {
    if (x.kind !== kind || x.group !== group) continue
    const k = x.sub ?? 'mine'
    out.set(k, [...(out.get(k) ?? []), x])
  }
  return [...out.values()]
}

const PAT_FIELD = { trigger: 'triggers', symptom: 'symptoms', tool: 'tools' } as const
export type LinkKind = keyof typeof PAT_FIELD
export const patField = (k: LinkKind) => PAT_FIELD[k]

/** Patterns an item belongs to (both ways: the pattern lists the item, so the item shows the pattern). */
export const patsOf = (r: Redesign, item: Item) =>
  item.kind === 'scan' ? [] : r.pats.filter((p) => p[PAT_FIELD[item.kind as LinkKind]].includes(item.id))

export function setLink(r: Redesign, patId: string, item: Item, on: boolean): Redesign {
  if (item.kind === 'scan') return r
  const f = PAT_FIELD[item.kind]
  return { ...r, pats: r.pats.map((p) => p.id !== patId ? p : { ...p, [f]: on ? [...p[f].filter((x) => x !== item.id), item.id] : p[f].filter((x) => x !== item.id) }) }
}

export function addItem(r: Redesign, kind: Kind, name: string, group: string): [Redesign, Item] {
  const have = r.items.find((x) => x.kind === kind && norm(x.name) === norm(name))
  if (have) return [r, have]
  const item: Item = { id: newId(), kind, name: name.trim(), group, sub: 'mine' }
  return [{ ...r, items: [...r.items, item] }, item]
}

/** The tool that opens a page elsewhere in the app, made the first time it's picked. */
export function linkTool(r: Redesign, name: string, link: AppLink, group = IN_APP): [Redesign, Item] {
  const have = r.items.find((x) => x.kind === 'tool' && sameLink(x.link, link))
  if (have) return [r, have]
  const item: Item = { id: newId(), kind: 'tool', name: name.trim(), group, sub: 'app', link }
  return [{ ...r, items: [...r.items, item] }, item]
}

export const editItem = (r: Redesign, id: string, change: Partial<Pick<Item, 'name' | 'group'>>): Redesign => ({
  ...r, items: r.items.map((x) => x.id !== id ? x : { ...x, ...change, ...(change.group && change.group !== x.group ? { sub: 'mine' } : {}) }),
})

/** Deletes an item and its links. Past events keep a note of the name so they still read right. */
export function removeItem(r: Redesign, id: string): Redesign {
  const gone = r.items.find((x) => x.id === id)
  if (!gone) return r
  return {
    ...r,
    items: r.items.filter((x) => x.id !== id),
    pats: r.pats.map((p) => ({ ...p, triggers: p.triggers.filter((x) => x !== id), symptoms: p.symptoms.filter((x) => x !== id), tools: p.tools.filter((x) => x !== id) })),
    events: r.events,
  }
}

export function addPat(r: Redesign, name: string): [Redesign, Pat] {
  const pat: Pat = { id: newId(), name: name.trim(), triggers: [], symptoms: [], tools: [] }
  return [{ ...r, pats: [...r.pats, pat] }, pat]
}

export const renamePat = (r: Redesign, id: string, name: string): Redesign => ({ ...r, pats: r.pats.map((p) => p.id === id ? { ...p, name: name.trim() } : p) })

/** Removing a pattern keeps its events; they move to "Not sure yet". */
export const removePat = (r: Redesign, id: string): Redesign => ({
  ...r, pats: r.pats.filter((p) => p.id !== id), events: r.events.map(({ pat, ...e }) => pat === id ? e : { ...e, pat }) as Ev[],
})

export const sortEvents = (es: Ev[]) => [...es].sort((a, b) => b.at.localeCompare(a.at))

export const saveEvent = (r: Redesign, e: Ev): Redesign => ({ ...r, events: sortEvents([...r.events.filter((x) => x.id !== e.id), e]) })
export const removeEvent = (r: Redesign, id: string): Redesign => ({ ...r, events: r.events.filter((x) => x.id !== id) })

export const newEvent = (pre: Partial<Ev> = {}): Ev => ({ id: newId(), at: new Date().toISOString(), scan: [], triggers: [], symptoms: [], tools: [], ...pre })

/** Events in the last 30 days for a pattern ("4 this month"). */
export function countThisMonth(r: Redesign, patId: string, now = new Date()) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  return r.events.filter((e) => e.pat === patId && e.at >= from).length
}

/** The events an item shows up in, newest first. */
export const eventsWith = (r: Redesign, id: string) =>
  r.events.filter((e) => e.scan.includes(id) || e.triggers.includes(id) || e.symptoms.some((s) => s.id === id) || e.tools.some((t) => t.id === id))

const HELPED: Effect[] = ['little', 'some', 'lot']
export const helped = (e?: Effect) => !!e && HELPED.includes(e)

/**
 * A tool that didn't help: every time it was rated it made things worse or had no effect (or a pattern lists it
 * as not helping), it never helped, and no pattern counts it as a tool. These stay off the Tools pages.
 */
export function didntHelp(r: Redesign, id: string): boolean {
  if (r.pats.some((p) => p.tools.includes(id))) return false
  const rated = r.events.flatMap((e) => e.tools.filter((t) => t.id === id && t.eff).map((t) => t.eff))
  if (rated.some((e) => helped(e))) return false
  return rated.length > 0 || r.pats.some((p) => (p.nohelp ?? []).includes(id))
}

/** Items that show on a For-pattern page, grouped by their bar. */
export function byGroup(items: Item[]): [string, Item[]][] {
  const m = new Map<string, Item[]>()
  for (const x of items) m.set(x.group, [...(m.get(x.group) ?? []), x])
  return [...m.entries()]
}

// ---------- moving older data in ----------

/** Old categories that shipped by default and carry nothing of the person's: they don't become patterns. */
const DEFAULT_TRACKERS = ['migraine', 'overwhelmed', 'sensory', 'good']

/**
 * Builds the redesign's lists from the older app's data, once. Nothing is dropped:
 * every old event becomes an event, every name in it becomes (or matches) an item,
 * and only links the person made themselves (saved patterns, tools and triggers put in a category) become pattern links.
 * The old fields stay in the saved data as they were.
 */
export function migrate(d: Data): Redesign {
  const r = emptyRedesign()
  const find = (kind: Kind, name: string) => r.items.find((x) => x.kind === kind && norm(x.name) === norm(name))
  const item = (kind: Kind, name: string, group = OTHER): Item | undefined => {
    const n = name.trim()
    if (!n) return
    const have = find(kind, n)
    if (have) return have
    const x: Item = { id: newId(), kind, name: n, group: group.trim() ? group.trim().toUpperCase() : OTHER, sub: 'mine' }
    r.items.push(x)
    return x
  }

  const used = (id: string) =>
    d.entries.some((e) => e.trackerId === id) || d.patterns.some((p) => p.trackerId === id) ||
    [...(d.tools ?? []), ...(d.triggers ?? [])].some((x) => (x.cats ?? []).includes(id))
  const patFor = new Map<string, Pat>()
  for (const t of d.trackers) {
    if (t.id === 'unsure') continue
    if (DEFAULT_TRACKERS.includes(t.id) && !used(t.id)) continue
    if (t.archived && !used(t.id)) continue
    const p: Pat = { id: newId(), name: t.name, triggers: [], symptoms: [], tools: [] }
    r.pats.push(p)
    patFor.set(t.id, p)
  }
  const link = (trackerId: string, x: Item | undefined) => {
    const p = patFor.get(trackerId)
    if (!p || !x || x.kind === 'scan') return
    const f = PAT_FIELD[x.kind]
    if (!p[f].includes(x.id)) p[f].push(x.id)
  }

  const noHelp = (p: Pat | undefined, x: Item | undefined) => {
    if (!p || !x) return
    p.nohelp = [...new Set([...(p.nohelp ?? []), x.id])]
  }

  for (const x of d.tools ?? []) {
    if (x.sense && !(x.cats ?? []).length) continue // sensory likes stay on Sensory until the person makes them tools
    const cat = (x.cats ?? [])[0]
    const it = item('tool', x.name, (cat && x.groups?.[cat]) || OTHER)
    for (const c of x.cats ?? []) link(c, it)
  }
  for (const x of d.triggers ?? []) {
    if (x.sense && !(x.cats ?? []).length) continue
    const cat = (x.cats ?? [])[0]
    const it = item('trigger', x.name, (cat && x.groups?.[cat]) || OTHER)
    for (const c of x.cats ?? []) link(c, it)
  }
  for (const p of d.patterns) {
    if (p.kind === 'trigger') { link(p.trackerId, item('trigger', p.trigger)); link(p.trackerId, item('symptom', p.symptom)) }
    else {
      if (helped(p.effect)) link(p.trackerId, item('tool', p.tried))
      else noHelp(patFor.get(p.trackerId), item('tool', p.tried))
      if (p.symptom) link(p.trackerId, item('symptom', p.symptom))
    }
  }
  for (const e of d.entries) {
    const notes = [e.note, e.notes?.symptoms, e.notes?.triggers, e.notes?.tried].filter((x) => x?.trim()).join('\n')
    r.events.push({
      id: e.id, at: e.at,
      ...(patFor.has(e.trackerId) ? { pat: patFor.get(e.trackerId)!.id } : {}),
      scan: [],
      triggers: e.triggers.map((n) => item('trigger', n)?.id).filter((x): x is string => !!x),
      symptoms: e.symptoms.flatMap((s) => { const x = item('symptom', s.name); return x ? [{ id: x.id, ...(s.severity ? { sev: s.severity } : {}) }] : [] }),
      tools: e.tried.flatMap((t) => { const x = item('tool', t.name); return x ? [{ id: x.id, ...(t.effect ? { eff: t.effect } : {}) }] : [] }),
      ...(notes ? { note: notes } : {}),
    })
  }
  r.events = sortEvents(r.events)
  return r
}

/** For data moved in before "didn't help" existed: tools saved on old patterns as not helping move off those patterns' tools. */
function fixNoHelp(d: Data, r: Redesign): Redesign {
  const pats = r.pats.map((p) => {
    const t = d.trackers.find((x) => norm(x.name) === norm(p.name))
    if (!t) return p
    const bad = d.patterns.flatMap((x) => x.kind === 'support' && x.trackerId === t.id && !helped(x.effect) ? [norm(x.tried)] : [])
    const ids = p.tools.filter((id) => { const it = r.items.find((x) => x.id === id); return !!it && bad.includes(norm(it.name)) })
    return ids.length ? { ...p, tools: p.tools.filter((i) => !ids.includes(i)), nohelp: [...new Set([...(p.nohelp ?? []), ...ids])] } : p
  })
  return { ...r, pats }
}

export function withRedesign(d: Data2): Data2 & { redesign: Redesign } {
  if (!d.redesign) return { ...d, redesign: { ...migrate(d), fixes: ['nohelp'] } }
  if (d.redesign.fixes?.includes('nohelp')) return d as Data2 & { redesign: Redesign }
  return { ...d, redesign: { ...fixNoHelp(d, d.redesign), fixes: [...(d.redesign.fixes ?? []), 'nohelp'] } }
}
