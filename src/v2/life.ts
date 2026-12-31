import { newId } from '../model'
import type { Ev, Redesign } from './data'

/**
 * Daily Life (Stellyn, 2026-12-23): how a symptom or condition gets in the way of everyday activities, and the
 * taxing ways of getting them done anyway, so it can be shown at a doctor's appointment.
 * Each log can say, per activity, how it went (A); each activity has its own page that adds it up (C).
 */

export type Level = 'fine' | 'harder' | 'help' | 'couldnt'
export const LEVELS: { value: Level; label: string }[] = [
  { value: 'fine', label: 'Fine' },
  { value: 'harder', label: 'Harder' },
  { value: 'help', label: 'Needed help' },
  { value: 'couldnt', label: "Couldn't" },
]
const RANK: Record<Level, number> = { fine: 0, harder: 1, help: 2, couldnt: 3 }
/** Added without saying how much sits between Fine and Harder. */
const rank = (l?: Level) => (l ? RANK[l] : 0.5)
/** Anything but Fine got in the way. Added with no level counts too: adding it says so (the level only says how much). */
export const affected = (l?: Level) => l !== 'fine'

/** One activity in one log. how is the way I managed it ("Sat on a stool · rested after"), or what I did instead. */
export interface LifeEntry { id: string; level?: Level; how?: string }

/** What getting it done costs me, as I'd usually put it ("Rest after: 1-2 hrs"). */
export interface Cost { id: string; name: string; value?: string; scale: 'time' | 'amount' }
export const SCALES: Record<Cost['scale'], string[]> = {
  time: ['None', 'Under 1 hr', '1-2 hrs', 'Half a day', 'Rest of the day'],
  amount: ['None', 'A little', 'Some', 'A lot'],
}

export interface Activity { id: string; name: string; group: string; costs?: Cost[] }

export const LIFE_GROUPS = ['TAKING CARE OF ME', 'HOME AND OUT']

// Kept ids, so a log can point at an activity before the list has ever been changed and saved.
const d = (id: string, name: string, group: string): Activity => ({ id: `life:${id}`, name, group })
export const DEFAULT_ACTIVITIES: Activity[] = [
  d('shower', 'Showering', LIFE_GROUPS[0]), d('dress', 'Getting dressed', LIFE_GROUPS[0]), d('eat', 'Eating', LIFE_GROUPS[0]),
  d('toilet', 'Using the toilet', LIFE_GROUPS[0]), d('move', 'Getting around', LIFE_GROUPS[0]), d('meds', 'Taking meds', LIFE_GROUPS[0]),
  d('cook', 'Cooking', LIFE_GROUPS[1]), d('clean', 'Cleaning', LIFE_GROUPS[1]), d('laundry', 'Laundry', LIFE_GROUPS[1]),
  d('shop', 'Shopping', LIFE_GROUPS[1]), d('drive', 'Driving', LIFE_GROUPS[1]), d('work', 'Work or school', LIFE_GROUPS[1]),
]

export const activitiesOf = (r: Redesign) => r.life ?? DEFAULT_ACTIVITIES
export const groupsOfLife = (r: Redesign) => [...new Set([...LIFE_GROUPS, ...activitiesOf(r).map((a) => a.group)])]

/** Until changed, every activity has the two costs from the sketch. */
export const costsOf = (a: Activity): Cost[] => a.costs ?? [
  { id: 'rest', name: 'Rest after', scale: 'time' },
  { id: 'pain', name: 'Pain next day', scale: 'amount' },
]

export const addActivity = (r: Redesign, name: string, group: string): [Redesign, Activity] => {
  const a = { id: newId(), name: name.trim(), group }
  return [{ ...r, life: [...activitiesOf(r), a] }, a]
}
export const updateActivity = (r: Redesign, id: string, f: (a: Activity) => Activity): Redesign =>
  ({ ...r, life: activitiesOf(r).map((a) => (a.id === id ? f(a) : a)) })
/** Takes it off the list and out of every log. */
export const removeActivity = (r: Redesign, id: string): Redesign => ({
  ...r, life: activitiesOf(r).filter((a) => a.id !== id),
  events: r.events.map((e) => (e.life?.some((x) => x.id === id) ? { ...e, life: e.life.filter((x) => x.id !== id) } : e)),
})

/** The day a log is on, by the phone's own clock ("2026-12-23"). */
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA')

const entries = (evs: Ev[], id: string) => evs.flatMap((e) => (e.life ?? []).filter((x) => x.id === id).map((x) => ({ e, x })))

/** How each day went for one activity: the hardest level logged that day. */
export function dayLevels(evs: Ev[], id: string): Map<string, { level?: Level; ev: Ev }> {
  const out = new Map<string, { level?: Level; ev: Ev }>()
  for (const { e, x } of entries(evs, id)) {
    const day = dayOf(e.at)
    const was = out.get(day)
    if (!was || rank(x.level) > rank(was.level)) out.set(day, { level: x.level, ev: e })
  }
  return out
}

/** The days in this month (yyyy-mm) it got in the way. */
export const affectedDays = (evs: Ev[], id: string, month: string) =>
  [...dayLevels(evs, id)].filter(([day, v]) => day.startsWith(month) && affected(v.level)).length

/** The ways I got it done, most used first: "Sat on a stool · rested after" counts as two. */
export function hows(evs: Ev[], id: string, month?: string): { text: string; n: number }[] {
  const counts = new Map<string, { text: string; n: number }>()
  for (const { e, x } of entries(evs, id)) {
    if (month && !dayOf(e.at).startsWith(month)) continue
    for (const part of (x.how ?? '').split(/\s*[·,;\n]\s*/)) {
      const text = part.trim()
      if (!text) continue
      const k = text.toLowerCase()
      const c = counts.get(k)
      if (c) c.n++; else counts.set(k, { text: text.charAt(0).toUpperCase() + text.slice(1), n: 1 })
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)
}

/** Patterns whose logs had it harder, with the days it did, most first. */
export function harderWith(evs: Ev[], id: string, month?: string): { pat: string; days: number }[] {
  const days = new Map<string, Set<string>>()
  for (const { e, x } of entries(evs, id)) {
    if (!e.pat || !affected(x.level) || (month && !dayOf(e.at).startsWith(month))) continue
    if (!days.has(e.pat)) days.set(e.pat, new Set())
    days.get(e.pat)!.add(dayOf(e.at))
  }
  return [...days].map(([pat, s]) => ({ pat, days: s.size })).sort((a, b) => b.days - a.days)
}

/** For a pattern's page: the activities its logs had harder, with the days, most first. */
export function lifeForPat(r: Redesign, patId: string): { a: Activity; days: number }[] {
  const evs = r.events.filter((e) => e.pat === patId)
  return activitiesOf(r).map((a) => ({ a, days: new Set(entries(evs, a.id).filter(({ x }) => affected(x.level)).map(({ e }) => dayOf(e.at))).size }))
    .filter((o) => o.days > 0).sort((a, b) => b.days - a.days)
}

/** "Cooking (couldn't), Showering (harder)" for an event row: what got in the way, and by name alone when it wasn't said how much. */
export function lifeLine(r: Redesign, e: Ev): string {
  const names = new Map(activitiesOf(r).map((a) => [a.id, a.name]))
  return (e.life ?? []).filter((x) => x.level !== 'fine' && names.has(x.id))
    .map((x) => (x.level ? `${names.get(x.id)} (${LEVELS.find((l) => l.value === x.level)!.label.toLowerCase()})` : names.get(x.id))).join(', ')
}

/** Months with logs for this activity, newest first, always including this one ("2026-12"). */
export function monthsOf(evs: Ev[], id: string, now = new Date()): string[] {
  const here = dayOf(now.toISOString()).slice(0, 7)
  return [...new Set([here, ...entries(evs, id).map(({ e }) => dayOf(e.at).slice(0, 7))])].sort().reverse()
}
