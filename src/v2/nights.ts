/** Sleeps as they're saved: names, times, how long, and the page to print or send. */
import { poorDays, wokeDay, type Redesign } from './data'
import { QUALITY, today, type Night } from './extras'

const dayAfter = (day: string) => { const d = new Date(`${day}T12:00`); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA') }
/** Tomorrow's day, which is where a sleep that starts tonight goes. */
export const tonight = (now = today()) => dayAfter(now)

/** "Last night", or the two days a night sits between: "Dec 29 to 30". A night is kept under the day of waking up. */
export function nightName(date: string, now = today()): string {
  if (date === now) return 'Last night'
  if (date === tonight(now)) return 'Tonight'
  const to = new Date(`${date}T12:00`), from = new Date(to.getTime() - 864e5)
  const f = (d: Date, month: boolean) => d.toLocaleDateString(undefined, { ...(month ? { month: 'short' } : {}), day: 'numeric' })
  const year = date.slice(0, 4) === now.slice(0, 4) ? '' : `, ${date.slice(0, 4)}`
  return `${f(from, true)} to ${f(to, from.getMonth() !== to.getMonth())}${year}`
}

/** A saved time as a time box needs it ("23:05"). Times saved by older versions are as the phone showed them: "11:05 PM". */
export function timeBox(t?: string): string {
  const m = t?.match(/^(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s?m)?/i)
  if (!m) return ''
  const h = m[3] ? (Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0) : Number(m[1])
  return `${String(h).padStart(2, '0')}:${m[2]}`
}
/** A saved time the way this phone shows times, whichever way it was saved. */
export function showTime(t?: string): string {
  const box = timeBox(t)
  return box ? new Date(`2000-01-01T${box}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ') : t ?? ''
}

/** A short sleep in the daytime. A long one is a night, for someone who works nights. */
export function isNap(n: Pick<Night, 'bed' | 'wake'>): boolean {
  const b = timeBox(n.bed), w = timeBox(n.wake)
  return !!b && !!w && b >= '08:00' && w <= '21:00' && b < w && sleepMin(n)! <= 240
}
/** What to call a sleep: "Nap, Dec 30", or the night it was. */
export const sleepName = (n: Night, now = today()) => !isNap(n) ? nightName(n.date, now)
  : n.date === now ? 'Nap today' : `Nap, ${new Date(`${n.date}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(n.date.slice(0, 4) === now.slice(0, 4) ? {} : { year: 'numeric' }) })}`

/** Minutes from going to bed to waking up, when both are there. */
export function sleepMin(n: Pick<Night, 'bed' | 'wake'>): number | undefined {
  const b = timeBox(n.bed), w = timeBox(n.wake)
  if (!b || !w || b === w) return undefined
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  return (min(w) - min(b) + 1440) % 1440
}
/** "7 h 30 min" */
export const hours = (min: number) => [Math.floor(min / 60) ? `${Math.floor(min / 60)} h` : '', min % 60 || min < 60 ? `${Math.round(min % 60)} min` : ''].filter(Boolean).join(' ')

/** "11:00 PM to 6:30 AM", or only the one that's there. */
export const sleepTimes = (n: Night) => (n.bed && n.wake ? `${showTime(n.bed)} to ${showTime(n.wake)}` : n.bed ? `To bed ${showTime(n.bed)}` : n.wake ? `Woke up ${showTime(n.wake)}` : '')
export const howSlept = (n: Night) => QUALITY.find((q) => q.value === n.quality)?.label ?? ''

/**
 * Sleeps, newest first, with this one in. It takes the place of itself, and of another only when that's asked for: over is
 * the one to replace, true keeps every other, and nothing replaces the rest of its day (for a day known to have at most one).
 */
export const saveNight = (nights: Night[], n: Night, over: boolean | string = false): Night[] =>
  [n, ...nights.filter((x) => x.id !== n.id && x.id !== over && (over !== false || x.date !== n.date))].sort((a, b) => b.date.localeCompare(a.date))

/** How often a pattern was logged in the last 30 days after a poor night, or with a poor or late sleep trigger ticked. */
export function afterPoorSleep(r: Redesign, pat: string, triggers: string[], now = new Date()): number {
  const from = new Date(now.getTime() - 30 * 864e5).toISOString(), poor = poorDays(r)
  return r.events.filter((e) => e.pat === pat && e.at >= from && (poor.has(wokeDay(e.at)) || e.triggers.some((t) => triggers.includes(t)))).length
}

/** One day on the page to print: its sleeps, and how long they add up to when every one has both times. */
export interface SleepDay { date: string; sleeps: Night[]; min?: number; some: boolean }
/** Every day with a sleep since a day (YYYY-MM-DD, or everything), newest first. some: a sleep that day is missing a time. */
export function sleepDays(nights: Night[], since = ''): SleepDay[] {
  const days = new Map<string, Night[]>()
  for (const n of nights) if (n.date >= since) days.set(n.date, [...(days.get(n.date) ?? []), n])
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([date, xs]) => {
    // the night first, then the naps in order
    const sleeps = [...xs].sort((a, b) => Number(isNap(a)) - Number(isNap(b)) || timeBox(a.bed).localeCompare(timeBox(b.bed)))
    const mins = sleeps.map(sleepMin)
    const min = mins.reduce<number>((a, b) => a + (b ?? 0), 0)
    return { date, sleeps, ...(min ? { min } : {}), some: mins.some((m) => m === undefined) }
  })
}
/** The line over the days: how many, how long a night on average, how many were poor. */
export function sleepTotals(days: SleepDay[]): string {
  const timed = days.filter((d) => d.min && !d.some), poor = days.filter((d) => d.sleeps.some((n) => n.quality === 'poorly')).length
  return [`${days.length} ${days.length === 1 ? 'day' : 'days'} logged`,
    timed.length ? `${hours(Math.round(timed.reduce((a, d) => a + d.min!, 0) / timed.length))} a day on average${timed.length < days.length ? ` (from the ${timed.length} with both times)` : ''}` : '',
    poor ? `slept poorly on ${poor}` : ''].filter(Boolean).join(', ')
}
export const dayName = (date: string) => new Date(`${date}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

/** The page as plain text, for a message or a patient portal. */
export const sleepText = (title: string, days: SleepDay[], notes: boolean) => [title, sleepTotals(days), '',
  ...days.map((d) => [`${dayName(d.date)}${d.min ? `: ${hours(d.min)}${d.some ? ' or more' : ''}` : ''}`,
    ...d.sleeps.map((n) => [isNap(n) ? 'Nap' : 'Night', sleepTimes(n), howSlept(n), notes ? n.note : ''].filter(Boolean).join(', '))].join('\n') + '\n')].join('\n').trim()
