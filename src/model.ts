export type Severity = 'mild' | 'moderate' | 'severe'
export type Effect = 'worse' | 'none' | 'little' | 'some' | 'lot'

export const SEVERITIES: Severity[] = ['mild', 'moderate', 'severe']
export const EFFECTS: { value: Effect; label: string; pattern: string }[] = [
  { value: 'worse', label: 'made it worse', pattern: 'makes it worse' },
  { value: 'none', label: 'no effect', pattern: 'has no effect' },
  { value: 'little', label: 'helped a little', pattern: 'helps a little' },
  { value: 'some', label: 'helped some', pattern: 'helps some' },
  { value: 'lot', label: 'helped a lot', pattern: 'helps a lot' },
]
export const effectLabel = (e: Effect) => EFFECTS.find((x) => x.value === e)!.label
/** Present-tense wording for a noted pattern: "compression gloves help some". */
export const effectPattern = (e: Effect) => EFFECTS.find((x) => x.value === e)!.pattern

export interface Tracker {
  id: string
  name: string
  icon: string
  /** A good thing: log the context and what it led to, with no "what did you try?". */
  good?: boolean
  /** The chips offered when logging, in the person's order. Left out until they edit the words. */
  words?: Starters
  /** Removed from Home; its events and patterns are kept. */
  archived?: boolean
  /** Older place for a Help now plan; moved into Data.plans when loaded. */
  plan?: string[]
}

/** Severity wording: symptoms are mild/moderate/severe; good things are a little/some/a lot. */
export const severityLabel = (s: Severity, good?: boolean) =>
  good ? ({ mild: 'a little', moderate: 'some', severe: 'a lot' } as const)[s] : s

export interface SymptomLog {
  name: string
  /** Left out until the person picks one, so a rushed log never claims "mild". */
  severity?: Severity
}

export interface TriedLog {
  name: string
  /** Left out until rated, such as a step checked off in Help now. */
  effect?: Effect
}

export interface Entry {
  id: string
  trackerId: string
  at: string // ISO timestamp
  triggers: string[]
  symptoms: SymptomLog[]
  tried: TriedLog[]
  /** Older single note; still shown on the Events list. */
  note?: string
  /** Free-text notes, one per section of the log. */
  notes?: Notes
  /** Saved by Help now and not filled in yet. */
  unfinished?: boolean
  example?: boolean
}

export type NoteSection = 'symptoms' | 'triggers' | 'tried'
export type Notes = Partial<Record<NoteSection, string>>

/** Trims notes and drops empty ones before saving. */
export function cleanNotes(e: Entry): Entry {
  const out: Notes = {}
  for (const [k, v] of Object.entries(e.notes ?? {}) as [NoteSection, string | undefined][]) {
    const t = v?.trim()
    if (t) out[k] = t
  }
  const { notes: _, ...rest } = e
  return Object.keys(out).length ? { ...rest, notes: out } : rest
}

/** A pattern the person noticed and wrote down. A support with an empty symptom helps the category as a whole. */
export type Pattern =
  | { id: string; trackerId: string; kind: 'trigger'; trigger: string; symptom: string; severity?: Severity; example?: boolean }
  | { id: string; trackerId: string; kind: 'support'; symptom: string; tried: string; effect: Effect; example?: boolean }

export interface Data {
  version: 1
  trackers: Tracker[]
  entries: Entry[]
  patterns: Pattern[]
  /** Likes, dislikes and added items on My Senses. */
  senses: SenseItem[]
  /** Lists on My Favorites: TV, music, movies, foods and any the person adds. */
  favorites: FavoriteList[]
  /** Help now tools (called plans in code), written ahead. A list can belong to a category or stand on its own. */
  plans?: Plan[]
  /** Home's two lists: what helps, and what causes trouble. Filled from older tools, patterns and senses once. */
  tools?: ListItem[]
  triggers?: ListItem[]
  listsMade?: boolean
  /** Set once the iPhone "Add to Home Screen" note is closed. */
  homeScreenNoteDone?: boolean
  /** When the last backup file was saved, and how many events there were then. */
  lastBackup?: string
  backupEvents?: number
  /** How much there was in all when it was saved (see kept in v2/data.ts), so what's added since can be counted. */
  backupHad?: number
  /** Suggested patterns the person said "Not this" to, by suggestionKey. */
  dismissed?: string[]
  /** Set once the first-time note about the examples is closed. */
  introDone?: boolean
  /** My Senses shows only likes when set. */
  hideDislikes?: boolean
  /** Set once the default good-things category has been offered, so removing it sticks. */
  goodAdded?: boolean
  /** Set once the Sensory example category has been offered. */
  sensoryAdded?: boolean
  /** Categories of words on My Word Support, each word with an optional glyph. */
  words?: WordCategory[]
  /** Set once Help has been moved to the top of My Word Support, so later reordering sticks. */
  helpFirst?: boolean
  /** Hides every glyph on My Word Support (the words keep theirs, so showing them again brings them back). */
  hideGlyphs?: boolean
  /** My Word Support hides the category names when you're picking words (they still show in Edit). */
  hideWordNames?: boolean
  /** My Word Support shows white tiles with a colored outline and black words, in one column. */
  outlineWords?: boolean
}

/** Steps written ahead for Help now, in order ("Take triptan", "Quiet dark room"). */
export interface Plan { id: string; name: string; steps: string[]; trackerId?: string }

/** A tool or a trigger on Home, optionally tagged with a sense (a SENSES id) and a category. */
export interface ListItem {
  id: string; name: string; sense?: string
  /** The categories it shows in on Home. None: it only lives on its list (and the sense profile). */
  cats?: string[]
  /** Its group inside a category, by category id, e.g. { migraine: 'Reduce noise' }. */
  groups?: Record<string, string>
  /** Older single category (v0.16.0); moved into cats on load. */
  trackerId?: string
}
export type ListKind = 'tools' | 'triggers'

export type SensePref = 'like' | 'dislike'
/** One thing in a sense list that the person marked or added. Untouched starter items aren't stored. */
export interface SenseItem { sense: string; group: string; name: string; pref?: SensePref; mine?: boolean; /** A starter item the person deleted. */ hidden?: boolean }

export interface Sense { id: string; name: string; icon: string; groups: { name: string; items: string[] }[] }

/** The senses on My Senses, each with groups of things to like or dislike. A group with no name shows no heading. */
export const SENSES: Sense[] = [
  { id: 'sight', name: 'Sight', icon: 'eye', groups: [
    { name: 'Light', items: ['Daylight', 'Dim Light', 'Bright Light', 'Overhead Lights', 'Colored Lights', 'Candlelight', 'Warm Light', 'Cool Light'] },
    { name: 'Look of a Space', items: ['Tidy and Sparse', 'Calm Colors', 'Bold Colors', 'Busy Patterns', 'Plain Colors', 'Everything in View'] },
  ] },
  { id: 'sound', name: 'Sound', icon: 'ear', groups: [
    { name: '', items: ['Quiet', 'Background Chatter', 'Music While I Stim', 'White or Brown Noise', 'Loud and Lively', 'TV in the Background', 'Sudden Noises', 'Echoes'] },
  ] },
  { id: 'touch', name: 'Touch', icon: 'hand', groups: [
    { name: 'Skin', items: ['Light Touch', 'Firm Pressure', 'Not Being Touched', 'Fidgets', 'Petting an Animal', 'Massage', 'Warm Shower or Bath', 'Soft Textures', 'Smooth Textures', 'Rough Textures'] },
    { name: 'Clothes', items: ['Snug Fit', 'Loose Fit', 'No Tags or Seams', 'Breathable Fabric', 'Layers'] },
    { name: 'Temperature', items: ['Cool', 'Warm', 'A Breeze or Fan', 'Heated Blanket', 'Cooling Blanket', 'Neither Hot nor Cold'] },
  ] },
  { id: 'taste', name: 'Taste', icon: 'mouth', groups: [
    { name: '', items: ['Gum', 'Ice', 'Crunchy Snacks', 'Spicy Food', 'Fizzy Drinks', 'Warm Drinks', 'Smooth Foods', 'Mixed Textures'] },
  ] },
  { id: 'smell', name: 'Smell', icon: 'nose', groups: [
    { name: '', items: ['Faint Scents', 'Essential Oils', 'Clean or Fresh Smells', 'Baking Smells', 'Earthy or Herbal Smells', 'Smells Tied to Good Memories', 'Perfume', 'Cleaning Products'] },
  ] },
  { id: 'balance', name: 'Balance and Movement', icon: 'balance', groups: [
    { name: '', items: ['Jumping or Bouncing', 'Stimming', 'Rocking or Swaying', 'Swinging', 'Riding a Bike', 'Keeping Still', 'Spinning'] },
  ] },
  { id: 'body', name: 'Body Position', icon: 'body', groups: [
    { name: '', items: ['Pressure', 'Weight on Me', 'Weighted Blanket', 'No Pressure', 'Lifting Heavy Things', 'Pushing or Pulling'] },
  ] },
  { id: 'inside', name: 'Inside My Body', icon: 'stomach', groups: [
    { name: '', items: ['Feeling Full', 'A Little Hungry', 'Butterflies in My Stomach', 'Heart Pounding After Exercise', 'Slow, Deep Breaths', 'A Good Stretch', 'Tired Muscles', 'Feeling Sleepy', 'Warm Inside After a Hot Drink', 'Cold Water When Thirsty'] },
  ] },
]

/** Inside My Body starter items from before they were reworded; liked or disliked ones become your own. */
const OLD_INSIDE = ['Noticing Hunger', 'Noticing Thirst', 'Noticing I Need the Bathroom', 'Feeling My Heartbeat', 'Feeling Tired']

const sameItem = (a: SenseItem, b: { sense: string; group: string; name: string }) =>
  a.sense === b.sense && a.group === b.group && a.name.toLowerCase() === b.name.toLowerCase()

/** Everything in one group of a sense: the starter items, then the person's own. */
export function senseGroupItems(d: Data, sense: string, group: string, starters: string[]) {
  const here = d.senses.filter((x) => x.sense === sense && x.group === group)
  const hidden = (n: string) => here.some((x) => x.hidden && x.name.toLowerCase() === n.toLowerCase())
  const mine = here.filter((x) => x.mine && !starters.some((s) => s.toLowerCase() === x.name.toLowerCase()))
  return [...starters.filter((n) => !hidden(n)), ...mine.map((x) => x.name)]
}

export const prefOf = (d: Data, sense: string, group: string, name: string) =>
  d.senses.find((x) => sameItem(x, { sense, group, name }))?.pref

/** Sets or clears like/dislike on an item, keeping the person's own items even when cleared. */
export function setSensePref(d: Data, sense: string, group: string, name: string, pref?: SensePref): Data {
  const cur = d.senses.find((x) => sameItem(x, { sense, group, name }))
  const rest = d.senses.filter((x) => x !== cur)
  const next: SenseItem = { sense, group, name: cur?.name ?? name, ...(pref ? { pref } : {}), ...(cur?.mine ? { mine: true } : {}) }
  return { ...d, senses: next.pref || next.mine ? [...rest, next] : rest }
}

export function addSenseItem(d: Data, sense: string, group: string, name: string): Data {
  const cur = d.senses.find((x) => sameItem(x, { sense, group, name }))
  if (cur?.hidden) return { ...d, senses: d.senses.filter((x) => x !== cur) }
  if (cur) return d
  return { ...d, senses: [...d.senses, { sense, group, name, mine: true }] }
}

/** Deletes an item: your own items go away; starter items are remembered as hidden. */
export function removeSenseItem(d: Data, sense: string, group: string, name: string, starter: boolean): Data {
  const rest = d.senses.filter((x) => !sameItem(x, { sense, group, name }))
  return { ...d, senses: starter ? [...rest, { sense, group, name, hidden: true }] : rest }
}

/** A subtitle inside a favorites list, with its own items. */
export interface FavoriteGroup { id: string; name: string; items: string[] }
/** A favorites list: items with no subtitle first, then any subtitled groups. */
export interface FavoriteList { id: string; name: string; icon: string; items: string[]; groups?: FavoriteGroup[] }

/** The lists My Favorites starts with, empty until the person fills them in. */
/** The lists older saves were given. A new app starts with none. */
export const defaultFavorites = (): FavoriteList[] => [
  { id: 'tv', name: 'TV', icon: 'tv', items: [] },
  { id: 'music', name: 'Music', icon: 'music', items: [] },
  { id: 'movies', name: 'Movies', icon: 'film', items: [] },
  { id: 'foods', name: 'Foods', icon: 'food', items: [] },
]

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const mapList = (d: Data, id: string, f: (l: FavoriteList) => FavoriteList): Data =>
  ({ ...d, favorites: d.favorites.map((l) => (l.id === id ? f(l) : l)) })
const swap = <T,>(xs: T[], i: number, by: -1 | 1) => {
  const j = i + by
  if (i < 0 || j < 0 || j >= xs.length) return xs
  const out = [...xs];
  [out[i], out[j]] = [out[j], out[i]]
  return out
}
/** Changes the items under one subtitle, or the ones with no subtitle when group is left out. */
const mapItems = (d: Data, id: string, group: string | undefined, f: (items: string[]) => string[]): Data =>
  mapList(d, id, (l) => group
    ? { ...l, groups: (l.groups ?? []).map((g) => (g.id === group ? { ...g, items: f(g.items) } : g)) }
    : { ...l, items: f(l.items) })

/** Kinds of list Favorites offers to start with. */
export const FAVORITE_KINDS = ['Books', 'Movies', 'TV shows', 'Museums', 'Cities', 'Restaurants', 'Plants', 'Memories']

/** Adds a new list, unless one already has that name. */
export function addFavoriteList(d: Data, name: string): Data {
  const n = name.trim()
  if (!n || d.favorites.some((l) => sameName(l.name, n))) return d
  return { ...d, favorites: [...d.favorites, { id: newId(), name: n, icon: 'star', items: [] }] }
}

export const removeFavoriteList = (d: Data, id: string): Data => ({ ...d, favorites: d.favorites.filter((l) => l.id !== id) })

/** Adds an item to the end of a list or subtitle, skipping one that's already there. */
export const addFavorite = (d: Data, id: string, name: string, group?: string): Data => mapItems(d, id, group, (items) => {
  const n = name.trim()
  return !n || items.some((x) => sameName(x, n)) ? items : [...items, n]
})

export const removeFavorite = (d: Data, id: string, name: string, group?: string): Data =>
  mapItems(d, id, group, (items) => items.filter((x) => x !== name))

/** Moves an item one place up (-1) or down (+1), so the list can be put in order. */
export const moveFavorite = (d: Data, id: string, name: string, by: -1 | 1, group?: string): Data =>
  mapItems(d, id, group, (items) => swap(items, items.indexOf(name), by))

/** Adds a subtitle to a list, unless it already has one with that name. */
export const addFavoriteGroup = (d: Data, id: string, name: string): Data => mapList(d, id, (l) => {
  const n = name.trim(), groups = l.groups ?? []
  return !n || groups.some((g) => sameName(g.name, n)) ? l : { ...l, groups: [...groups, { id: newId(), name: n, items: [] }] }
})

/** Renames a subtitle, unless the new name is empty or another subtitle has it. */
export const renameFavoriteGroup = (d: Data, id: string, group: string, name: string): Data => mapList(d, id, (l) => {
  const n = name.trim(), groups = l.groups ?? []
  if (!n || groups.some((g) => g.id !== group && sameName(g.name, n))) return l
  return { ...l, groups: groups.map((g) => (g.id === group ? { ...g, name: n } : g)) }
})

/** Moves an item to the end of another subtitle (or to no subtitle), without doubling it up there. */
export function moveFavoriteTo(d: Data, id: string, name: string, from: string | undefined, to: string | undefined): Data {
  if (from === to) return d
  return addFavorite(removeFavorite(d, id, name, from), id, name, to)
}

export const removeFavoriteGroup = (d: Data, id: string, group: string): Data =>
  mapList(d, id, (l) => ({ ...l, groups: (l.groups ?? []).filter((g) => g.id !== group) }))

export const moveFavoriteGroup = (d: Data, id: string, group: string, by: -1 | 1): Data =>
  mapList(d, id, (l) => ({ ...l, groups: swap(l.groups ?? [], (l.groups ?? []).findIndex((g) => g.id === group), by) }))

/** Takes one title out by its place, so its double (from an older version) stays. */
export const removeFavoriteAt = (d: Data, id: string, at: number, group?: string): Data => mapItems(d, id, group, (items) => items.filter((_, i) => i !== at))

/** Renames one title. Gives d back as it is when the name is empty or already there (the same title twice would share one tool). */
export const renameFavoriteAt = (d: Data, id: string, at: number, name: string, group?: string): Data => {
  const n = name.trim(), l = d.favorites.find((x) => x.id === id)
  const was = l && (group ? l.groups?.find((g) => g.id === group)?.items : l.items)?.[at]
  if (!n || was === undefined || was === n || (!sameName(was, n) && favoriteIn(d, id, n) !== null)) return d
  return mapItems(d, id, group, (items) => items.map((x, i) => (i === at ? n : x)))
}

/** Where a list already has a title: the subtitle's name, or the list's own when it's under none. null when it isn't there. */
export function favoriteIn(d: Data, id: string, name: string): string | null {
  const l = d.favorites.find((x) => x.id === id)
  if (!l) return null
  if (l.items.some((x) => sameName(x, name))) return l.name
  return l.groups?.find((g) => g.items.some((x) => sameName(x, name)))?.name ?? null
}

/** Takes a subtitle away and keeps its titles: they go to the end of the ones with no subtitle. */
export const ungroupFavorites = (d: Data, id: string, group: string): Data => {
  const g = d.favorites.find((l) => l.id === id)?.groups?.find((x) => x.id === group)
  return g ? removeFavoriteGroup(g.items.reduce((acc, x) => moveFavoriteTo(acc, id, x, group, undefined), d), id, group) : d
}

/** Everything in a list, subtitles included. */
export const favoriteCount = (l: FavoriteList) => l.items.length + (l.groups ?? []).reduce((n, g) => n + g.items.length, 0)

export const GOOD_TRACKER: Tracker = { id: 'good', name: 'Something Good', icon: 'sun', good: true }
/** Categories that used to ship by default; dropped from saved data if never used. */
const RETIRED_DEFAULTS = ['arthritis', 'ocd']

export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))

export const SENSORY_TRACKER: Tracker = { id: 'sensory', name: 'Sensory', icon: 'ear' }

export const defaultData = (): Data => ({
  version: 1,
  trackers: [
    { id: 'migraine', name: 'Migraine', icon: 'bolt' },
    { id: 'overwhelmed', name: 'Overwhelmed', icon: 'waves' },
    SENSORY_TRACKER,
    { id: 'unsure', name: 'Not Sure Yet', icon: 'question' },
    GOOD_TRACKER,
  ],
  goodAdded: true,
  sensoryAdded: true,
  entries: [],
  patterns: [],
  senses: [],
  // A new app starts with no lists: Favorites asks which kind to start (Stellyn, 2026-12-23).
  favorites: [],
  words: helpWords(),
  helpFirst: true,
  tools: [],
  triggers: [],
  listsMade: true,
})

export interface Starters { triggers: string[]; symptoms: string[]; tried: string[] }

/** Suggested chips for the built-in categories, offered until you've used your own. */
export const STARTERS: Record<string, Starters> = {
  migraine: {
    triggers: ['Poor Sleep', 'Bright Light', 'Skipped Meal', 'Stress'],
    symptoms: ['Headache', 'Light Sensitivity', 'Nausea'],
    tried: ['Dark Room', 'Water', 'Medication'],
  },
  overwhelmed: {
    triggers: ['Loud Noise', 'Crowds', 'Too Many Tasks'],
    symptoms: ['Racing Thoughts', 'Irritability', 'Shutdown'],
    tried: ['Headphones', 'Quiet Break', 'Leave'],
  },
  sensory: {
    triggers: ['Loud Noise', 'Bright Light', 'Scratchy Fabric', 'Strong Smell', 'Food Texture', 'Being Touched'],
    symptoms: ['Overload', 'Irritability', 'Headache', 'Shutdown', 'Need to Leave'],
    tried: ['Headphones', 'Sunglasses', 'Change Clothes', 'Quiet Room', 'Leave'],
  },
  good: {
    triggers: ['Music', 'Soft Fabric', 'Time with a Friend', 'Time Outside', 'Favorite Food', 'Quiet'],
    symptoms: ['Joy', 'Calm', 'Energy', 'Connection'],
    tried: [],
  },
}

/** The example categories offered on first run; "Remove them" takes away any you haven't used. */
const EXAMPLE_TRACKERS = ['migraine', 'overwhelmed', 'sensory']

export const hasExamples = (d: Data) => d.trackers.some((t) => EXAMPLE_TRACKERS.includes(t.id))

export function withoutExamples(d: Data): Data {
  const used = (id: string) => d.entries.some((e) => e.trackerId === id) || d.patterns.some((p) => p.trackerId === id)
  const trackers = d.trackers.filter((t) => !EXAMPLE_TRACKERS.includes(t.id) || used(t.id))
  return { ...d, trackers, introDone: true }
}

const norm = (s: string) => s.trim().toLowerCase()

/** Names used before for this tracker, most frequent first. */
export function vocabulary(data: Data, trackerId: string) {
  const count = (names: string[]) => {
    const m = new Map<string, { name: string; n: number }>()
    for (const name of names) {
      const k = norm(name)
      const cur = m.get(k)
      if (cur) cur.n++
      else m.set(k, { name, n: 1 })
    }
    return [...m.values()].sort((a, b) => b.n - a.n).map((x) => x.name)
  }
  const es = data.entries.filter((e) => e.trackerId === trackerId)
  return {
    triggers: count(es.flatMap((e) => e.triggers)),
    symptoms: count(es.flatMap((e) => e.symptoms.map((s) => s.name))),
    tried: count(es.flatMap((e) => e.tried.map((t) => t.name))),
    helped: helpedBefore(es),
  }
}

const HELPED: Effect[] = ['lot', 'some', 'little']

/** Everything that has helped before (a little or more), best first, then most often. */
function helpedBefore(es: Entry[]) {
  const m = new Map<string, { name: string; best: number; n: number }>()
  for (const t of es.flatMap((e) => e.tried)) {
    const rank = t.effect ? HELPED.indexOf(t.effect) : -1
    if (rank < 0) continue
    const k = norm(t.name)
    const cur = m.get(k) ?? { name: t.name, best: rank, n: 0 }
    cur.best = Math.min(cur.best, rank)
    cur.n++
    m.set(k, cur)
  }
  return [...m.values()].sort((a, b) => a.best - b.best || b.n - a.n).map((x) => x.name)
}

/** Events of the pattern's type that back it up: trigger and symptom together, or the thing tried for that symptom. */
export function evidence(data: Data, p: Pattern): Entry[] {
  const hasSym = (e: Entry) => !p.symptom || e.symptoms.some((s) => norm(s.name) === norm(p.symptom))
  return data.entries.filter((e) =>
    e.trackerId === p.trackerId && hasSym(e) &&
    (p.kind === 'trigger'
      ? e.triggers.some((t) => norm(t) === norm(p.trigger))
      : e.tried.some((t) => norm(t.name) === norm(p.tried))))
}

/** Basic shape check for imported backups. */
export function isData(x: unknown): x is Data {
  const d = x as Data
  return !!d && d.version === 1 && Array.isArray(d.trackers) && Array.isArray(d.entries)
}

/** Fills in fields added after the first release, so older saves and backups still load. */
export function upgrade(d: Data): Data {
  let out: Data = Array.isArray(d.patterns) ? d : { ...d, patterns: [] }
  if (!Array.isArray(out.senses)) out = { ...out, senses: [] }
  const oldInside = (x: SenseItem) => x.sense === 'inside' && OLD_INSIDE.some((n) => n.toLowerCase() === x.name.toLowerCase())
  if (out.senses.some((x) => oldInside(x) && !x.mine)) {
    out = { ...out, senses: out.senses.flatMap((x) => !oldInside(x) || x.mine ? [x] : x.pref ? [{ ...x, mine: true }] : []) }
  }
  if (out.trackers.some((t) => t.plan)) {
    const moved: Plan[] = out.trackers.filter((t) => t.plan?.length).map((t) => ({ id: newId(), name: t.name, steps: t.plan!, trackerId: t.id }))
    out = { ...out, plans: [...(out.plans ?? []), ...moved], trackers: out.trackers.map(({ plan: _, ...t }) => t) }
  }
  if (!Array.isArray(out.favorites)) out = { ...out, favorites: defaultFavorites() }
  if (!Array.isArray(out.words)) out = { ...out, words: helpWords() }
  if (!out.helpFirst) {
    const ws = out.words ?? []
    const help = ws.filter((c) => c.id === 'help')
    out = { ...out, helpFirst: true, words: [...help, ...ws.filter((c) => c.id !== 'help')] }
  }
  const used = (id: string) => out.entries.some((e) => e.trackerId === id) || out.patterns.some((p) => p.trackerId === id)
  const trackers = out.trackers.filter((t) => !RETIRED_DEFAULTS.includes(t.id) || used(t.id))
  if (trackers.length !== out.trackers.length) out = { ...out, trackers }
  if (out.entries.some((e) => e.example) || out.patterns.some((p) => p.example))
    out = { ...out, entries: out.entries.filter((e) => !e.example), patterns: out.patterns.filter((p) => !p.example) }
  if (!out.sensoryAdded) {
    const add = !out.introDone && !out.trackers.some((t) => t.id === SENSORY_TRACKER.id)
    const at = out.trackers.findIndex((t) => t.id === 'overwhelmed') + 1 || out.trackers.length
    const trackers = add ? [...out.trackers.slice(0, at), SENSORY_TRACKER, ...out.trackers.slice(at)] : out.trackers
    out = { ...out, sensoryAdded: true, trackers }
  }
  if (!out.listsMade) out = makeLists(out)
  out = moveItemCats(out)
  if (!out.goodAdded) {
    const hasGood = out.trackers.some((t) => t.good || t.id === GOOD_TRACKER.id)
    out = { ...out, goodAdded: true, trackers: hasGood ? out.trackers : [...out.trackers, GOOD_TRACKER] }
  }
  return out
}

/**
 * One word on My Word Support, with a Material Symbols glyph name ('' for none).
 * color is a WORD_COLORS name that overrides the category's; group starts a new cluster of tiles;
 * space starts a new row with a small gap above it; size is a WORD_SIZES name (left out for normal); fill colors the whole
 * tile in; even (on a group's first word) shares the row out evenly between that group's tiles. A line break in text is kept on the tile.
 */
export interface Word {
  id: string; text: string; glyph: string; color?: string; group?: boolean; space?: boolean; size?: string; fill?: boolean; even?: boolean
  /** The word this one sits inside, in the same category (Home > Sam). Words inside words can go as deep as you like. */
  parent?: string
}

/** Text sizes a word's tile can have, as a scale of the normal size. */
export const WORD_SIZES: Record<string, number> = { small: 0.85, big: 1.3, bigger: 1.6 }
/** A group of words, tinted with one of WORD_COLORS. */
export interface WordCategory { id: string; name: string; color: string; words: Word[] }

/** Category tints for My Word Support, in the order they're offered. */
export const WORD_COLORS: Record<string, string> = {
  copper: '#BD5538', peach: '#E16A4A', amber: '#ECA818', lime: '#B3B94B', olive: '#83853E', sage: '#6AA673', blue: '#73A7AE',
  plum: '#B94588', wine: '#75355B',
}

const W = (s: string): Word[] => s.split('|').map((x) => {
  const [text, glyph = ''] = x.split('~')
  return { id: newId(), text, glyph }
})

/** The starter board: words someone might need to say during a therapy session, grouped. */
export const defaultWords = (): WordCategory[] => [
  { id: 'help', name: 'Help', color: 'copper', words: W('Help~sos') },
  { id: 'answers', name: 'Answers', color: 'sage', words: W("Yes~thumb_up|No~thumb_down|I don't know~psychology_alt") },
  { id: 'numbers', name: 'Numbers', color: 'blue', words: W('0|1|2|3|4|5|6|7|8|9|10') },
  { id: 'change', name: 'Change', color: 'amber', words: W('Same~equal|Lower~arrow_downward|Higher~arrow_upward|Better~sentiment_satisfied|Worse~sentiment_dissatisfied') },
  { id: 'now', name: "Where I'm At", color: 'lime', words: W('Words stuck~voice_over_off|Listening~hearing|Still thinking~pending') },
  { id: 'communication', name: 'Communication', color: 'blue', words: W("Can't~block|Don't want to~back_hand|Too much~waves|Repeat~replay|Don't understand (say it a different way)~help|Need time~hourglass_empty") },
  { id: 'sound', name: 'Sound', color: 'peach', words: W("Too quiet (can't hear)~hearing_disabled|Background noise too loud~noise_aware") },
  { id: 'showing', name: "What's Showing Up", color: 'blue', words: W('Picture~image|Thought~psychology|Feeling~favorite|Body~accessibility_new|Sound~volume_up|Smell~air|Something new~auto_awesome|Nothing~radio_button_unchecked|Stuck~lock|Changed~autorenew|Gone~close|Blurry~blur_on|Different memory~swap_horiz') },
  { id: 'hard', name: 'Hard Feelings', color: 'plum', words: W('Angry~sentiment_extremely_dissatisfied|Sad~sentiment_sad|Lonely~heart_broken|Scared~sentiment_stressed|Ashamed~visibility_off|Guilty~gavel|Disgusted~do_not_touch|Overwhelmed~flood|Confused~question_mark|Unsafe~warning|Misunderstood~chat_error|Alone~person|Unimportant~low_priority|Ignored~notifications_off') },
  { id: 'good', name: 'Good Feelings', color: 'sage', words: W('Calm~sentiment_calm|Relief~spa|Safe~home|Understood~handshake|Supported~volunteer_activism|Important~star') },
  { id: 'sensations', name: 'Body Sensations', color: 'peach', words: W("Tight~compress|Heavy~weight|Hurts~healing|Numb~ac_unit|Tingly~bolt|Shaky~vibration|Dizzy/Spinning~cyclone|Sick/Nauseous~sick|Can't breathe~pulmonology|Bracing myself~shield") },
  { id: 'locations', name: 'Body Locations', color: 'amber', words: W('Head~face|Throat~record_voice_over|Chest~cardiology|Stomach~gastroenterology|Hands~front_hand|Legs~directions_walk|All over~accessibility') },
  { id: 'dissociation', name: 'Dissociation', color: 'lime', words: W('Foggy~foggy|Floating~cloud') },
]

/** Phrases for when talking is hard, from the review's AAC specialist; Stellyn said yes to all four (2026-12-30). */
export const QUICK_PHRASES = ["I can hear you, I can't talk right now", 'Yes or no questions please', 'Give me a minute', "That's not what I mean"]

/** Word Help's starting board (2026-12 redesign): Quick, 0 to 10, I need, I feel. */
export const helpWords = (): WordCategory[] => [
  { id: 'quick', name: 'Quick', color: 'plum', words: W(["Yes|No|I don't know|Wait|Stop|Help", ...QUICK_PHRASES].join('|')) },
  { id: 'numbers', name: '0 to 10', color: 'plum', words: W('0|1|2|3|4|5|6|7|8|9|10') },
  { id: 'need', name: 'I need', color: 'plum', words: W('Quiet|Space|Time|Water|A break|To leave') },
  { id: 'feel', name: 'I feel', color: 'plum', words: W('Overwhelmed|Anxious|Tired|Sad|Angry|OK') },
]

/**
 * One word for a template, written as `text` with optional marks after a `~`:
 * a WORD_COLORS name, `+` new group, `=` even widths, `#` filled. A backslash-n in text is a line break.
 */
const T = (spec: string): Word[] => spec.split('|').map((x) => {
  const [text, marks = ''] = x.split('~')
  const w: Word = { id: newId(), text: text.replace(/\\n/g, '\n'), glyph: '' }
  for (const m of marks.split(' ').filter(Boolean)) {
    if (m === '+') w.group = true
    else if (m === '=') w.even = true
    else if (m === '#') w.fill = true
    else if (WORD_COLORS[m]) w.color = m
  }
  return w
})

/** The simple board: outlined tiles, no glyphs, no category names, in tidy rows. */
export const simpleWords = (): WordCategory[] => [
  { id: 'scale', name: 'Numbers', color: 'plum', words: T('0|1|2|3|4|5|6~+ wine|7~wine|8~wine|9~wine|10~wine|Lower~+ = blue|Same~blue|Higher~blue') },
  { id: 'answers', name: 'Answers', color: 'lime', words: T("Yes|I don't know~amber|No~copper|Words stuck~+|Need Time") },
  { id: 'checkin', name: 'Check In', color: 'copper', words: T("Still OK~# olive|It's Too Much.\\nStop. Help.~#") },
  { id: 'hearing', name: 'Hearing', color: 'sage', words: T("Background Noise Too Loud~= blue|Didn't Hear,\\nRepeat?~+ =|Didn't Understand,\\nRephrase?") },
  { id: 'body', name: 'Body', color: 'blue', words: T("Can't breathe~=|Shaky~wine|Lump in Throat~+ =|Spinning~wine|Heart Racing~+ =|Foggy~wine|Nauseous~+ =|Floating~wine") },
  { id: 'left-out', name: 'Left Out', color: 'blue', words: T('Alone|Unimportant|Misunderstood~+|Ignored') },
  { id: 'feelings', name: 'Feelings', color: 'plum', words: T('Overwhelmed|Anxious~+ = amber|Sad~blue|Angry~copper') },
  { id: 'helps', name: 'What Helps', color: 'blue', words: T('Water|Electrolytes|Inhaler~+|Fresh Air|Weighted Blanket~+') },
]

/** Boards you can start My Word Support from. Starting from one replaces your words and sets how the board looks. */
export const WORD_TEMPLATES: { id: string; name: string; words: () => WordCategory[]; look: Pick<Data, 'hideGlyphs' | 'hideWordNames' | 'outlineWords'> }[] = [
  { id: 'starter', name: 'Starter words', words: defaultWords, look: { hideGlyphs: false, hideWordNames: false, outlineWords: false } },
  { id: 'simple', name: 'Simple board', words: simpleWords, look: { hideGlyphs: true, hideWordNames: true, outlineWords: true } },
]

/** Replaces the board with a template's words and look. */
export function applyWordTemplate(d: Data, id: string): Data {
  const t = WORD_TEMPLATES.find((x) => x.id === id)
  if (!t) return d
  const out: Data = { ...d, words: t.words() }
  for (const [k, v] of Object.entries(t.look) as [keyof typeof t.look, boolean][]) { if (v) out[k] = true; else delete out[k] }
  return out
}

/** Glyphs offered when editing a word: every starter glyph, then a few more. */
export const WORD_GLYPHS = [...new Set([
  ...defaultWords().flatMap((c) => c.words.map((w) => w.glyph)).filter(Boolean),
  'mood', 'sentiment_neutral', 'sentiment_content', 'sentiment_worried', 'self_improvement', 'mindfulness', 'self_care', 'neurology',
  'ear_sound', 'visibility', 'chat_bubble', 'check', 'schedule', 'pan_tool', 'emergency', 'thunderstorm', 'local_fire_department',
  'water_drop', 'extension', 'question_exchange', 'link_off', 'sync_problem', 'feedback', 'person_alert', 'comments_disabled', 'speaker_notes_off',
])]

const mapCats = (d: Data, f: (cs: WordCategory[]) => WordCategory[]): Data => ({ ...d, words: f(d.words ?? []) })
const mapCat = (d: Data, cat: string, f: (c: WordCategory) => WordCategory): Data =>
  mapCats(d, (cs) => cs.map((c) => (c.id === cat ? f(c) : c)))

/** Adds a word to the end of a category, or inside another word, skipping one that's already there. */
export const addWord = (d: Data, cat: string, text: string, parent?: string): Data => mapCat(d, cat, (c) => {
  const t = text.trim()
  const p = parent && c.words.some((w) => w.id === parent) ? parent : undefined
  return !t || c.words.some((w) => (w.parent ?? undefined) === p && sameName(w.text, t)) ? c
    : { ...c, words: [...c.words, { id: newId(), text: t, glyph: '', ...(p ? { parent: p } : {}) }] }
})

/** The word and every word inside it, however deep. */
export function wordAndInside(words: Word[], id: string): string[] {
  const out = [id]
  for (let i = 0; i < out.length; i++) for (const w of words) if (w.parent === out[i] && !out.includes(w.id)) out.push(w.id)
  return out
}

/** Puts a word inside another word of the same category, or back out (no parent). Never inside itself or a word inside it. */
export const setWordParent = (d: Data, cat: string, id: string, parent?: string): Data => mapCat(d, cat, (c) => {
  if (parent && (!c.words.some((w) => w.id === parent) || wordAndInside(c.words, id).includes(parent))) return c
  return { ...c, words: c.words.map((w) => {
    if (w.id !== id) return w
    const { parent: _old, ...rest } = w
    return parent ? { ...rest, parent } : rest
  }) }
})

/** Changes a word's text or glyph; an empty text keeps the old one. */
export const editWord = (d: Data, cat: string, id: string, text: string, glyph: string): Data => mapCat(d, cat, (c) => ({
  ...c, words: c.words.map((w) => (w.id === id ? { ...w, text: text.trim() || w.text, glyph } : w)),
}))

/** How a word sits among the others: its own color (or '' to match the category), a new group, a space above it, its text size ('' for normal), filled, even widths. */
export interface WordLook { color?: string; group?: boolean; space?: boolean; size?: string; fill?: boolean; even?: boolean }

/** Changes a word's color, group, space or size; leaving something out keeps it as it was. */
export const styleWord = (d: Data, cat: string, id: string, look: WordLook): Data => mapCat(d, cat, (c) => ({
  ...c, words: c.words.map((w) => {
    if (w.id !== id) return w
    const out: Word = { ...w }
    if (look.color !== undefined) { if (WORD_COLORS[look.color]) out.color = look.color; else delete out.color }
    if (look.group !== undefined) { if (look.group) out.group = true; else delete out.group }
    if (look.space !== undefined) { if (look.space) out.space = true; else delete out.space }
    if (look.size !== undefined) { if (WORD_SIZES[look.size]) out.size = look.size; else delete out.size }
    if (look.fill !== undefined) { if (look.fill) out.fill = true; else delete out.fill }
    if (look.even !== undefined) { if (look.even) out.even = true; else delete out.even }
    return out
  }),
}))

/** Splits a group's words into rows wherever a word has space above it. */
export function wordRows(words: Word[]): Word[][] {
  const out: Word[][] = []
  words.forEach((w, i) => { if (i === 0 || w.space) out.push([w]); else out[out.length - 1].push(w) })
  return out
}

/** Splits a category's words into its groups; the first word always starts the first group. */
export function wordGroups(words: Word[]): Word[][] {
  const out: Word[][] = []
  words.forEach((w, i) => { if (i === 0 || w.group) out.push([w]); else out[out.length - 1].push(w) })
  return out
}

/** Removes a word. Words inside it move up to where it was, so nothing else is lost. */
export const removeWord = (d: Data, cat: string, id: string): Data =>
  mapCat(d, cat, (c) => {
    const gone = c.words.find((w) => w.id === id)
    return { ...c, words: c.words.filter((w) => w.id !== id).map((w) => {
      if (w.parent !== id) return w
      const { parent: _old, ...rest } = w
      return gone?.parent ? { ...rest, parent: gone.parent } : rest
    }) }
  })

/** Moves a word one place earlier (-1) or later (+1) among the words next to it: those inside the same word, or on top. */
export const moveWordInside = (d: Data, cat: string, id: string, by: -1 | 1): Data => mapCat(d, cat, (c) => {
  const w = c.words.find((x) => x.id === id)
  if (!w) return c
  const sibs = c.words.filter((x) => (x.parent ?? '') === (w.parent ?? ''))
  const other = sibs[sibs.indexOf(w) + by]
  if (!other) return c
  const words = [...c.words], i = words.indexOf(w), j = words.indexOf(other);
  [words[i], words[j]] = [words[j], words[i]]
  return { ...c, words }
})

/** Moves a word one place earlier (-1) or later (+1) in its category. */
export const moveWord = (d: Data, cat: string, id: string, by: -1 | 1): Data =>
  mapCat(d, cat, (c) => ({ ...c, words: swap(c.words, c.words.findIndex((w) => w.id === id), by) }))

/** Moves a word to the end of another category. */
export function moveWordTo(d: Data, from: string, id: string, to: string): Data {
  const w = (d.words ?? []).find((c) => c.id === from)?.words.find((x) => x.id === id)
  if (!w || from === to || !(d.words ?? []).some((c) => c.id === to)) return d
  const { parent: _old, ...moved } = w
  return mapCat(removeWord(d, from, id), to, (c) => ({ ...c, words: [...c.words, moved] }))
}

/** Adds a category, unless one already has that name. */
export const addWordCategory = (d: Data, name: string): Data => mapCats(d, (cs) => {
  const n = name.trim()
  return !n || cs.some((c) => sameName(c.name, n)) ? cs : [...cs, { id: newId(), name: n, color: 'blue', words: [] }]
})

/** Renames a category, unless the new name is empty or another category has it. */
export const renameWordCategory = (d: Data, cat: string, name: string): Data => mapCats(d, (cs) => {
  const n = name.trim()
  if (!n || cs.some((c) => c.id !== cat && sameName(c.name, n))) return cs
  return cs.map((c) => (c.id === cat ? { ...c, name: n } : c))
})

export const recolorWordCategory = (d: Data, cat: string, color: string): Data =>
  WORD_COLORS[color] ? mapCat(d, cat, (c) => ({ ...c, color })) : d

export const moveWordCategory = (d: Data, cat: string, by: -1 | 1): Data =>
  mapCats(d, (cs) => swap(cs, cs.findIndex((c) => c.id === cat), by))

export const removeWordCategory = (d: Data, cat: string): Data => mapCats(d, (cs) => cs.filter((c) => c.id !== cat))

export type WordSection = keyof Starters

/** Every word a category offers in one section: the person's own list once edited, else past words then starters. */
export function trackerWords(d: Data, trackerId: string): Starters {
  const t = d.trackers.find((x) => x.id === trackerId)
  if (t?.words) return t.words
  const v = vocabulary(d, trackerId), st = STARTERS[trackerId]
  const merge = (mine: string[], extra: string[] = []) => {
    const out: string[] = []
    for (const n of [...mine, ...extra]) if (!out.some((x) => norm(x) === norm(n))) out.push(n)
    return out
  }
  return { triggers: merge(v.triggers, st?.triggers), symptoms: merge(v.symptoms, st?.symptoms), tried: merge([...v.helped, ...v.tried], st?.tried) }
}

const setWords = (d: Data, trackerId: string, section: WordSection, f: (ws: string[]) => string[]): Data => {
  const cur = trackerWords(d, trackerId)
  return { ...d, trackers: d.trackers.map((t) => (t.id === trackerId ? { ...t, words: { ...cur, [section]: f(cur[section]) } } : t)) }
}

export const addTrackerWord = (d: Data, trackerId: string, section: WordSection, name: string): Data => {
  const n = name.trim()
  return n ? setWords(d, trackerId, section, (ws) => (ws.some((w) => sameName(w, n)) ? ws : [...ws, n])) : d
}

/** Takes a word off the chips; events that used it keep it. */
export const removeTrackerWord = (d: Data, trackerId: string, section: WordSection, name: string): Data =>
  setWords(d, trackerId, section, (ws) => ws.filter((w) => w !== name))

export const moveTrackerWord = (d: Data, trackerId: string, section: WordSection, name: string, by: -1 | 1): Data =>
  setWords(d, trackerId, section, (ws) => swap(ws, ws.indexOf(name), by))

/** Rewords a chip, and the same word in this category's events and patterns. A new name that's already there merges the two. */
export function renameTrackerWord(d: Data, trackerId: string, section: WordSection, from: string, to: string): Data {
  const n = to.trim()
  if (!n || n === from) return d
  const is = (x: string) => sameName(x, from)
  const dedupe = <T,>(xs: T[], key: (x: T) => string) => xs.filter((x, i) => xs.findIndex((y) => sameName(key(y), key(x))) === i)
  const out = setWords(d, trackerId, section, (ws) => dedupe(ws.map((w) => (w === from ? n : w)), (w) => w))
  return {
    ...out,
    entries: out.entries.map((e) => {
      if (e.trackerId !== trackerId) return e
      if (section === 'triggers') return { ...e, triggers: dedupe(e.triggers.map((x) => (is(x) ? n : x)), (x) => x) }
      if (section === 'symptoms') return { ...e, symptoms: dedupe(e.symptoms.map((x) => (is(x.name) ? { ...x, name: n } : x)), (x) => x.name) }
      return { ...e, tried: dedupe(e.tried.map((x) => (is(x.name) ? { ...x, name: n } : x)), (x) => x.name) }
    }),
    patterns: out.patterns.map((p) => {
      if (p.trackerId !== trackerId) return p
      if (section === 'symptoms' && is(p.symptom)) return { ...p, symptom: n }
      if (section === 'triggers' && p.kind === 'trigger' && is(p.trigger)) return { ...p, trigger: n }
      if (section === 'tried' && p.kind === 'support' && is(p.tried)) return { ...p, tried: n }
      return p
    }),
  }
}

/** After saving an event, adds the new words it used to its category's edited word lists. Words the event already had stay off if removed. */
export function rememberWords(d: Data, e: Entry, before?: Entry): Data {
  const t = d.trackers.find((x) => x.id === e.trackerId)
  if (!t?.words) return d
  const had = before?.trackerId === e.trackerId ? before : undefined
  const fresh = (ns: string[], old: string[] = []) => ns.filter((n) => !old.some((o) => sameName(o, n)))
  let out = d
  for (const n of fresh(e.triggers, had?.triggers)) out = addTrackerWord(out, t.id, 'triggers', n)
  for (const n of fresh(e.symptoms.map((x) => x.name), had?.symptoms.map((x) => x.name))) out = addTrackerWord(out, t.id, 'symptoms', n)
  for (const n of fresh(e.tried.map((x) => x.name), had?.tried.map((x) => x.name))) out = addTrackerWord(out, t.id, 'tried', n)
  return out
}

/** Categories shown on Home and in pickers: everything not removed. */
export const activeTrackers = (d: Data) => d.trackers.filter((t) => !t.archived)

/** Removes a category from Home. One with events or patterns is kept out of sight so they stay; an unused one goes. */
export function removeTracker(d: Data, id: string): Data {
  const used = d.entries.some((e) => e.trackerId === id) || d.patterns.some((p) => p.trackerId === id)
  return { ...d, trackers: used ? d.trackers.map((t) => (t.id === id ? { ...t, archived: true } : t)) : d.trackers.filter((t) => t.id !== id) }
}

export const suggestionKey = (trackerId: string, trigger: string, symptom: string) => `${trackerId}|${norm(trigger)}|${norm(symptom)}`

export interface Suggestion { trackerId: string; trigger: string; symptom: string; count: number; ids: string[] }

/**
 * Trigger and symptom pairs that came up together in at least `min` events of a category, most often first.
 * Pairs already noted as a pattern, or turned down with "Not this", are left out. Nothing is saved until the person keeps one.
 */
export function suggestPatterns(d: Data, trackerId: string, min = 3): Suggestion[] {
  const m = new Map<string, Suggestion>()
  for (const e of d.entries) {
    if (e.trackerId !== trackerId) continue
    for (const t of new Set(e.triggers.map(norm))) for (const s of new Set(e.symptoms.map((x) => norm(x.name)))) {
      const k = suggestionKey(trackerId, t, s)
      const cur = m.get(k) ?? {
        trackerId, count: 0, ids: [],
        trigger: e.triggers.find((x) => norm(x) === t)!, symptom: e.symptoms.find((x) => norm(x.name) === s)!.name,
      }
      cur.count++
      cur.ids.push(e.id)
      m.set(k, cur)
    }
  }
  const noted = (x: Suggestion) => d.patterns.some((p) =>
    p.trackerId === trackerId && p.kind === 'trigger' && norm(p.trigger) === norm(x.trigger) && norm(p.symptom) === norm(x.symptom))
  const dismissed = new Set(d.dismissed ?? [])
  return [...m.entries()]
    .filter(([k, x]) => x.count >= min && !dismissed.has(k) && !noted(x))
    .map(([, x]) => x)
    .sort((a, b) => b.count - a.count)
}

/** Keeps a suggestion as a trigger pattern, with the severity it had most often. */
export function keepSuggestion(d: Data, x: Suggestion): Data {
  const sevs = d.entries.filter((e) => x.ids.includes(e.id))
    .flatMap((e) => e.symptoms.filter((s) => norm(s.name) === norm(x.symptom) && s.severity).map((s) => s.severity!))
  const severity = SEVERITIES.map((v) => [v, sevs.filter((s) => s === v).length] as const).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])[0]?.[0]
  const p: Pattern = { id: newId(), trackerId: x.trackerId, kind: 'trigger', trigger: x.trigger, symptom: x.symptom, ...(severity ? { severity } : {}) }
  return { ...d, patterns: [...d.patterns, p] }
}

export const dismissSuggestion = (d: Data, x: Suggestion): Data =>
  ({ ...d, dismissed: [...(d.dismissed ?? []), suggestionKey(x.trackerId, x.trigger, x.symptom)] })

/** A support the person already knows about for the whole category (the ★ while logging). */
export const knownSupport = (d: Data, trackerId: string, tried: string) =>
  d.patterns.find((p) => p.trackerId === trackerId && p.kind === 'support' && !p.symptom && norm(p.tried) === norm(tried))

/** Saves, or with `off` takes away, "I already know this helps" for something in a category. */
export function setKnownSupport(d: Data, trackerId: string, tried: string, effect: Effect = 'lot', off = false): Data {
  const cur = knownSupport(d, trackerId, tried)
  const rest = d.patterns.filter((p) => p !== cur)
  if (off) return { ...d, patterns: rest }
  const p: Pattern = cur && cur.kind === 'support' ? { ...cur, effect } : { id: newId(), trackerId, kind: 'support', symptom: '', tried: tried.trim(), effect }
  return { ...d, patterns: [...rest, p] }
}

/** Things that helped some or a lot in a category's events, with how many times, most often first. Noted supports come too. */
export function helpedCounts(d: Data, trackerId: string): { name: string; count: number }[] {
  const m = new Map<string, { name: string; count: number }>()
  for (const e of d.entries) {
    if (e.trackerId !== trackerId) continue
    for (const t of e.tried) {
      if (t.effect !== 'some' && t.effect !== 'lot') continue
      const cur = m.get(norm(t.name)) ?? { name: t.name, count: 0 }
      cur.count++
      m.set(norm(t.name), cur)
    }
  }
  for (const p of d.patterns) {
    if (p.trackerId !== trackerId || p.kind !== 'support' || (p.effect !== 'some' && p.effect !== 'lot')) continue
    if (!m.has(norm(p.tried))) m.set(norm(p.tried), { name: p.tried, count: 0 })
  }
  return [...m.values()].sort((a, b) => b.count - a.count)
}

/** The plan that belongs to a category, if it has one. */
export const planFor = (d: Data, trackerId: string) => (d.plans ?? []).find((p) => p.trackerId === trackerId)

/** Adds a new plan, with or without a category, and gives back its id. */
export function addPlan(d: Data, name: string, trackerId?: string): [Data, string] {
  const p: Plan = { id: newId(), name: name.trim() || 'My plan', steps: [], ...(trackerId ? { trackerId } : {}) }
  return [{ ...d, plans: [...(d.plans ?? []), p] }, p.id]
}

export const removePlan = (d: Data, id: string): Data => ({ ...d, plans: (d.plans ?? []).filter((p) => p.id !== id) })

const mapPlan = (d: Data, id: string, f: (p: Plan) => Plan): Data => ({ ...d, plans: (d.plans ?? []).map((p) => (p.id === id ? f(p) : p)) })

/** Renames a plan (an empty name keeps the old one), or moves it to a category ('' for none). */
export const editPlan = (d: Data, id: string, change: { name?: string; trackerId?: string }): Data => mapPlan(d, id, (p) => {
  const out: Plan = { ...p }
  if (change.name !== undefined && change.name.trim()) out.name = change.name.trim()
  if (change.trackerId !== undefined) { if (change.trackerId) out.trackerId = change.trackerId; else delete out.trackerId }
  return out
})

export const addPlanStep = (d: Data, id: string, step: string): Data => mapPlan(d, id, (p) => {
  const n = step.trim()
  return !n || p.steps.some((x) => sameName(x, n)) ? p : { ...p, steps: [...p.steps, n] }
})
export const removePlanStep = (d: Data, id: string, step: string): Data =>
  mapPlan(d, id, (p) => ({ ...p, steps: p.steps.filter((x) => x !== step) }))
export const movePlanStep = (d: Data, id: string, step: string, by: -1 | 1): Data =>
  mapPlan(d, id, (p) => ({ ...p, steps: swap(p.steps, p.steps.indexOf(step), by) }))

/** Help now: a time-stamped event, marked to finish later. */
export const helpNowEntry = (trackerId: string, at = new Date()): Entry =>
  ({ id: newId(), trackerId, at: at.toISOString(), triggers: [], symptoms: [], tried: [], unfinished: true })

/** Checks or unchecks a plan step on a Help now event; checked steps are tried, not rated yet. */
export function toggleStep(e: Entry, step: string): Entry {
  const on = e.tried.some((t) => sameName(t.name, step))
  return { ...e, tried: on ? e.tried.filter((t) => !sameName(t.name, step)) : [...e.tried, { name: step }] }
}

/** How many events a category has. */
export const eventCount = (d: Data, trackerId: string) => d.entries.filter((e) => e.trackerId === trackerId).length

/** Events not yet filled in after Help now. */
export const unfinishedCount = (d: Data) => d.entries.filter((e) => e.unfinished).length

/** Things to offer in Help now for a category with no tools written: what has helped, then its "What did you try?" words. */
export function helpNowOptions(d: Data, trackerId: string): string[] {
  const out: string[] = []
  for (const n of [...helpedCounts(d, trackerId).map((h) => h.name), ...trackerWords(d, trackerId).tried]) if (!out.some((x) => norm(x) === norm(n))) out.push(n)
  return out
}

export interface SupportSuggestion { trackerId: string; tried: string; count: number; effect: Effect }

const supportKey = (trackerId: string, tried: string) => `${trackerId}|support|${norm(tried)}`

/**
 * Things that helped some or a lot in at least `min` events of a category, most often first.
 * Anything already noted as a support, or turned down with "Not this", is left out. Nothing is saved until kept.
 */
export function suggestSupports(d: Data, trackerId: string, min = 3): SupportSuggestion[] {
  const m = new Map<string, { tried: string; effects: Effect[] }>()
  for (const e of d.entries) {
    if (e.trackerId !== trackerId) continue
    for (const t of e.tried) {
      if (t.effect !== 'some' && t.effect !== 'lot') continue
      const cur = m.get(norm(t.name)) ?? { tried: t.name, effects: [] }
      cur.effects.push(t.effect)
      m.set(norm(t.name), cur)
    }
  }
  const dismissed = new Set(d.dismissed ?? [])
  const noted = (n: string) => d.patterns.some((p) => p.trackerId === trackerId && p.kind === 'support' && norm(p.tried) === norm(n))
  return [...m.values()]
    .filter((x) => x.effects.length >= min && !noted(x.tried) && !dismissed.has(supportKey(trackerId, x.tried)))
    .map((x) => ({ trackerId, tried: x.tried, count: x.effects.length, effect: (x.effects.filter((f) => f === 'lot').length * 2 >= x.effects.length ? 'lot' : 'some') as Effect }))
    .sort((a, b) => b.count - a.count)
}

export const keepSupport = (d: Data, x: SupportSuggestion): Data => setKnownSupport(d, x.trackerId, x.tried, x.effect)
export const dismissSupport = (d: Data, x: SupportSuggestion): Data => ({ ...d, dismissed: [...(d.dismissed ?? []), supportKey(x.trackerId, x.tried)] })

/** Saving a backup file: remembers when, and how many events there were. */
export const backedUp = (d: Data, at = new Date()): Data => ({ ...d, lastBackup: at.toISOString(), backupEvents: d.entries.length })

/** Time for a backup: 20 or more events since the last one (or ever, with none yet). */
export const backupDue = (d: Data) => d.entries.length - (d.backupEvents ?? 0) >= 20

/**
 * Fills Home's two lists once from what the person already wrote: tools from their tool lists, noted supports and
 * liked senses; triggers from noted trigger patterns and disliked senses. Older data is left as it was.
 */
export function makeLists(d: Data): Data {
  const tools: ListItem[] = [...(d.tools ?? [])], triggers: ListItem[] = [...(d.triggers ?? [])]
  const put = (list: ListItem[], name: string, extra: { sense?: string; trackerId?: string } = {}) => {
    const n = name.trim()
    if (!n) return
    const cur = list.find((x) => norm(x.name) === norm(n))
    if (cur) {
      if (!cur.sense && extra.sense) cur.sense = extra.sense
      if (extra.trackerId && !(cur.cats ?? []).includes(extra.trackerId)) cur.cats = [...(cur.cats ?? []), extra.trackerId]
      return
    }
    list.push({ id: newId(), name: n, ...(extra.sense ? { sense: extra.sense } : {}), ...(extra.trackerId ? { cats: [extra.trackerId] } : {}) })
  }
  for (const p of d.plans ?? []) for (const s of p.steps) put(tools, s, { trackerId: p.trackerId })
  for (const p of d.patterns) {
    if (p.kind === 'support' && (p.effect === 'little' || p.effect === 'some' || p.effect === 'lot')) put(tools, p.tried, { trackerId: p.trackerId })
    if (p.kind === 'trigger') put(triggers, p.trigger, { trackerId: p.trackerId })
  }
  for (const x of d.senses) {
    if (x.pref === 'like') put(tools, x.name, { sense: x.sense })
    if (x.pref === 'dislike') put(triggers, x.name, { sense: x.sense })
  }
  return { ...d, tools, triggers, listsMade: true }
}

export const listOf = (d: Data, kind: ListKind) => d[kind] ?? []
const setList = (d: Data, kind: ListKind, items: ListItem[]): Data => ({ ...d, [kind]: items })

export const inList = (d: Data, kind: ListKind, name: string) => listOf(d, kind).find((x) => norm(x.name) === norm(name))

/** Older items kept one category in trackerId; it becomes the first of cats. */
function moveItemCats(d: Data): Data {
  const fix = (xs?: ListItem[]) => xs?.map(({ trackerId, ...x }) => (trackerId && !(x.cats ?? []).includes(trackerId) ? { ...x, cats: [...(x.cats ?? []), trackerId] } : x))
  if (![...(d.tools ?? []), ...(d.triggers ?? [])].some((x) => x.trackerId)) return d
  return { ...d, tools: fix(d.tools), triggers: fix(d.triggers) }
}

export const inCat = (x: ListItem, cat: string) => (x.cats ?? []).includes(cat)
export const groupIn = (x: ListItem, cat: string) => x.groups?.[cat] ?? ''

/** Adds a tool or trigger, or (when it's already on the list) puts it in the category and group too. */
export function addToList(d: Data, kind: ListKind, name: string, tags: { sense?: string; trackerId?: string; group?: string } = {}): Data {
  const n = name.trim()
  if (!n) return d
  const cur = inList(d, kind, n)
  const cat = tags.trackerId, group = tags.group?.trim()
  if (cur) {
    if (!cat || (inCat(cur, cat) && (!group || groupIn(cur, cat) === group))) return d
    return setList(d, kind, listOf(d, kind).map((x) => (x.id !== cur.id ? x : {
      ...x, cats: inCat(x, cat) ? x.cats : [...(x.cats ?? []), cat], ...(group ? { groups: { ...x.groups, [cat]: group } } : {}),
    })))
  }
  return setList(d, kind, [...listOf(d, kind), {
    id: newId(), name: n, ...(tags.sense ? { sense: tags.sense } : {}), ...(cat ? { cats: [cat] } : {}), ...(cat && group ? { groups: { [cat]: group } } : {}),
  }])
}

/** Takes a tool or trigger out of one category (it stays on the list). */
export function leaveCat(d: Data, kind: ListKind, id: string, cat: string): Data {
  return setList(d, kind, listOf(d, kind).map((x) => {
    if (x.id !== id) return x
    const { [cat]: _, ...groups } = x.groups ?? {}
    return { ...x, cats: (x.cats ?? []).filter((c) => c !== cat), groups }
  }))
}

/** The group names already used in a category, for picking one. */
export const groupsIn = (d: Data, kind: ListKind, cat: string) =>
  [...new Set(listOf(d, kind).filter((x) => inCat(x, cat) && groupIn(x, cat)).map((x) => groupIn(x, cat)))]

/** Renames, retags or (with null) removes a tool or trigger. A tag set to '' is taken off. */
export function editListItem(d: Data, kind: ListKind, id: string, change: { name?: string; sense?: string; cats?: string[]; group?: { cat: string; name: string } } | null): Data {
  const items = listOf(d, kind)
  if (change === null) return setList(d, kind, items.filter((x) => x.id !== id))
  return setList(d, kind, items.map((x) => {
    if (x.id !== id) return x
    const out: ListItem = { ...x }
    if (change.name !== undefined && change.name.trim() && !items.some((y) => y.id !== id && norm(y.name) === norm(change.name!))) out.name = change.name.trim()
    if (change.sense !== undefined) { if (change.sense) out.sense = change.sense; else delete out.sense }
    if (change.cats) { out.cats = change.cats; out.groups = Object.fromEntries(Object.entries(out.groups ?? {}).filter(([c]) => change.cats!.includes(c))) }
    if (change.group) {
      const { [change.group.cat]: _, ...rest } = out.groups ?? {}
      const g = change.group.name.trim()
      out.groups = g ? { ...rest, [change.group.cat]: g } : rest
    }
    return out
  }))
}

/** Items shown under the category and sense filters: only those put in that category. */
export const filterList = (items: ListItem[], trackerId?: string, sense?: string) =>
  items.filter((x) => (!trackerId || inCat(x, trackerId)) && (!sense || x.sense === sense))

/** How many events a tool helped in (some or a lot). */
export const toolHelped = (d: Data, name: string) =>
  d.entries.filter((e) => e.tried.some((t) => norm(t.name) === norm(name) && (t.effect === 'some' || t.effect === 'lot'))).length

/** The category a trigger comes up in most, as "5 of 6 Sensory". Nothing when it never has. */
export function triggerSeen(d: Data, name: string): { n: number; of: number; trackerId: string } | undefined {
  const by = new Map<string, number>()
  for (const e of d.entries) if (e.triggers.some((t) => norm(t) === norm(name))) by.set(e.trackerId, (by.get(e.trackerId) ?? 0) + 1)
  const best = [...by.entries()].sort((a, b) => b[1] - a[1])[0]
  return best && { n: best[1], of: eventCount(d, best[0]), trackerId: best[0] }
}

/** Most useful first: tools by times helped, triggers by times seen, then as added. */
export function sortList(d: Data, kind: ListKind, items: ListItem[]): ListItem[] {
  const score = (x: ListItem) => (kind === 'tools' ? toolHelped(d, x.name) : triggerSeen(d, x.name)?.n ?? 0)
  return items.map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).map((v) => v.x)
}

export interface ListIdea { kind: ListKind; name: string; trackerId: string; n: number; of: number }
const ideaKey = (kind: ListKind, name: string) => `list|${kind}|${norm(name)}`

/**
 * Ideas from the person's own events, never saved until kept: a trigger in 3+ events of a category,
 * or a tool that helped some or a lot 3+ times, that isn't on the list or turned down.
 */
export function listIdeas(d: Data, kind: ListKind, min = 3): ListIdea[] {
  const dismissed = new Set(d.dismissed ?? [])
  const m = new Map<string, ListIdea>()
  for (const e of d.entries) {
    const names = kind === 'triggers' ? e.triggers : e.tried.filter((t) => t.effect === 'some' || t.effect === 'lot').map((t) => t.name)
    for (const n of new Set(names)) {
      const k = `${e.trackerId}|${norm(n)}`
      const cur = m.get(k) ?? { kind, name: n, trackerId: e.trackerId, n: 0, of: eventCount(d, e.trackerId) }
      cur.n++
      m.set(k, cur)
    }
  }
  const best = new Map<string, ListIdea>()
  for (const x of m.values()) if (!best.has(norm(x.name)) || best.get(norm(x.name))!.n < x.n) best.set(norm(x.name), x)
  return [...best.values()].filter((x) => x.n >= min && !(inList(d, kind, x.name) && inCat(inList(d, kind, x.name)!, x.trackerId)) && !dismissed.has(ideaKey(kind, x.name))).sort((a, b) => b.n - a.n)
}
export const keepIdea = (d: Data, x: ListIdea) => addToList(d, x.kind, x.name, { trackerId: x.trackerId })
export const dismissIdea = (d: Data, x: ListIdea): Data => ({ ...d, dismissed: [...(d.dismissed ?? []), ideaKey(x.kind, x.name)] })

/**
 * Tapping a tool or trigger on Home notes it on today's open event for that category (one saved to finish later
 * in the last 3 hours), or starts one.
 */
export const openEvent = (d: Data, trackerId: string, now = new Date()) =>
  d.entries.find((e) => e.unfinished && e.trackerId === trackerId && now.getTime() - new Date(e.at).getTime() < 3 * 3600_000)

/** Whether a tool or trigger is already on the open event. */
export function onEvent(e: Entry | undefined, kind: ListKind, name: string) {
  if (!e) return false
  return kind === 'tools' ? e.tried.some((t) => norm(t.name) === norm(name)) : e.triggers.some((t) => norm(t) === norm(name))
}

/** Takes a tool or trigger back off the open event; an event left empty is dropped. */
export function unnoteOnEvent(d: Data, kind: ListKind, name: string, trackerId: string, now = new Date()): Data {
  const e = openEvent(d, trackerId, now)
  if (!e) return d
  const next: Entry = kind === 'tools' ? { ...e, tried: e.tried.filter((t) => norm(t.name) !== norm(name)) } : { ...e, triggers: e.triggers.filter((t) => norm(t) !== norm(name)) }
  const empty = !next.tried.length && !next.triggers.length && !next.symptoms.length && !Object.values(next.notes ?? {}).some(Boolean)
  return { ...d, entries: empty ? d.entries.filter((x) => x.id !== e.id) : d.entries.map((x) => (x.id === e.id ? next : x)) }
}

export function noteOnEvent(d: Data, kind: ListKind, name: string, trackerId: string, now = new Date()): Data {
  const open = openEvent(d, trackerId, now)
  const e = open ?? helpNowEntry(trackerId, now)
  const next: Entry = kind === 'tools'
    ? (e.tried.some((t) => norm(t.name) === norm(name)) ? e : { ...e, tried: [...e.tried, { name }] })
    : (e.triggers.some((t) => norm(t) === norm(name)) ? e : { ...e, triggers: [...e.triggers, name] })
  return { ...d, entries: [next, ...d.entries.filter((x) => x.id !== e.id)].sort((a, b) => b.at.localeCompare(a.at)) }
}
