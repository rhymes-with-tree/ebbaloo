import { SEVERITIES, effectLabel, type Effect } from '../model'
import { dayOf } from './cycle'
import { type Ev, type Item, type Redesign } from './data'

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

/** One line of a pattern's record. */
export interface RecordRow { at: string; long: string; symptoms: string; triggers: string; tools: string; note: string }
export interface RecordMonth { month: string; days: number; medDays: number }

const name = (r: Redesign, id: string) => r.items.find((x) => x.id === id)?.name ?? r.gone?.[id] ?? ''

/** What was logged for one pattern since a day (YYYY-MM-DD, or everything), newest first, with its days per month. */
export function record(r: Redesign, pat: string, since = ''): { rows: RecordRow[]; months: RecordMonth[] } {
  const evs = r.events.filter((e) => e.pat === pat && dayOf(e.at) >= since)
  const list = (xs: string[]) => xs.filter(Boolean).join(', ')
  const tool = (t: Ev['tools'][number]) => {
    const n = name(r, t.id)
    return n && `${n}${t.dose ? ` ${t.dose}` : ''}${t.eff ? ` (${effectLabel(t.eff as Effect).toLowerCase()})` : ''}`
  }
  const rows = evs.map((e) => ({
    at: e.at, long: e.long ?? '',
    symptoms: list([...e.symptoms].sort((a, b) => SEVERITIES.indexOf(b.sev!) - SEVERITIES.indexOf(a.sev!)).map((s) => { const n = name(r, s.id); return n && (s.sev ? `${n} (${s.sev})` : n) })),
    triggers: list(e.triggers.map((id) => name(r, id))), tools: list(e.tools.map(tool)), note: e.note ?? '',
  }))
  const months = new Map<string, { days: Set<string>; med: Set<string> }>()
  for (const e of evs) {
    const day = dayOf(e.at), m = months.get(day.slice(0, 7)) ?? { days: new Set<string>(), med: new Set<string>() }
    m.days.add(day)
    if (e.tools.some((t) => isMedicine(r.items.find((x) => x.id === t.id)))) m.med.add(day)
    months.set(day.slice(0, 7), m)
  }
  // months in between with nothing logged show as 0
  const keys = [...months.keys()].sort()
  const all: RecordMonth[] = []
  if (keys.length) for (let k = keys[keys.length - 1]; k >= keys[0]; k = before(k)) all.push({ month: k, days: months.get(k)?.days.size ?? 0, medDays: months.get(k)?.med.size ?? 0 })
  return { rows, months: all }
}

const before = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7) }
export const monthName = (ym: string) => new Date(`${ym}-15T12:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
export const rowDate = (at: string) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** The same record as plain text, for a message or a patient portal. */
export function recordText(title: string, rec: ReturnType<typeof record>, notes: boolean): string {
  const time = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ')
  return [
    title, '',
    ...rec.months.map((m) => `${monthName(m.month)}: ${m.days} ${m.days === 1 ? 'day' : 'days'}${m.medDays ? `, medicine on ${m.medDays}` : ''}`), '',
    ...rec.rows.map((x) => [`${rowDate(x.at)}, ${time(x.at)}${x.long ? ` · ${x.long}` : ''}`,
      x.symptoms && `Symptoms: ${x.symptoms}`, x.triggers && `Triggers: ${x.triggers}`, x.tools && `Tried: ${x.tools}`, notes && x.note && `Note: ${x.note}`].filter(Boolean).join('\n') + '\n'),
  ].join('\n').trim()
}
