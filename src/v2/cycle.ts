/**
 * Menstrual cycle (2026-12-25). People mark only the days they bleed. Everything else comes from what they
 * already log: which symptoms, feelings and patterns tend to come a certain number of days before or after
 * bleeding starts. Nothing asks about phases.
 */
import { feelWord, type Ev, type Pat, type Redesign } from './data'

export type Flow = 'spotting' | 'light' | 'medium' | 'heavy'
/** How heavy a bleeding day was. Spotting is marked on its own and never starts a time (Stellyn, 2026-12-25). */
export const FLOWS: Flow[] = ['light', 'medium', 'heavy']
export const spotting = (b?: Bleed) => b?.flow === 'spotting'
/** One day marked as bleeding, by local date (YYYY-MM-DD). */
export interface Bleed { day: string; flow?: Flow }

/** Days shown before bleeding starts, and after it (day 1 is offset 0). */
export const BEFORE = 10
export const AFTER = 5
/** Bleeding days this far apart or closer count as one time. */
const SAME_TIME = 2

export const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA')
export const dayNum = (day: string) => { const [y, m, d] = day.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5) }
export const numDay = (n: number) => new Date(n * 864e5).toISOString().slice(0, 10)
export const today = () => dayOf(new Date().toISOString())

/** The pattern that holds the cycle ("Period"), if the person tracks one. */
export const cyclePat = (r: Redesign): Pat | undefined => r.pats.find((p) => p.cycle)

/** Marks or unmarks one day. */
export function setBleed(r: Redesign, day: string, on: boolean, flow?: Flow): Redesign {
  const rest = (r.bleed ?? []).filter((b) => b.day !== day)
  const bleed = on ? [...rest, { day, ...(flow ? { flow } : {}) }].sort((a, b) => a.day.localeCompare(b.day)) : rest
  return { ...r, bleed }
}
export const bleedOn = (r: Redesign, day: string) => (r.bleed ?? []).find((b) => b.day === day)

/** Each time someone bled: first and last day (as day numbers) and how many days were marked. */
export interface Run { start: number; end: number; days: number }
export function runs(bleed: Bleed[] = []): Run[] {
  // Spotting days are shown on the calendar but don't count as bleeding, so they never move when a time starts.
  const ns = [...new Set(bleed.filter((b) => !spotting(b)).map((b) => dayNum(b.day)))].sort((a, b) => a - b)
  const out: Run[] = []
  for (const n of ns) {
    const last = out[out.length - 1]
    if (last && n - last.end <= SAME_TIME) { last.end = n; last.days++ } else out.push({ start: n, end: n, days: 1 })
  }
  return out
}

/** When bleeding will likely start next: the last start plus the usual gap (from up to the last 6 gaps that look like cycles). */
export function next(rs: Run[]): { day: number; gap: number; length: number; /** The earliest and latest it could be, from the shortest and longest of those gaps. */ from: number; to: number } | null {
  const gaps = rs.slice(1).map((x, i) => x.start - rs[i].start).filter((g) => g >= 15 && g <= 60).slice(-6)
  if (!gaps.length) return null
  const gap = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
  const lens = rs.slice(-6).map((x) => x.end - x.start + 1)
  const length = Math.max(1, Math.round(lens.reduce((a, b) => a + b, 0) / lens.length))
  const last = rs[rs.length - 1].start
  return { day: last + gap, gap, length, from: last + Math.min(...gaps), to: last + Math.max(...gaps) }
}

/** Something logged that can line up with the cycle: s:symptom id, f:feeling key, p:pattern id. */
export type ThingKey = string
export const thingName = (r: Redesign, key: ThingKey) => {
  const id = key.slice(2)
  if (key[0] === 'f') { const w = feelWord(id); return w.charAt(0).toUpperCase() + w.slice(1) }
  if (key[0] === 'p') return r.pats.find((p) => p.id === id)?.name ?? ''
  return r.items.find((x) => x.id === id)?.name ?? ''
}

function thingsByDay(r: Redesign, skipPat?: string) {
  const days = new Map<number, Set<ThingKey>>()
  for (const e of r.events) {
    const n = dayNum(dayOf(e.at))
    const set = days.get(n) ?? new Set<ThingKey>()
    for (const s of e.symptoms) set.add(`s:${s.id}`)
    for (const f of [...(e.felt ?? []), ...(e.then ?? [])]) set.add(`f:${f}`)
    if (e.pat && e.pat !== skipPat) set.add(`p:${e.pat}`)
    days.set(n, set)
  }
  return days
}

/** One thing that keeps coming around bleeding. */
export interface Around {
  key: ThingKey
  /** How many of the times counted it came up in, and how many times were counted. */
  n: number; of: number
  /** The usual days, as offsets from day 1 (negative = before). */
  lo: number; hi: number
  /** For each offset from -BEFORE to AFTER: the share of times it came up that day. */
  heat: number[]
  /**
   * It lines up with bleeding clearly more than with the rest of the days, over three times or more. Then n, lo and hi are
   * about those days. Without it, it only came up around then, which things that happen often do by chance.
   */
  often: boolean
}

/** The longest stretch of days that counts as "the same days". */
const STRETCH = 4
/** How rare a line-up has to be to count. Set with made-up random logs, so chance passes about 1 time in 20 (see cycle.test.ts). */
const RARE = 0.003

/** The chance of k or more out of n, when each has chance p. */
function atLeast(k: number, n: number, p: number): number {
  let sum = 0, ways = 1
  for (let i = 0; i <= n; i++) {
    if (i >= k) sum += ways * p ** i * (1 - p) ** (n - i)
    ways = (ways * (n - i)) / (i + 1)
  }
  return sum
}

/**
 * The stretch of days, counted from day 1, where a thing lines up with bleeding best, if it does. It compares how many of
 * the times it came up in that stretch with how many would by chance, going by how often it comes up on all other days.
 */
function lineUp(on: Set<number>, starts: number[], from: number, to: number): { n: number; lo: number; hi: number } | null {
  if (starts.length < 3) return null
  let best: { n: number; lo: number; hi: number; p: number } | null = null
  for (let w = 1; w <= STRETCH; w++) for (let lo = -BEFORE; lo + w - 1 <= AFTER; lo++) {
    const hi = lo + w - 1
    let n = 0, inside = 0
    for (const s of starts) {
      let hits = 0
      for (let o = lo; o <= hi; o++) if (on.has(s + o)) hits++
      inside += hits
      if (hits) n++
    }
    if (n / starts.length < 0.5 || n < 3) continue
    const others = to - from + 1 - starts.length * w
    const day = (on.size - inside + 0.5) / (Math.max(1, others) + 1)
    const p = atLeast(n, starts.length, 1 - (1 - Math.min(1, day)) ** w)
    // days where it comes less often than it usually does never win
    if (!best || p < best.p) best = { n, lo, hi, p }
  }
  return best && best.p < RARE ? best : null
}

/**
 * What comes up around bleeding: things that line up with it first, earliest first, then things that only came up. Only times when the person was already logging count
 * (bleeding starts at least a week after their first event), and only things that came up in at least two
 * of those times and in at least half of them.
 */
export function around(r: Redesign, last = 6): Around[] {
  const p = cyclePat(r)
  if (!p || !r.events.length) return []
  const first = Math.min(...r.events.map((e) => dayNum(dayOf(e.at))))
  const starts = runs(r.bleed).map((x) => x.start).filter((s) => s - 7 >= first).slice(-last)
  if (starts.length < 2) return []
  const days = thingsByDay(r, p.id)
  const width = BEFORE + AFTER + 1
  const per = new Map<ThingKey, { cycles: number; offs: number[]; heat: number[] }>()
  for (const s of starts) {
    const seen = new Set<ThingKey>()
    for (let o = -BEFORE; o <= AFTER; o++) {
      for (const k of days.get(s + o) ?? []) {
        const x = per.get(k) ?? { cycles: 0, offs: [], heat: Array<number>(width).fill(0) }
        if (!seen.has(k)) { seen.add(k); x.cycles++ }
        x.offs.push(o); x.heat[o + BEFORE]++
        per.set(k, x)
      }
    }
  }
  const of = starts.length
  const to = Math.max(starts[of - 1] + AFTER, ...days.keys())
  const on = new Map<ThingKey, Set<number>>()
  for (const [d, keys] of days) if (d <= to) for (const k of keys) on.set(k, (on.get(k) ?? new Set()).add(d))
  const out: Around[] = []
  for (const [key, x] of per) {
    if (x.cycles < 2 || x.cycles / of < 0.5 || !thingName(r, key)) continue
    const offs = [...x.offs].sort((a, b) => a - b)
    const q = (f: number) => offs[Math.min(offs.length - 1, Math.max(0, Math.round((offs.length - 1) * f)))]
    const up = lineUp(on.get(key)!, starts, first, to)
    out.push({ key, n: up?.n ?? x.cycles, of, lo: up?.lo ?? q(0.25), hi: up?.hi ?? q(0.75), often: !!up, heat: x.heat.map((c) => Math.min(1, c / of)) })
  }
  return out.sort((a, b) => Number(b.often) - Number(a.often) || a.lo + a.hi - (b.lo + b.hi) || b.n - a.n)
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
/** "5-7 days before", "days 1-2", "2 days before to day 2". */
export function when(lo: number, hi: number): string {
  if (hi < 0) return lo === hi ? `${days(-lo)} before` : `${-hi}-${days(-lo)} before`
  if (lo >= 0) return lo === hi ? `day ${lo + 1}` : `days ${lo + 1}-${hi + 1}`
  return `${days(-lo)} before to day ${hi + 1}`
}

/** The line on a symptom's, feeling's or pattern's own page: "Often 5-7 days before bleeding · 4 of 5 times". */
export function oftenLine(a: Around): string {
  const w = when(a.lo, a.hi)
  const place = a.hi < 0 ? `${w} bleeding` : a.lo >= 0 ? `on bleeding ${w}` : `${w} of bleeding`
  return `Often ${place} · ${a.n} of ${a.of} times`
}

/** What a calendar or a list of events needs to know, worked out once. */
export interface CycleInfo { runs: Run[]; next: ReturnType<typeof next>; today: number }
export function cycleInfo(r: Redesign, now = today()): CycleInfo | null {
  if (!cyclePat(r)) return null
  const rs = runs(r.bleed)
  return { runs: rs, next: next(rs), today: dayNum(now) }
}

/** Where an event fell: "Bleeding day 2", "5 days before bleeding", or in the cycle going on now, "Cycle day 22". */
export function eventWhen(c: CycleInfo | null, e: Ev): string {
  if (!c || !c.runs.length) return ''
  const d = dayNum(dayOf(e.at))
  const on = c.runs.find((x) => d >= x.start && d <= x.end)
  if (on) return `Bleeding day ${d - on.start + 1}`
  const after = c.runs.find((x) => x.start > d)
  if (after) return after.start - d <= BEFORE ? `${days(after.start - d)} before bleeding` : ''
  const last = c.runs[c.runs.length - 1]
  const n = d - last.start + 1
  if (n > 60) return ''
  const due = c.next ? c.next.day - d : 0
  return due > 0 && due <= BEFORE ? `Cycle day ${n} · about ${days(due)} before bleeding is due` : `Cycle day ${n}`
}
