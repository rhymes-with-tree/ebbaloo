import type { Entry, JTag } from './journal'
import type { Data, Effect, Severity, WordCategory } from '../model'
import { QUICK_PHRASES, backedUp, newId } from '../model'
import type { PackList } from './packing'
import type { Opts } from './stims'
import type { Activity, LifeEntry } from './life'
import type { ScanPlace } from './scanBody'
import type { Bleed } from './cycle'
import { WHEEL, morningTeeth, type FeelingLog, type FeelingNote, type Meal, type Night, type Practice, type Routine, type SenseEntry, type SenseName, type Sensory, type SleepLists, type TimerPrefs, type Values } from './extras'

/** The four lists that link to patterns: what you notice (Scan), what sets things off, what you feel, what you try. */
export type Kind = 'scan' | 'trigger' | 'symptom' | 'tool'

/**
 * One thing on a list page. group is the colored bar it sits under ("ENVIRONMENT");
 * sub puts items that belong together in the same light stripe. Items added later get sub 'mine'.
 * sense is the sense it belongs to, if any: the item's page links to it and the sense's page lists the item.
 */
export interface Item { id: string; kind: Kind; name: string; group: string; sub?: string; link?: AppLink; sense?: SenseName
  /** A subgroup the person named inside the group ("Foods" under WHAT I TOOK IN): one stripe with its name on top. */
  subgroup?: string
  /** On a tool: the symptoms it's a tool for, by id (a symptom named like a feeling is stored as that feeling instead). */
  forSymptoms?: string[] }

/** A page elsewhere in the app (a stim, an exercise, a routine...). A tool with a link opens that page. */
export interface AppLink { name: string; id?: string
  /** One thing inside that page, by name: a single book in the Books list (the link opens its list). */
  item?: string }

/** The Tools bar that tools picked from elsewhere in the app go under. */
export const IN_APP = 'IN THIS APP'

export const sameLink = (a?: AppLink, b?: AppLink) => !!a && !!b && a.name === b.name && (a.id ?? '') === (b.id ?? '') && (a.item ?? '') === (b.item ?? '')

/** A named pattern, like Migraine: the triggers that can lead to it, the symptoms that are part of it, the tools to try. */
export interface Pat {
  id: string; name: string; triggers: string[]; symptoms: string[]; tools: string[]
  /** Tools tried for this pattern that didn't help: kept out of its tools, listed on its own. */
  nohelp?: string[]
  /** Feelings that are part of it, by feeling key (see feelKey). */
  feelings?: string[]
  /** The menstrual cycle ("Period"): its page shows what comes around bleeding, and bleeding days are marked on it. */
  cycle?: boolean
}

/** One Scan thing in one place on the body, and how bad it was there. Both can be left out. */
export interface ScanMark { id: string; at?: ScanPlace; sev?: Severity }

/** One logged incident. pat is left out for "Not sure yet". */
export interface Ev {
  id: string
  at: string
  pat?: string
  scan: string[]
  /** Where each Scan thing was and how bad, one for each place. scan still lists every one, so a thing with nothing here is just that. */
  scanAt?: ScanMark[]
  triggers: string[]
  symptoms: { id: string; sev?: Severity }[]
  tools: { id: string; eff?: Effect; /** For medicine: how much. */ dose?: string }[]
  /** How long it lasted, one of LONGS in record.ts. */
  long?: string
  /** Feelings during it, and after, by feeling key. */
  felt?: string[]
  then?: string[]
  note?: string
  /** Daily life: each activity it got in the way of, how hard it was, and how I managed (see life.ts). */
  life?: LifeEntry[]
}

/** Everything noticed in Scan, a mark for each place; one with no place or severity is only its id. */
export const scanOf = (e: Pick<Ev, 'scan' | 'scanAt'>): ScanMark[] =>
  e.scan.flatMap((id) => { const ms = (e.scanAt ?? []).filter((m) => m.id === id); return ms.length ? ms : [{ id }] })

/** Puts the marks on an event (in order, one for each thing and place, the worse severity kept), with scan in step. */
export function withScan<T extends Pick<Ev, 'scan' | 'scanAt'>>(e: T, marks: ScanMark[]): T {
  const out: ScanMark[] = []
  for (const m of marks) {
    const i = out.findIndex((x) => x.id === m.id && x.at === m.at)
    if (i < 0) out.push(m)
    else if (SEV.indexOf(m.sev) > SEV.indexOf(out[i].sev)) out[i] = m
  }
  const { scanAt: _, ...rest } = e
  const scan = [...new Set(out.map((m) => m.id))]
  // nothing said about any of them: the plain list says it all
  return { ...rest, scan, ...(out.some((m) => m.at || m.sev) ? { scanAt: out } : {}) } as T
}

/** Someone to call or text from Urgent help. */
export interface Contact { name: string; phone: string }

/** The redesigned app keeps its lists here, alongside the older fields (which stay in place, untouched). */
export interface Redesign {
  items: Item[]; pats: Pat[]; events: Ev[]
  /** Daily Life's activities (Showering, Cooking...). Left out until changed: the defaults in life.ts. */
  life?: Activity[]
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
  /** What someone wrote or picked on each DBT/ACT skill's page, by skill id. */
  skills?: Record<string, Record<string, string>>
  feelings?: FeelingLog[]
  /** Notes per feeling word (core:word): where it shows up in the body, what it can come from, tools that help. */
  feelingNotes?: Record<string, FeelingNote>
  /** Words that came up when spinning the Feelings Wheel, so each spin brings a new one. */
  spun?: string[]
  /** The words at the top of Home; undefined means the starting words. */
  motto?: string
  /** Home tiles the person has hidden, by section. */
  hidden?: string[]
  /** Word Help's groups and links (link:feelings, link:triggers, link:tools) in page order. */
  wordOrder?: string[]
  /** Yes and No under Word Help's big words. Off to start. */
  bigAnswers?: boolean
  /** Word Help groups that also show on the lock screen, by id. None to start. */
  lockWords?: string[]
  /** One-time fixes already run on this data. */
  fixes?: string[]
  /** Packing lists, kept for every trip. Left out until changed: one starter list in packing.ts. */
  packing?: PackList[]
  /** Days marked as bleeding (see cycle.ts). */
  bleed?: Bleed[]
  /** Logs that were started and not saved yet, newest first, so leaving or closing the app doesn't lose them. */
  drafts?: Ev[]
  /** Names of deleted items that past logs still use, by item id. */
  gone?: Record<string, string>
  /** Which of those were medicine, each with the patterns it was a tool for, so past months still count them. */
  goneMeds?: Record<string, string[]>
  /** Text typed and not saved yet, by box (see typed.ts). */
  typed?: Record<string, string>
  /** With a password on: lock as soon as the app is out of sight, rather than after 5 minutes. */
  lockSoon?: boolean
  /** The people to call or text from Urgent help (see urgent.tsx); contact is the first of them, or the only one in older data. */
  contact?: Contact
  contacts?: Contact[]
  /** Journal entries, newest first (see journal.ts). */
  journal?: Entry[]
  /** A new person's first visits, a step at a time. Left out for anyone who started before it existed. */
  onboard?: Onboard
}

/** Where a new person is in their first visits. step counts the stones reached; done ends it (also when they chose Everything now). */
export interface Onboard { step: number; day: string; done?: boolean; asked?: string[]
  /** Looking at the steps again from Backup: Home's tiles stay as they are, and was is what Back puts back. */
  again?: boolean; was?: Onboard }

export type Data2 = Data & { redesign?: Redesign }

export const KINDS: Kind[] = ['scan', 'trigger', 'symptom', 'tool']

type Starter = [group: string, subs: string[][]][]

/** Triggers' Activities group (added 2026-12-23). Exercise, Lifting and Sitting a long time moved here from HOW I'VE BEEN. */
const ACTIVITIES = 'ACTIVITIES'
const ACTIVITY_SUBS = [['Exercise', 'Lifting', 'Long walk'], ['Sitting a long time', 'Standing a long time'], ['Screen time', 'Reading', 'Driving'],
  ['Cleaning', 'Cooking', 'Shopping'], ['Swimming', 'Gardening'], ['Travel']]

/** Starter lists, in the groups Stellyn sketched. Everything can be renamed, moved or deleted. */
export const STARTER: Record<Kind, Starter> = {
  scan: [
    ['ENVIRONMENT', [['Hot', 'Cold', 'Humid', 'Dry air'], ['Loud', 'Background noise'], ['Too bright', 'Too dim', 'Visual clutter'], ['Odors', 'Crowded']]],
    ['IN MY BODY', [['Breathing', 'Heartbeat'], ['Need to move', 'Need to be still', 'Need to curl up'], ['Muscle tension', 'Pain', 'Pressure'],
      ['Clothing', 'Furniture texture'], ['Hungry', 'Thirsty', 'Bathroom'], ['Sleepy', 'Fatigued'], ['Numb', 'Itchy', 'Buzzy', 'Tingling']]],
  ],
  trigger: [
    ['WHAT I TOOK IN', [['Caffeine', 'Alcohol', 'Sugar'], ['Spicy food', 'Hot drinks', 'Big meal', 'Ate late'], ['New medicine', 'Missed medicine'], ['New skin product']]],
    ['HOW I\'VE BEEN', [['Slept poorly', 'Went to bed late'], ['Skipped meal', 'Dehydrated'], ['Stress', 'Busy day'], ['Getting sick', 'Skin injury'], ['Period']]],
    [ACTIVITIES, ACTIVITY_SUBS],
    ['ENVIRONMENT', [['Bright light', 'Loud noise'], ['Strong smell', 'Weather change'], ['Crowds'], ['Pollen', 'Dust', 'Pets', 'Smoke', 'Cold air'], ['Sun']]],
    ['PEOPLE AND PLANS', [['Plans changed', 'Social event'], ['Conflict', 'Too many tasks', 'Masking']]],
  ],
  symptom: [
    ['HEAD', [['Headache', 'Aura', 'Dizzy', 'Foggy']]],
    ['SENSES', [['Light sensitive', 'Sound sensitive', 'Smell sensitive']]],
    ['BREATHING', [['Wheezing', 'Short of breath', 'Tight chest', 'Coughing'], ['Sneezing', 'Runny nose', 'Itchy eyes']]],
    ['STOMACH', [['Nausea', 'No appetite', 'Cravings'], ['Heartburn', 'Sour taste'], ['Stomach pain', 'Bloating']]],
    ['BODY', [['Tired', 'Tense muscles', 'Shaky'], ['Back pain'], ['Cramps', 'Sore breasts']]],
    ['JOINTS AND SKIN', [['Joint pain', 'Stiff joints', 'Swollen joints'], ['Skin flare', 'Itchy skin', 'Dry skin', 'Flushing', 'Breakout']]],
    ['MIND AND MOOD', [['Irritable', 'Low mood', 'Anxious', 'Racing thoughts'], ['Overload', 'Shutdown', 'Hard to talk']]],
  ],
  tool: [
    ['LESS LIGHT', [['Dark room', 'Sunglasses']]],
    ['LESS NOISE', [['Headphones', 'Earplugs', 'Quiet room']]],
    ['MEDICINE', [['Pain reliever', 'Rescue inhaler', 'Daily medicine', 'Antacid', 'Allergy medicine']]],
    ['BODY', [['Water', 'Snack', 'Stretch', 'Cold pack'], ['Heat pack', 'Gentle movement'], ['Moisturizer', 'Sunscreen', 'Gentle face wash'], ['Sit upright', 'Slow breathing']]],
    ['REST', [['Lie down', 'Nap', 'Take a break', 'Alone time']]],
  ],
}

/** The starter medicines, by name. */
const STARTER_MEDS = STARTER.tool.find(([g]) => g === 'MEDICINE')![1].flat().map((x) => x.toLowerCase())

/** The senses the starter items belong to, by kind and name. Everything else starts without one. */
const STARTER_SENSE: Record<Kind, Partial<Record<SenseName, string[]>>> = {
  scan: {
    Sound: ['Loud', 'Background noise'], Light: ['Too bright', 'Too dim', 'Visual clutter'], Smell: ['Odors'],
    Touch: ['Hot', 'Cold', 'Humid', 'Dry air', 'Clothing', 'Furniture texture', 'Numb', 'Itchy', 'Tingling'],
    Motion: ['Need to move', 'Need to be still'], Body: ['Need to curl up', 'Muscle tension', 'Pressure'],
    Inside: ['Breathing', 'Heartbeat', 'Pain', 'Hungry', 'Thirsty', 'Bathroom', 'Sleepy', 'Fatigued', 'Buzzy'],
  },
  trigger: { Light: ['Bright light'], Sound: ['Loud noise'], Smell: ['Strong smell'] },
  symptom: { Light: ['Light sensitive'], Sound: ['Sound sensitive'], Smell: ['Smell sensitive'], Motion: ['Dizzy'], Body: ['Tense muscles'], Inside: ['Nausea', 'No appetite', 'Tired'] },
  tool: { Light: ['Dark room', 'Sunglasses'], Sound: ['Headphones', 'Earplugs', 'Quiet room'], Touch: ['Cold pack', 'Heat pack'], Body: ['Stretch', 'Gentle movement'] },
}
/** The item with its starter sense, if its name has one and it isn't set already. */
function withSense(x: Item): Item {
  if (x.sense) return x
  const hit = Object.entries(STARTER_SENSE[x.kind]).find(([, names]) => names.some((n) => norm(n) === norm(x.name)))
  return hit ? { ...x, sense: hit[0] as SenseName } : x
}

/** Where things from the older app go when they don't match a starter item. */
export const OTHER = 'OTHER'

export const norm = (s: string) => s.trim().toLowerCase()

/** A piece this long is part of a sentence, not a name. */
const LONG = 6
const sentencePiece = (t: string) => t.trim().split(/\s+/).length > LONG || /[.!?]\s*$/.test(t)

const unlike = (t: string, i: number, xs: string[]) => !!t && xs.findIndex((x) => norm(x) === norm(t)) === i
/** One thing on each line. A semicolon is part of a name. Blanks and repeats are left out. */
export const splitLines = (text: string): string[] => text.split('\n').map((t) => t.trim()).filter(unlike)

/**
 * Several things typed at once, split at semicolons: "Cats; Dust; Pollen" is three. Blanks and repeats are left out. A
 * sentence that has a semicolon in it stays whole, and with more than one line, each line is one thing.
 */
export const splitList = (text: string): string[] =>
  text.trim().includes('\n') ? splitLines(text) : (text.split(';').some(sentencePiece) ? [text] : text.split(';')).map((t) => t.trim()).filter(unlike)

export function starterItems(): Item[] {
  const out: Item[] = []
  for (const kind of KINDS)
    for (const [group, subs] of STARTER[kind])
      subs.forEach((names, i) => names.forEach((name) => out.push(withSense({ id: newId(), kind, name, group, sub: String(i) }))))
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
  return blocks(r.items.filter((x) => x.kind === kind && x.group === group)).map((b) => b.items)
}

/** One stripe: items that belong together, with the subgroup's name when the person made one. */
export interface Block { subgroup?: string; items: Item[] }

/**
 * Items (all in one group) split into stripes in list order: unnamed stripes first, as before,
 * then the person's own subgroups, each one stripe with its name.
 */
export function blocks(items: Item[]): Block[] {
  const plain = new Map<string, Item[]>(), named = new Map<string, Item[]>()
  for (const x of items) {
    const m = x.subgroup ? named : plain, k = x.subgroup ?? x.sub ?? 'mine'
    m.set(k, [...(m.get(k) ?? []), x])
  }
  return [...[...plain.values()].map((items) => ({ items })), ...[...named].map(([subgroup, items]) => ({ subgroup, items }))]
}

/** The subgroups the person has made in a group, in list order. */
export const subgroupsOf = (r: Redesign, kind: Kind, group: string): string[] =>
  [...new Set(r.items.flatMap((x) => (x.kind === kind && x.group === group && x.subgroup ? [x.subgroup] : [])))]

/** Renames a subgroup everywhere in its group. An empty name takes the subgroup away; its items stay in the group. */
export function renameSubgroup(r: Redesign, kind: Kind, group: string, from: string, to: string): Redesign {
  const name = to.trim()
  return {
    ...r, items: r.items.map((x) => x.kind !== kind || x.group !== group || x.subgroup !== from ? x
      : name ? { ...x, subgroup: name } : { ...x, subgroup: undefined, sub: 'mine' }),
  }
}

/** Puts one group's items back into the list in a new order, in the places they had. */
function reorderGroup(r: Redesign, kind: Kind, group: string, next: Item[]): Redesign {
  let i = 0
  return { ...r, items: r.items.map((x) => (x.kind === kind && x.group === group ? next[i++] : x)) }
}

/** Moves a whole subgroup, with everything in it, to another group. A subgroup there with the same name joins it. */
export function moveSubgroup(r: Redesign, kind: Kind, group: string, name: string, to: string): Redesign {
  if (to === group) return r
  return { ...r, items: r.items.map((x) => (x.kind === kind && x.group === group && x.subgroup === name ? { ...x, group: to } : x)) }
}

/** Moves a subgroup up or down past its neighbour, like a word in Word Help. */
export function shiftSubgroup(r: Redesign, kind: Kind, group: string, name: string, by: -1 | 1): Redesign {
  const bs = blocks(r.items.filter((x) => x.kind === kind && x.group === group))
  const i = bs.findIndex((b) => b.subgroup === name), j = i + by
  if (i < 0 || j < 0 || j >= bs.length || !bs[j].subgroup) return r
  ;[bs[i], bs[j]] = [bs[j], bs[i]]
  return reorderGroup(r, kind, group, bs.flatMap((b) => b.items))
}

/** Moves an item up or down among the others in its stripe. */
export function shiftItem(r: Redesign, id: string, by: -1 | 1): Redesign {
  const x = r.items.find((y) => y.id === id)
  if (!x) return r
  const bs = blocks(r.items.filter((y) => y.kind === x.kind && y.group === x.group))
  const b = bs.find((y) => y.items.includes(x))!
  const i = b.items.indexOf(x), j = i + by
  if (j < 0 || j >= b.items.length) return r
  ;[b.items[i], b.items[j]] = [b.items[j], b.items[i]]
  return reorderGroup(r, x.kind, x.group, bs.flatMap((y) => y.items))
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

export function addItem(r: Redesign, kind: Kind, name: string, group: string, subgroup?: string): [Redesign, Item] {
  const have = r.items.find((x) => x.kind === kind && norm(x.name) === norm(name))
  if (have) return [r, have]
  const item: Item = { id: newId(), kind, name: name.trim(), group, sub: 'mine', ...(subgroup?.trim() ? { subgroup: subgroup.trim() } : {}) }
  return [{ ...r, items: [...r.items, item] }, item]
}

/** The tool that opens a page elsewhere in the app, made the first time it's picked. */
export function linkTool(r: Redesign, name: string, link: AppLink, group = IN_APP): [Redesign, Item] {
  const have = r.items.find((x) => x.kind === 'tool' && sameLink(x.link, link))
  if (have) return [r, have]
  const item: Item = { id: newId(), kind: 'tool', name: name.trim(), group, sub: 'app', link }
  return [{ ...r, items: [...r.items, item] }, item]
}

/** Renames or moves an item. Moving to another group leaves its subgroup behind unless a new one is given. */
export function editItem(r: Redesign, id: string, change: Partial<Pick<Item, 'name' | 'group' | 'subgroup'>>): Redesign {
  const was = r.items.find((x) => x.id === id)
  const next = { ...r, items: r.items.map((x) => {
    if (x.id !== id) return x
    const moved = (change.group !== undefined && change.group !== x.group) || ('subgroup' in change && change.subgroup !== x.subgroup)
    const y: Item = { ...x, ...change, ...(moved ? { sub: 'mine', subgroup: change.subgroup?.trim() || undefined } : {}) }
    if (!y.subgroup) delete y.subgroup
    return y
  }) }
  return was ? carryFeelTools(next, was, next.items.find((x) => x.id === id)!) : next
}

/** Deletes an item and its links. Past events keep a note of the name so they still read right. */
export function removeItem(r: Redesign, id: string): Redesign {
  const gone = r.items.find((x) => x.id === id)
  if (!gone) return r
  const used = eventsWith(r, id).length || eventsWith({ ...r, events: r.drafts ?? [] }, id).length
  return {
    ...r,
    ...(used ? { gone: { ...r.gone, [id]: gone.name } } : {}),
    ...(used && isMedicine(gone) ? { goneMeds: { ...r.goneMeds, [id]: r.pats.filter((p) => p.tools.includes(id)).map((p) => p.id) } } : {}),
    items: r.items.filter((x) => x.id !== id).map((x) => (x.forSymptoms?.includes(id) ? { ...x, forSymptoms: x.forSymptoms.filter((y) => y !== id) } : x)),
    pats: r.pats.map((p) => ({ ...p, triggers: p.triggers.filter((x) => x !== id), symptoms: p.symptoms.filter((x) => x !== id), tools: p.tools.filter((x) => x !== id) })),
    events: r.events,
    ...(r.feelingNotes ? {
      feelingNotes: Object.fromEntries(Object.entries(r.feelingNotes).map(([k, n]) => [k, {
        ...n, ...Object.fromEntries((['bodyItems', 'from', 'tools'] as const).flatMap((f) => (n[f] ? [[f, n[f].filter((x) => x !== id)]] : []))),
      }])),
    } : {}),
  }
}

/** Medicine on the Tools page: anything in a group called Medicine, Medicines, Medication or Meds. */
export const isMedicine = (x?: Item) => x?.kind === 'tool' && /\bmed(s|icines?|ications?)\b/i.test(x.group)
/**
 * Whether an id in past logs is, or was, medicine. One deleted before that was written down counts when it was logged with
 * a dose (only medicine has one) or has a starter medicine's name.
 */
export function wasMedicine(r: Redesign, id: string): boolean {
  const live = r.items.find((x) => x.id === id)
  if (live) return isMedicine(live)
  const name = r.gone?.[id]
  if (!name) return false
  return !!r.goneMeds?.[id] || STARTER_MEDS.includes(norm(name)) || r.events.some((e) => e.tools.some((t) => t.id === id && !!t.dose))
}

/** Changes the tags on journal entries, each tag once. Gives r as it is when there's no journal. */
function retag(r: Redesign, change: (t: JTag) => JTag): Redesign {
  if (!r.journal) return r
  return {
    ...r, journal: r.journal.map((e) => {
      const tags: JTag[] = []
      for (const t of e.tags.map(change)) {
        const i = tags.findIndex((x) => x.kind === t.kind && x.id === t.id)
        if (i < 0) tags.push(t); else if (t.word && !tags[i].word) tags[i] = t
      }
      return { ...e, tags }
    }),
  }
}

/**
 * A symptom named like a feeling (Anxious) has that feeling's tools. When it stops being that feeling (renamed, merged or
 * given a sense), the tools are tagged for the symptom itself, so it doesn't lose them. The feeling keeps them too.
 */
function carryFeelTools(r: Redesign, before: Item, after: Item): Redesign {
  const k = symptomFeel(before)
  if (!k || symptomFeel(after) === k) return r
  const ids = r.feelingNotes?.[k]?.tools ?? []
  return !ids.length ? r : { ...r, items: r.items.map((x) => (ids.includes(x.id) ? { ...x, forSymptoms: [...new Set([...(x.forSymptoms ?? []), after.id])] } : x)) }
}

const SEV: (Severity | undefined)[] = [undefined, 'mild', 'moderate', 'severe']
const EFF: (Effect | undefined)[] = [undefined, 'worse', 'none', 'little', 'some', 'lot']

/**
 * Merges other into the item with this id: everywhere other was used (patterns, logs, feelings, Sensory) now uses this
 * item, and other is gone. If one log had both, the worse severity and the better help are kept. Taking other's name
 * also takes its group.
 */
export function mergeItems(r: Redesign, id: string, other: string, name: string): Redesign {
  const a = r.items.find((x) => x.id === id), b = r.items.find((x) => x.id === other)
  if (!a || !b || a === b || a.kind !== b.kind || !name.trim()) return r
  const ids = (xs: string[]) => [...new Set(xs.map((x) => (x === other ? id : x)))]
  const one = <T extends { id: string }>(xs: T[], join: (x: T, y: T) => T): T[] => {
    const out: T[] = []
    for (const x of xs.map((y) => (y.id === other ? { ...y, id } : y))) {
      const i = out.findIndex((y) => y.id === x.id)
      if (i < 0) out.push(x); else out[i] = join(out[i], x)
    }
    return out
  }
  const most = <T,>(order: T[], x: T, y: T) => (order.indexOf(x) >= order.indexOf(y) ? x : y)
  const place = norm(name) === norm(b.name) && norm(name) !== norm(a.name) ? { group: b.group, sub: b.sub, subgroup: b.subgroup } : {}
  const forSymptoms = [...new Set([...(a.forSymptoms ?? []), ...(b.forSymptoms ?? [])])]
  const merged: Item = { ...a, ...place, name: name.trim(), sense: a.sense ?? b.sense, link: a.link ?? b.link, ...(forSymptoms.length ? { forSymptoms } : {}) }
  const inLog = (e: Ev): Ev => ({
    ...withScan(e, scanOf(e).map((m) => (m.id === other ? { ...m, id } : m))), triggers: ids(e.triggers),
    symptoms: one(e.symptoms, (x, y) => ({ ...x, sev: most(SEV, x.sev, y.sev) })),
    tools: one(e.tools, (x, y) => ({ ...x, eff: most(EFF, x.eff, y.eff) })),
  })
  const out = retag({
    ...r,
    items: r.items.filter((x) => x.id !== other).map((x) => (x.id === id ? merged : x.forSymptoms?.includes(other) ? { ...x, forSymptoms: ids(x.forSymptoms) } : x)),
    pats: r.pats.map((p) => {
      const tools = ids(p.tools)
      return {
        ...p, triggers: ids(p.triggers), symptoms: ids(p.symptoms), tools,
        ...(p.nohelp ? { nohelp: ids(p.nohelp).filter((x) => x !== id || !tools.includes(id)) } : {}),
      }
    }),
    events: r.events.map(inLog),
    ...(r.drafts ? { drafts: r.drafts.map(inLog) } : {}),
    ...(r.feelingNotes ? {
      feelingNotes: Object.fromEntries(Object.entries(r.feelingNotes).map(([k, n]) => [k, {
        ...n, ...Object.fromEntries((['bodyItems', 'from', 'tools'] as const).flatMap((f) => (n[f] ? [[f, ids(n[f])]] : []))),
      }])),
    } : {}),
    ...(r.sensory ? {
      sensory: { ...r.sensory, items: r.sensory.items.map((x) => ({ ...x, ...(x.trigger === other ? { trigger: id } : {}), ...(x.tool === other ? { tool: id } : {}) })) },
    } : {}),
  }, (t) => (t.kind === 'sym' && t.id === other ? { ...t, id } : t))
  return carryFeelTools(carryFeelTools(out, b, merged), a, merged)
}

/** What an item can be merged with: the same kind of thing, but not two pages of the app. */
export const mergeable = (r: Redesign, item: Item) => r.items.filter((x) => x.kind === item.kind && x.id !== item.id && !(x.link && item.link))

export function setSense(r: Redesign, id: string, sense?: SenseName): Redesign {
  const was = r.items.find((x) => x.id === id)
  const next = { ...r, items: r.items.map((x) => (x.id === id ? { ...x, sense } : x)) }
  return was ? carryFeelTools(next, was, { ...was, sense }) : next
}

/**
 * The trigger for something Sensory avoids, or the tool for something it seeks: made (or matched by name) the first
 * time, marked on the Sensory entry, and given that sense.
 */
export function senseItem(r: Redesign, s: Sensory, x: SenseEntry): [Redesign, Item] {
  const kind = x.side === 'avoid' ? 'trigger' as const : 'tool' as const
  const have = r.items.find((i) => i.id === x[kind] && i.kind === kind) ?? r.items.find((i) => i.kind === kind && norm(i.name) === norm(x.name))
  const item: Item = have ? { ...have, sense: have.sense ?? x.sense }
    : { id: newId(), kind, name: x.name, group: kind === 'trigger' ? 'ENVIRONMENT' : 'SENSORY', sub: 'sensory', sense: x.sense }
  return [{
    ...r, items: have ? r.items.map((i) => (i.id === item.id ? item : i)) : [...r.items, item],
    sensory: { ...s, items: s.items.map((y) => (y.id === x.id ? { ...y, [kind]: item.id } : y)) },
  }, item]
}

/** How many of this month's events each sense came up in, through what was noticed, the triggers and the symptoms. */
export function sensesThisMonth(r: Redesign, now = new Date()): Partial<Record<SenseName, number>> {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const sense = new Map(r.items.flatMap((x) => (x.sense ? [[x.id, x.sense] as const] : [])))
  const out: Partial<Record<SenseName, number>> = {}
  for (const e of r.events) {
    if (e.at < from) continue
    const seen = new Set([...e.scan, ...e.triggers, ...e.symptoms.map((s) => s.id)].map((id) => sense.get(id)))
    for (const s of seen) if (s) out[s] = (out[s] ?? 0) + 1
  }
  return out
}

// ---------- feelings ----------

/** One feeling word, as saved in links and logs. A core feeling's own key is core:core. */
export const feelKey = (core: string, word: string) => `${core}:${word}`
export const feelOf = (key: string) => { const i = key.indexOf(':'); return { core: key.slice(0, i), word: key.slice(i + 1) } }
export const feelWord = (key: string) => feelOf(key).word
export const feelColor = (key: string) => WHEEL.find((w) => w.core === feelOf(key).core)?.color ?? '#8C5A4A'
export const feelNames = (keys: string[] = []) => keys.map(feelWord).join(', ')

/** The feelings an item is linked to: what a trigger can lead to, what a tool is for, what a body sign can mean. */
export const feelsOf = (r: Redesign, item: Item): string[] =>
  Object.entries(r.feelingNotes ?? {}).filter(([, n]) => [n.bodyItems, n.from, n.tools].some((ids) => ids?.includes(item.id))).map(([k]) => k)

const FEEL_FIELD = { scan: 'bodyItems', trigger: 'from', tool: 'tools' } as const
/** Links an item to a feeling, or takes that back. field says where when it isn't the usual place for its kind. */
export function setFeel(r: Redesign, key: string, item: Item, on: boolean, field?: 'bodyItems' | 'from' | 'tools'): Redesign {
  if (item.kind === 'symptom') return r
  const n = r.feelingNotes?.[key] ?? {}
  const f = field ?? FEEL_FIELD[item.kind]
  const without = (ids?: string[]) => ids?.filter((x) => x !== item.id)
  const next: FeelingNote = on ? { ...n, [f]: [...(without(n[f]) ?? []), item.id] }
    : field ? { ...n, [f]: without(n[f]) }
      : { ...n, bodyItems: without(n.bodyItems), from: without(n.from), tools: without(n.tools) }
  return { ...r, feelingNotes: { ...r.feelingNotes, [key]: next } }
}

/** A symptom that is also a word on the wheel (Anxious) is that feeling, unless it's about the body (Tired). */
export const symptomFeel = (item: Item) => (item.kind === 'symptom' && !item.sense ? feelNamed(item.name) : undefined)

/** The symptoms a tool is a tool for (ones named like a feeling are in feelsOf instead). */
export const symptomsFor = (r: Redesign, tool: Item): Item[] =>
  (tool.forSymptoms ?? []).map((id) => r.items.find((x) => x.id === id)).filter((x): x is Item => !!x)

/**
 * Tags a tool for a symptom, or takes that back. A symptom named like a feeling is tagged as that feeling, so the
 * same word is one tag wherever it's picked.
 */
export function setForSymptom(r: Redesign, tool: Item, sym: Item, on: boolean): Redesign {
  const k = symptomFeel(sym)
  if (k && on) return setFeel(r, k, tool, true, 'tools')
  // taken back from both places it can be tagged
  if (k) r = setFeel(r, k, tool, false, 'tools')
  return {
    ...r, items: r.items.map((x) => {
      if (x.id !== tool.id) return x
      const rest = (x.forSymptoms ?? []).filter((y) => y !== sym.id)
      const next = on ? [...rest, sym.id] : rest
      const y: Item = { ...x, forSymptoms: next }
      if (!next.length) delete y.forSymptoms
      return y
    }),
  }
}

/** The tools for a symptom: tagged for it, or for the feeling of the same name. */
export function toolsForSymptom(r: Redesign, sym: Item): Item[] {
  const k = symptomFeel(sym)
  const ids = k ? r.feelingNotes?.[k]?.tools ?? [] : []
  return r.items.filter((x) => x.kind === 'tool' && (x.forSymptoms?.includes(sym.id) || ids.includes(x.id)))
}

/** Names of everything an item is linked to: patterns first, then symptoms, then feelings. */
export const linkNames = (r: Redesign, item: Item) =>
  [...patsOf(r, item).map((p) => p.name), ...symptomsFor(r, item).map((x) => x.name), ...feelsOf(r, item).map(feelWord)].join(', ')

/**
 * Events a feeling was part of. A symptom with the same name (Anxious) counts, so it never has to be logged twice;
 * one that belongs to a sense (Tired, Inside) is about the body, so it doesn't.
 */
export function eventsFelt(r: Redesign, key: string): Ev[] {
  const same = r.items.filter((x) => x.kind === 'symptom' && !x.sense && norm(x.name) === norm(feelWord(key))).map((x) => x.id)
  return r.events.filter((e) => e.felt?.includes(key) || e.then?.includes(key) || e.symptoms.some((s) => same.includes(s.id)))
}

/** The feeling with the same name as a symptom, if the wheel has one. */
export const feelNamed = (name: string): string | undefined => {
  const hits = WHEEL.flatMap((w) => [w.core, ...w.cols.flat()].filter((x) => norm(x) === norm(name)).map((x) => feelKey(w.core, x)))
  return hits[0]
}

/** Every logged feeling, newest first: ones added on their own, ones in events (ev is that event's id) and ones tagged in the Journal (entry). */
export function feltLog(r: Redesign): { id: string; at: string; key: string; ev?: string; entry?: string }[] {
  // An event made from a journal entry has the entry's time: the same feeling in both is one.
  const inEvents = new Set(r.events.flatMap((e) => [...(e.felt ?? []), ...(e.then ?? [])].map((key) => `${e.at}|${key}`)))
  return [
    ...(r.journal ?? []).flatMap((e) => e.tags.filter((t) => t.kind === 'feel' && !inEvents.has(`${e.at}|${t.id}`)).map((t) => ({ id: `j:${e.id}${t.id}`, at: e.at, key: t.id, entry: e.id }))),
    ...(r.feelings ?? []).map((x) => ({ id: x.id, at: x.at, key: feelKey(x.core, x.word) })),
    ...r.events.flatMap((e) => [...new Set([...(e.felt ?? []), ...(e.then ?? [])])].map((key) => ({ id: `${e.id}${key}`, at: e.at, key, ev: e.id }))),
  ].sort((a, b) => b.at.localeCompare(a.at))
}

/** Feelings used before, most recent first, so they can be picked without going through the wheel. */
export const usedFeelings = (r: Redesign, max = 8) =>
  [...new Set([...feltLog(r).map((x) => x.key), ...r.pats.flatMap((p) => p.feelings ?? [])])].slice(0, max)

/** Feelings that go with what's in an event already: what its body signs can mean and its triggers can lead to. */
export const likelyFeelings = (r: Redesign, e: Ev) =>
  [...new Set([...e.scan, ...e.triggers].flatMap((id) => { const x = r.items.find((i) => i.id === id); return x ? feelsOf(r, x) : [] }))]

export function addPat(r: Redesign, name: string): [Redesign, Pat] {
  const pat: Pat = { id: newId(), name: name.trim(), triggers: [], symptoms: [], tools: [] }
  return [{ ...r, pats: [...r.pats, pat] }, pat]
}

export const renamePat = (r: Redesign, id: string, name: string): Redesign => ({ ...r, pats: r.pats.map((p) => p.id === id ? { ...p, name: name.trim() } : p) })

/** Merges the other pattern into the one with this id: its triggers, symptoms, feelings, tools and events all move over. */
export function mergePats(r: Redesign, id: string, other: string, name: string): Redesign {
  const a = r.pats.find((p) => p.id === id), b = r.pats.find((p) => p.id === other)
  if (!a || !b || a === b || !name.trim()) return r
  const both = (x: string[] = [], y: string[] = []) => [...new Set([...x, ...y])]
  const tools = both(a.tools, b.tools)
  const merged: Pat = {
    ...a, name: name.trim(), tools, triggers: both(a.triggers, b.triggers), symptoms: both(a.symptoms, b.symptoms),
    // A tool that helps with either one helps with the merged pattern.
    ...(a.nohelp || b.nohelp ? { nohelp: both(a.nohelp, b.nohelp).filter((x) => !tools.includes(x)) } : {}),
    ...(a.feelings || b.feelings ? { feelings: both(a.feelings, b.feelings) } : {}),
  }
  const move = (e: Ev) => (e.pat === other ? { ...e, pat: id } : e)
  return retag({
    ...r, pats: r.pats.filter((p) => p.id !== other).map((p) => (p.id === id ? merged : p)),
    events: r.events.map(move), ...(r.drafts ? { drafts: r.drafts.map(move) } : {}),
    ...(r.goneMeds ? { goneMeds: Object.fromEntries(Object.entries(r.goneMeds).map(([k, ps]) => [k, [...new Set(ps.map((p) => (p === other ? id : p)))]])) } : {}),
  }, (t) => (t.kind === 'pat' && t.id === other ? { ...t, id } : t))
}

/** Links one of My values to a feeling, or takes that back. */
export const setValueFeel = (r: Redesign, name: string, key: string, on: boolean): Redesign => !r.values ? r : {
  ...r, values: { ...r.values, mine: r.values.mine.map((m) => (m.name !== name ? m : { ...m, feelings: [...(m.feelings ?? []).filter((k) => k !== key), ...(on ? [key] : [])] })) },
}

/** Removing a pattern keeps its events; they move to "Not sure yet". */
export function removePat(r: Redesign, id: string): Redesign {
  const without = (e: Ev): Ev => { if (e.pat !== id) return e; const { pat: _, ...rest } = e; return rest }
  return {
    ...r, pats: r.pats.filter((p) => p.id !== id), events: r.events.map(without), ...(r.drafts ? { drafts: r.drafts.map(without) } : {}),
    ...(r.journal ? { journal: r.journal.map((e) => ({ ...e, tags: e.tags.filter((t) => !(t.kind === 'pat' && t.id === id)) })) } : {}),
  }
}

export const sortEvents = (es: Ev[]) => [...es].sort((a, b) => b.at.localeCompare(a.at))

/** Lets go of an unfinished log. */
export function dropDraft(r: Redesign, id: string): Redesign {
  if (!r.drafts?.some((x) => x.id === id)) return r
  const { drafts, ...rest } = r
  const left = drafts!.filter((x) => x.id !== id)
  return left.length ? { ...rest, drafts: left } : rest
}
/** Keeps an unfinished log as it is now. */
export const keepDraft = (r: Redesign, e: Ev): Redesign => ({ ...r, drafts: [e, ...(r.drafts ?? []).filter((x) => x.id !== e.id)] })

export const saveEvent = (r: Redesign, e: Ev): Redesign => dropDraft({ ...r, events: sortEvents([...r.events.filter((x) => x.id !== e.id), e]) }, e.id)
export const removeEvent = (r: Redesign, id: string): Redesign => dropDraft({ ...r, events: r.events.filter((x) => x.id !== id) }, id)

/** How much has been logged (events, journal entries, nights, feelings and bleeding days) and the day of the newest one. */
export function whatsLogged(d: Data2): { n: number; newest?: string } {
  const at = loggedAt(d)
  return { n: at.length, newest: at.reduce<string | undefined>((a, b) => (!a || b > a ? b : a), undefined) }
}
/** When each thing was logged, on every page that logs. */
function loggedAt(d: Data2): string[] {
  const r = d.redesign
  return r ? [...r.events.map((e) => e.at), ...(r.journal ?? []).map((e) => e.at), ...(r.nights ?? []).map((n) => n.date), ...(r.bleed ?? []).map((b) => b.day), ...(r.feelings ?? []).map((f) => f.at)]
    : d.entries.map((e) => e.at)
}
/** How many things are in Things I Love. */
export const lovedCount = (d: Pick<Data, 'favorites'>) => (d.favorites ?? []).reduce((n, l) => n + l.items.length + (l.groups ?? []).reduce((m, g) => m + g.items.length, 0), 0)
/** Everything a backup would be missed for: what's logged, Things I Love, and what the person added to their lists. */
export function kept(d: Data2): number {
  const r = d.redesign
  return loggedAt(d).length + lovedCount(d)
    + (r ? r.items.filter((x) => x.sub === 'mine').length + (r.sensory?.items.length ?? 0) + (r.values?.mine.length ?? 0) + (r.practice?.exs.length ?? 0) : 0)
}
/** The data as it is once a backup file is saved: when, and how much it held. */
export const withBackup = (d: Data2, at = new Date()): Data2 => ({ ...backedUp(d, at), backupHad: kept(d) })
/**
 * How many things were added since the last backup (or ever, with none yet). It goes by how much there is now, so a log
 * filled in later for an earlier day counts too.
 */
export function newSinceBackup(d: Data2): number {
  const dated = loggedAt(d).filter((at) => !d.lastBackup || at > d.lastBackup).length
  return Math.max(dated, d.lastBackup && d.backupHad === undefined ? 0 : kept(d) - (d.lastBackup ? d.backupHad! : 0))
}
/** Time for a backup: 20 or more of them. */
export const backupIsDue = (d: Data2) => newSinceBackup(d) >= 20

export const newEvent = (pre: Partial<Ev> = {}): Ev => ({ id: newId(), at: new Date().toISOString(), scan: [], triggers: [], symptoms: [], tools: [], ...pre })

/** Events in the last 30 days for a pattern ("4 this month"). */
export function countThisMonth(r: Redesign, patId: string, now = new Date()) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  return r.events.filter((e) => e.pat === patId && e.at >= from).length
}

/** The events an item shows up in, newest first. */
export const eventsWith = (r: Redesign, id: string) =>
  r.events.filter((e) => e.scan.includes(id) || e.triggers.includes(id) || e.symptoms.some((s) => s.id === id) || e.tools.some((t) => t.id === id))

/** Before this hour, a log still belongs to the day before: nobody has slept yet. */
const NEW_DAY = 5
/** The day whose night came before a log: until about 5 in the morning, that's the day before. */
export function wokeDay(at: string): string {
  const d = new Date(at)
  if (d.getHours() < NEW_DAY) d.setDate(d.getDate() - 1)
  return d.toLocaleDateString('en-CA')
}
/** Days with a poor night behind them. */
export const poorDays = (r: Redesign) => new Set((r.nights ?? []).filter((n) => n.quality === 'poorly').map((n) => n.date))

/** The Slept poorly trigger to offer on a log: the night before it was logged as poor, and it isn't on the log yet. */
export function poorSleepOffer(r: Redesign, e: Ev): Item | undefined {
  if (!poorDays(r).has(wokeDay(e.at))) return undefined
  const poor = r.items.find((x) => x.kind === 'trigger' && norm(x.name) === 'slept poorly')
  return poor && !e.triggers.includes(poor.id) ? poor : undefined
}

const HELPED: Effect[] = ['little', 'some', 'lot']
export const helped = (e?: Effect) => !!e && HELPED.includes(e)

/**
 * A tool that didn't help: every time it was rated it made things worse or had no effect (or a pattern lists it
 * as not helping), it never helped, and no pattern counts it as a tool. These stay off the Tools pages.
 */
export function didntHelp(r: Redesign, id: string): boolean {
  if (r.pats.some((p) => p.tools.includes(id))) return false
  if (Object.values(r.feelingNotes ?? {}).some((n) => n.tools?.includes(id) || n.from?.includes(id))) return false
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

/** For items saved before senses existed: starter names and things ticked on Sensory get their sense. */
function fixSenses(_: Data, r: Redesign): Redesign {
  const from = new Map((r.sensory?.items ?? []).flatMap((x) => [x.trigger, x.tool].flatMap((id) => (id ? [[id, x.sense] as const] : []))))
  return { ...r, items: r.items.map((x) => withSense(x.sense || !from.has(x.id) ? x : { ...x, sense: from.get(x.id) })) }
}

/** "Log it" on a feeling used to save only a note, "Felt frustrated". Those become the feeling itself. */
function fixFelt(_: Data, r: Redesign): Redesign {
  return {
    ...r, events: r.events.map((e) => {
      const m = /^Felt (.+)$/.exec(e.note ?? '')
      const key = m && feelNamed(m[1])
      return key && !e.felt ? { ...e, felt: [key], note: undefined } : e
    }),
  }
}

type ExampleTool = string | [name: string, link: AppLink]
/** Example patterns a new app starts with (Stellyn, 2026-12-23). Each can be changed or deleted like any other. */
export const EXAMPLE_PATS: { name: string; triggers: string[]; symptoms: string[]; tools: ExampleTool[]; cycle?: boolean; /** Tools the person typed in and said are medicine. */ meds?: string[] }[] = [
  {
    name: 'Migraines',
    triggers: ['Slept poorly', 'Skipped meal', 'Dehydrated', 'Stress', 'Bright light', 'Strong smell', 'Weather change', 'Alcohol'],
    symptoms: ['Headache', 'Aura', 'Light sensitive', 'Sound sensitive', 'Nausea', 'Dizzy'],
    tools: ['Dark room', 'Quiet room', 'Pain reliever', 'Cold pack', 'Water', 'Lie down'],
  },
  {
    name: 'Asthma',
    triggers: ['Pollen', 'Dust', 'Smoke', 'Cold air', 'Exercise', 'Getting sick', 'Strong smell'],
    symptoms: ['Wheezing', 'Short of breath', 'Tight chest', 'Coughing'],
    tools: ['Rescue inhaler', 'Sit upright', 'Slow breathing', 'Daily medicine'],
  },
  {
    name: 'Psoriasis',
    triggers: ['Stress', 'Getting sick', 'Skin injury', 'Weather change', 'Missed medicine', 'Alcohol'],
    symptoms: ['Skin flare', 'Itchy skin', 'Dry skin'],
    tools: ['Moisturizer', 'Daily medicine', 'Cold pack'],
  },
  {
    name: 'Arthritis',
    triggers: ['Weather change', 'Stress', 'Getting sick', 'Missed medicine', 'Slept poorly'],
    symptoms: ['Joint pain', 'Stiff joints', 'Swollen joints', 'Tired'],
    tools: ['Heat pack', 'Cold pack', 'Gentle movement', 'Pain reliever', 'Daily medicine', 'Take a break'],
  },
  {
    name: 'Rosacea',
    triggers: ['Sun', 'Alcohol', 'Hot drinks', 'Spicy food', 'Stress', 'Weather change', 'Exercise'],
    symptoms: ['Flushing', 'Skin flare'],
    tools: ['Sunscreen', 'Cold pack', 'Moisturizer', 'Daily medicine'],
  },
  {
    name: 'Acne',
    triggers: ['Stress', 'Period', 'Slept poorly', 'Sugar', 'New skin product'],
    symptoms: ['Breakout'],
    tools: ['Gentle face wash', 'Moisturizer', 'Daily medicine'],
  },
  {
    name: 'Reflux',
    triggers: ['Big meal', 'Ate late', 'Spicy food', 'Caffeine', 'Alcohol', 'Stress'],
    symptoms: ['Heartburn', 'Sour taste', 'Nausea', 'Coughing'],
    tools: ['Antacid', 'Sit upright', 'Water', 'Daily medicine'],
  },
  {
    name: 'Allergies',
    triggers: ['Pollen', 'Dust', 'Pets', 'Strong smell'],
    symptoms: ['Sneezing', 'Runny nose', 'Itchy eyes', 'Coughing'],
    tools: ['Allergy medicine', 'Water'],
  },
  {
    name: 'Eczema',
    triggers: ['Cold air', 'Weather change', 'Stress', 'New skin product', 'Slept poorly'],
    symptoms: ['Itchy skin', 'Dry skin', 'Skin flare'],
    tools: ['Moisturizer', 'Cold pack', 'Daily medicine'],
  },
  {
    name: 'IBS',
    triggers: ['Stress', 'Big meal', 'Skipped meal', 'Caffeine', 'Alcohol', 'Spicy food', 'Period'],
    symptoms: ['Stomach pain', 'Bloating', 'Nausea'],
    tools: ['Heat pack', 'Water', 'Lie down', 'Daily medicine'],
  },
  {
    name: 'Back pain',
    triggers: ['Sitting a long time', 'Lifting', 'Slept poorly', 'Stress', 'Exercise'],
    symptoms: ['Back pain', 'Tense muscles'],
    tools: ['Heat pack', 'Stretch', 'Gentle movement', 'Pain reliever', 'Lie down'],
  },
  {
    name: 'Anxiety',
    triggers: ['Stress', 'Caffeine', 'Too many tasks', 'Conflict', 'Slept poorly', 'Social event'],
    symptoms: ['Anxious', 'Racing thoughts', 'Shaky', 'Tense muscles', 'Short of breath'],
    tools: ['Slow breathing', 'Take a break', 'Alone time', 'Gentle movement', ['Breathe', { name: 'stimFull', id: 'breathe' }]],
  },
  {
    name: 'Autistic shutdown',
    triggers: ['Too many tasks', 'Social event', 'Plans changed', 'Loud noise', 'Crowds', 'Busy day', 'Masking', 'Conflict'],
    symptoms: ['Shutdown', 'Overload', 'Hard to talk', 'Foggy', 'Tired'],
    tools: ['Quiet room', 'Headphones', 'Alone time', 'Lie down', ['Word Help', { name: 'words' }], ['Deep brown', { name: 'sound', id: 'noise' }]],
  },
  {
    // Only bleeding days get marked; the page works out what comes before and after (2026-12-25).
    name: 'Period', cycle: true,
    triggers: [],
    symptoms: ['Cramps', 'Bloating', 'Tired', 'Headache', 'Low mood', 'Irritable', 'Cravings', 'Sore breasts', 'Breakout'],
    tools: ['Heat pack', 'Pain reliever', 'Lie down', 'Gentle movement'],
  },
]

/** The group a starter name belongs to, so an example item missing from older data lands where a new app has it. */
function starterGroup(kind: Kind, name: string): string {
  for (const [group, subs] of STARTER[kind]) if (subs.some((xs) => xs.some((x) => norm(x) === norm(name)))) return group
  return OTHER
}

/** Adds the example patterns (or only the ones named), making any item they need that isn't there yet. */
export function withExamples(r: Redesign, only?: string[]): Redesign {
  if (!only && (r.pats.length || r.events.length)) return r
  for (const ex of EXAMPLE_PATS) {
    if (only && (!only.includes(ex.name) || r.pats.some((p) => norm(p.name) === norm(ex.name)))) continue
    r = addExample(r, ex)
  }
  return r
}

export type Example = (typeof EXAMPLE_PATS)[number]
export const toolName = (t: ExampleTool) => (typeof t === 'string' ? t : t[0])

/** Adds one example pattern as given (the first visit passes only the parts the person confirmed). */
export function addExample(r: Redesign, ex: Example): Redesign {
  const ids = (kind: LinkKind, names: string[]) => names.map((n) => { const [r2, x] = addItem(r, kind, n, starterGroup(kind, n)); r = r2; return x.id })
  const triggers = ids('trigger', ex.triggers), symptoms = ids('symptom', ex.symptoms)
  const tools = ex.tools.map((t) => {
    const [r2, x] = typeof t === 'string' ? addItem(r, 'tool', t, ex.meds?.includes(t) ? 'MEDICINE' : starterGroup('tool', t)) : linkTool(r, t[0], t[1])
    r = r2
    return x.id
  })
  return { ...r, pats: [...r.pats, { id: newId(), name: ex.name, triggers, symptoms, tools, ...(ex.cycle ? { cycle: true } : {}) }] }
}

/** One-time fixes, in order. */
const FIXES: [string, (d: Data, r: Redesign) => Redesign][] = [
  ['nohelp', fixNoHelp], ['senses', fixSenses], ['felt', fixFelt], ['examples', (_d, r) => newApp(r)], ['activities', (_d, r) => fixActivities(r)],
  ['favItems', (d, r) => favTagsToItems(r, d.favorites ?? [])], ['teeth', (_d, r) => (r.routines ? { ...r, routines: morningTeeth(r.routines) } : r)],
]

// ---------- single favorites as tools ----------

/** The link for one thing in a Favorites list. */
export const favLink = (list: string, item: string): AppLink => ({ name: 'favorite', id: list, item })

/** After a favorite is renamed: its tool keeps its tags under the new name. */
export const renameFavTool = (r: Redesign, list: string, from: string, to: string): Redesign =>
  from === to ? r : {
    ...r, items: r.items.map((x) => (x.kind === 'tool' && sameLink(x.link, favLink(list, from)) ? { ...x, name: to, link: favLink(list, to) } : x)),
  }

/** After a page elsewhere in the app is deleted (a routine, an exercise, a saved melody): the tool that opened it goes too. */
export const dropLinked = (r: Redesign, link: AppLink): Redesign =>
  r.items.filter((x) => x.kind === 'tool' && sameLink(x.link, link)).reduce((acc, x) => removeItem(acc, x.id), r)

/** After a favorite (or, with no item, a whole list) is deleted: its tools go too. */
export function dropFavTools(r: Redesign, list: string, item?: string): Redesign {
  const gone = r.items.filter((x) => x.kind === 'tool' && x.link?.name === 'favorite' && x.link.id === list && (item === undefined || x.link.item === item))
  return gone.reduce((acc, x) => removeItem(acc, x.id), r)
}

/**
 * Favorites used to be tagged a whole list at a time (Books is for Migraine); now each thing in a list is tagged on its
 * own (Stellyn, 2026-12-23). A list's tags are copied to every thing in it so none are lost, and the list's own tool
 * goes unless a logged event used it. An empty list keeps its tool, since there's nothing to copy to.
 */
export function favTagsToItems(r: Redesign, lists: { id: string; items: string[]; groups?: { items: string[] }[] }[]): Redesign {
  let out = r
  for (const old of r.items.filter((x) => x.kind === 'tool' && x.link?.name === 'favorite' && !x.link.item)) {
    const list = lists.find((l) => l.id === old.link!.id)
    const names = list ? [...list.items, ...(list.groups ?? []).flatMap((g) => g.items)] : []
    if (!names.length) continue
    const pats = out.pats.filter((p) => p.tools.includes(old.id)).map((p) => p.id)
    const feels = Object.entries(out.feelingNotes ?? {}).filter(([, n]) => n.tools?.includes(old.id)).map(([k]) => k)
    for (const name of names) {
      const [r2, t] = linkTool(out, name, favLink(list!.id, name))
      out = pats.reduce((acc, p) => setLink(acc, p, t, true), r2)
      out = feels.reduce((acc, k) => setFeel(acc, k, t, true, 'tools'), out)
      if (old.forSymptoms?.length) out = { ...out, items: out.items.map((x) => (x.id === t.id ? { ...x, forSymptoms: [...new Set([...(x.forSymptoms ?? []), ...old.forSymptoms!])] } : x)) }
    }
    const used = out.events.some((e) => e.tools.some((x) => x.id === old.id))
    if (!used) out = removeItem(out, old.id)
    else {
      // kept for its past events, but no longer tagged: the tags are on the things in the list now
      out = pats.reduce((acc, p) => setLink(acc, p, old, false), out)
      out = feels.reduce((acc, k) => setFeel(acc, k, old, false), out)
    }
  }
  return out
}

/**
 * Gives an app made before Activities existed the new group: the starter Exercise, Lifting and Sitting a long time move
 * there (unless the person moved them), and the other starter activities are added where no trigger has that name yet.
 */
export function fixActivities(r: Redesign): Redesign {
  const was = ['Exercise', 'Lifting', 'Sitting a long time'].map(norm)
  const subOf = (name: string) => String(ACTIVITY_SUBS.findIndex((xs) => xs.some((x) => norm(x) === norm(name))))
  const items = r.items.map((x) => x.kind === 'trigger' && x.group === "HOW I'VE BEEN" && x.sub !== 'mine' && !x.subgroup && was.includes(norm(x.name))
    ? { ...x, group: ACTIVITIES, sub: subOf(x.name) } : x)
  for (const name of ACTIVITY_SUBS.flat())
    if (!was.includes(norm(name)) && !items.some((x) => x.kind === 'trigger' && norm(x.name) === norm(name)))
      items.push({ id: newId(), kind: 'trigger', name, group: ACTIVITIES, sub: subOf(name) })
  return { ...r, items }
}

/** A brand-new app starts on the first-visit questions, which pick its example patterns. */
const newApp = (r: Redesign): Redesign => (r.pats.length || r.events.length ? r : { ...r, onboard: { step: 0, day: '' } })

/** Word Help's I feel group, which holds the Feelings Wheel. */
export const feelGroup = (cats: WordCategory[] = []) => cats.find((c) => c.id === 'feel') ?? cats.find((c) => /feel/i.test(c.name))

/** The wheel took the place of the starting I feel words (Stellyn, 2026-12-22). Words the person added stay, under it. */
const WHEEL_WORDS = ['overwhelmed', 'anxious', 'tired', 'sad', 'angry', 'ok']
function wheelInWords(d: Data2): Data2 {
  const g = feelGroup(d.words)
  if (!g) return d
  return { ...d, words: d.words!.map((c) => (c === g ? { ...c, words: c.words.filter((w) => !WHEEL_WORDS.includes(norm(w.text))) } : c)) }
}

/** Adds the four phrases to the end of Quick, once. Ones that are there already aren't added again, and a deleted Quick stays deleted. */
function phrasesInQuick(d: Data2): Data2 {
  const plain = (t: string) => norm(t).replace(/[^a-z0-9 ]/g, '')
  const g = d.words?.find((c) => c.id === 'quick') ?? d.words?.find((c) => norm(c.name) === 'quick')
  if (!g) return d
  const add = QUICK_PHRASES.filter((t) => !g.words.some((w) => plain(w.text) === plain(t))).map((text) => ({ id: newId(), text, glyph: '' }))
  return add.length ? { ...d, words: d.words!.map((c) => (c === g ? { ...c, words: [...c.words, ...add] } : c)) } : d
}

export function withRedesign(d: Data2): Data2 & { redesign: Redesign } {
  // Data moved in just now already has its didn't-help tools sorted out.
  let r = d.redesign ?? { ...migrate(d), fixes: ['nohelp'] }
  for (const [id, fix] of FIXES) if (!r.fixes?.includes(id)) r = { ...fix(d, r), fixes: [...(r.fixes ?? []), id] }
  if (!r.fixes?.includes('wheel')) { d = wheelInWords(d); r = { ...r, fixes: [...(r.fixes ?? []), 'wheel'] } }
  if (!r.fixes?.includes('phrases')) { d = phrasesInQuick(d); r = { ...r, fixes: [...(r.fixes ?? []), 'phrases'] } }
  const out = (r === d.redesign ? d : { ...d, redesign: r }) as Data2 & { redesign: Redesign }
  // A backup from before the count was kept: it held all but what was logged since.
  return out.lastBackup && out.backupHad === undefined ? { ...out, backupHad: kept(out) - newSinceBackup(out) } : out
}
