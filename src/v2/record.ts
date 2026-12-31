import { SEVERITIES, effectLabel, type Effect } from '../model'
import { cycleInfo, dayOf, eventWhen, numDay, runs } from './cycle'
import { scanOf, type Ev, type Item, type Redesign } from './data'
import { lifeLine } from './life'
import { scanName } from './scanBody'

/** How long it lasted, picked on the log. */
export const LONGS = ['Under 30 minutes', '30 minutes to 2 hours', '2 to 4 hours', '4 to 12 hours', '12 to 24 hours', '1 to 3 days', 'Over 3 days']

/** Medicine on the Tools page: anything in a group called Medicine, Medicines, Medication or Meds. */
export const isMedicine = (x?: Item) => x?.kind === 'tool' && /\bmed(s|icines?|ications?)\b/i.test(x.group)

/** The dose put in the last time a medicine was logged, to start from. */
export const lastDose = (r: Redesign, id: string) => r.events.find((e) => e.tools.some((t) => t.id === id && t.dose))?.tools.find((t) => t.id === id)?.dose

/** How many times a tool was rated, and how many of those it helped (a little, some or a lot). */
export function helpedCount(r: Redesign, id: string): { n: number; of: number } {
  const rated = r.events.flatMap((e) => e.tools.filter((t) => t.id === id && t.eff))
  return { n: rated.filter((t) => t.eff !== 'none' && t.eff !== 'worse').length, of: rated.length }
}

/** One line of a pattern's record. around is where it fell with bleeding, life what it got in the way of. */
export interface RecordRow { at: string; long: string; symptoms: string; scan: string; triggers: string; tools: string; life: string; around: string; note: string }
/** days: how many days one started. over: how many of those lasted more than a day. severe: days something was severe. meds: days each medicine was logged. */
export interface RecordMonth { month: string; days: number; over: number; severe: number; meds: { name: string; days: number }[] }

const name = (r: Redesign, id: string) => r.items.find((x) => x.id === id)?.name ?? r.gone?.[id] ?? ''
/** The lengths that go past the day it started, so its days are more than one. */
const OVER_A_DAY = LONGS.slice(-2)

/**
 * What was logged for one pattern since a day (YYYY-MM-DD, or everything), newest first, with its months. Medicine is
 * counted by name from every log, not only this pattern's: a pain reliever for cramps is still one that day. Only
 * medicines that go with this pattern are listed.
 */
export function record(r: Redesign, pat: string, since = ''): { rows: RecordRow[]; months: RecordMonth[] } {
  const evs = r.events.filter((e) => e.pat === pat && dayOf(e.at) >= since)
  const list = (xs: string[]) => xs.filter(Boolean).join(', ')
  const tool = (t: Ev['tools'][number]) => {
    const n = name(r, t.id)
    return n && `${n}${t.dose ? ` ${t.dose}` : ''}${t.eff ? ` (${effectLabel(t.eff as Effect).toLowerCase()})` : ''}`
  }
  const cycle = cycleInfo(r)
  const rows = evs.map((e) => ({
    at: e.at, long: e.long ?? '',
    symptoms: list([...e.symptoms].sort((a, b) => SEVERITIES.indexOf(b.sev!) - SEVERITIES.indexOf(a.sev!)).map((s) => { const n = name(r, s.id); return n && (s.sev ? `${n} (${s.sev})` : n) })),
    scan: list(scanOf(e).map((m) => { const n = name(r, m.id); return n && scanName(n, m) })),
    triggers: list(e.triggers.map((id) => name(r, id))), tools: list(e.tools.map(tool)), life: lifeLine(r, e), around: eventWhen(cycle, e), note: e.note ?? '',
  }))
  const medicine = (id: string) => isMedicine(r.items.find((x) => x.id === id))
  const mine = [...new Set([...evs.flatMap((e) => e.tools.map((t) => t.id)), ...(r.pats.find((p) => p.id === pat)?.tools ?? [])])].filter(medicine)
  type Month = { days: Set<string>; severe: Set<string>; over: number; meds: Map<string, Set<string>> }
  const months = new Map<string, Month>()
  const month = (day: string) => {
    const k = day.slice(0, 7)
    if (!months.has(k)) months.set(k, { days: new Set(), severe: new Set(), over: 0, meds: new Map() })
    return months.get(k)!
  }
  for (const e of evs) {
    const day = dayOf(e.at), m = month(day)
    m.days.add(day)
    if (e.long && OVER_A_DAY.includes(e.long)) m.over++
    if (e.symptoms.some((s) => s.sev === 'severe') || e.scanAt?.some((s) => s.sev === 'severe')) m.severe.add(day)
  }
  if (evs.length) for (const e of r.events) {
    const day = dayOf(e.at)
    if (day < since) continue
    for (const id of new Set(e.tools.map((t) => t.id))) if (mine.includes(id)) { const { meds } = month(day); meds.set(id, (meds.get(id) ?? new Set()).add(day)) }
  }
  // months in between with nothing logged show as 0
  const keys = [...months.keys()].sort()
  const all: RecordMonth[] = []
  if (keys.length) for (let k = keys[keys.length - 1]; k >= keys[0]; k = before(k)) {
    const m = months.get(k)
    all.push({
      month: k, days: m?.days.size ?? 0, over: m?.over ?? 0, severe: m?.severe.size ?? 0,
      meds: [...(m?.meds ?? [])].map(([id, ds]) => ({ name: name(r, id), days: ds.size })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name)),
    })
  }
  return { rows, months: all }
}

/** Bleeding on Period's own page: each time since a day, newest first, with how long after the one before it started. */
export function bleeding(r: Redesign, since = ''): { from: string; to: string; days: number; gap?: number }[] {
  const rs = runs(r.bleed)
  return rs.map((x, i) => ({ from: numDay(x.start), to: numDay(x.end), days: x.end - x.start + 1, ...(i ? { gap: x.start - rs[i - 1].start } : {}) }))
    .filter((x) => x.to >= since).reverse()
}
export const bleedLine = (b: ReturnType<typeof bleeding>[number]) =>
  `${shortDay(b.from)}${b.to === b.from ? '' : ` to ${shortDay(b.to)}`}: ${b.days} ${b.days === 1 ? 'day' : 'days'}${b.gap ? `, ${b.gap} days after the one before` : ''}`
const shortDay = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

const before = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7) }
export const monthName = (ym: string) => new Date(`${ym}-15T12:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
export const rowDate = (at: string) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
export const overLine = (n: number) => `${n} lasted over a day`
/** "Pain reliever 6 days, Daily medicine 2 days" */
export const medLine = (m: RecordMonth) => m.meds.map((x) => `${x.name} ${days(x.days)}`).join(', ')

/** The same record as plain text, for a message or a patient portal. */
export function recordText(title: string, rec: ReturnType<typeof record>, show: { notes: boolean; around?: boolean }, bleeds: ReturnType<typeof bleeding> = []): string {
  const time = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ')
  return [
    title, '',
    ...(bleeds.length ? ['Bleeding', ...bleeds.map(bleedLine), ''] : []),
    ...rec.months.map((m) => `${monthName(m.month)}: started on ${days(m.days)}${m.over ? ` (${overLine(m.over)})` : ''}${m.severe ? `, severe on ${m.severe}` : ''}${m.meds.length ? `. Medicine: ${medLine(m)}` : ''}`), '',
    ...rec.rows.map((x) => [`${rowDate(x.at)}, ${time(x.at)}${x.long ? ` · ${x.long}` : ''}${show.around && x.around ? ` · ${x.around}` : ''}`,
      x.symptoms && `Symptoms: ${x.symptoms}`, x.scan && `Noticed: ${x.scan}`, x.triggers && `Triggers: ${x.triggers}`, x.tools && `Tried: ${x.tools}`, x.life && `Daily life: ${x.life}`, show.notes && x.note && `Note: ${x.note}`].filter(Boolean).join('\n') + '\n'),
  ].join('\n').trim()
}
