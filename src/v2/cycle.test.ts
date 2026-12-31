import { describe, expect, it } from 'vitest'
import { EXAMPLE_PATS, addExample, emptyRedesign, type Ev, type Redesign } from './data'
import { around, cycleInfo, eventWhen, next, numDay, oftenLine, runs, setBleed, when, dayNum } from './cycle'

const at = (day: string) => `${day}T12:00:00`
const ev = (id: string, day: string, symptoms: string[], pat?: string): Ev => ({ id, at: at(day), scan: [], triggers: [], symptoms: symptoms.map((s) => ({ id: s })), tools: [], ...(pat ? { pat } : {}) })
const period = () => addExample(emptyRedesign(), EXAMPLE_PATS.find((x) => x.cycle)!)
const plus = (day: string, n: number) => numDay(dayNum(day) + n)

/** Bleeding for 4 days starting on each day given, with a headache 6 days before each and cramps on day 1. */
function cycles(starts: string[]): Redesign {
  let r = period()
  const head = r.items.find((x) => x.name === 'Headache')!.id
  const cramps = r.items.find((x) => x.name === 'Cramps')!.id
  const events: Ev[] = [ev('first', plus(starts[0], -20), [])]
  starts.forEach((s, i) => {
    for (let d = 0; d < 4; d++) r = setBleed(r, plus(s, d), true)
    events.push(ev(`h${i}`, plus(s, -6), [head]), ev(`c${i}`, s, [cramps]))
  })
  return { ...r, events }
}

describe('cycle', () => {
  it('Period is an example pattern that marks itself as the cycle', () => {
    const r = period()
    expect(r.pats[0].name).toBe('Period')
    expect(r.pats[0].cycle).toBe(true)
  })
  it('groups bleeding days into times, and guesses the next start', () => {
    const r = cycles(['2026-09-01', '2026-09-29', '2026-10-27'])
    const rs = runs(r.bleed)
    expect(rs.length).toBe(3)
    expect(rs[0].end - rs[0].start).toBe(3)
    expect(numDay(next(rs)!.day)).toBe('2026-11-24')
  })
  it('finds what keeps coming before and on bleeding', () => {
    const r = cycles(['2026-09-01', '2026-09-29', '2026-10-27'])
    const list = around(r)
    const name = (k: string) => r.items.find((x) => `s:${x.id}` === k)?.name
    expect(list.map((a) => name(a.key))).toEqual(['Headache', 'Cramps'])
    expect(list[0]).toMatchObject({ n: 3, of: 3, lo: -6, hi: -6 })
    expect(oftenLine(list[0])).toBe('Often 6 days before bleeding · 3 of 3 times')
    expect(oftenLine(list[1])).toBe('Often on bleeding day 1 · 3 of 3 times')
  })
  it('needs two times while logging, and half of them', () => {
    expect(around(cycles(['2026-09-01']))).toEqual([])
    const r = cycles(['2026-09-01', '2026-09-29', '2026-10-27', '2026-11-24'])
    const head = r.items.find((x) => x.name === 'Headache')!.id
    // only one headache left: 1 of 4 is too few
    const fewer = { ...r, events: r.events.filter((e) => !(e.symptoms[0]?.id === head && e.id !== 'h0')) }
    expect(around(fewer).some((a) => a.key === `s:${head}`)).toBe(false)
  })
  it('never says often about something that comes just as much on other days', () => {
    const starts = ['2026-06-01', '2026-06-29', '2026-07-27', '2026-08-24', '2026-09-21', '2026-10-19']
    const r = cycles(starts)
    const head = r.items.find((x) => x.name === 'Headache')!.id
    const every = (n: number): Redesign => ({ ...r, events: Array.from({ length: Math.floor(170 / n) }, (_, i) => ev(`e${i}`, plus('2026-05-10', i * n), [head])) })
    // every fifth day: it came up around bleeding each time, but no more than any other time
    const a = around(every(5)).find((x) => x.key === `s:${head}`)!
    expect(a).toMatchObject({ n: 6, of: 6, often: false })
    expect(around(every(1)).find((x) => x.key === `s:${head}`)!.often).toBe(false)
    // two times are never enough to say often
    expect(around(cycles(starts.slice(0, 2))).every((x) => !x.often)).toBe(true)
    expect(around(r).filter((x) => x.often).length).toBe(2)
  })
  it('stays quiet about headaches at random nearly every time', () => {
    let s = 5
    const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
    const starts = ['2026-06-01', '2026-06-29', '2026-07-27', '2026-08-24']
    const base = cycles(starts)
    const head = base.items.find((x) => x.name === 'Headache')!.id
    let wrong = 0
    for (let k = 0; k < 200; k++) {
      const events = [ev('first', plus(starts[0], -20), []), ...Array.from({ length: 110 }, (_, d) => d).filter(() => rnd() < 1 / 7).map((d) => ev(`x${d}`, plus(starts[0], d - 15), [head]))]
      if (around({ ...base, events }).some((x) => x.often)) wrong++
    }
    expect(wrong).toBeLessThan(16)
  })
  it('says the days in words', () => {
    expect(when(-7, -5)).toBe('5-7 days before')
    expect(when(-1, -1)).toBe('1 day before')
    expect(when(0, 1)).toBe('days 1-2')
    expect(when(-2, 1)).toBe('2 days before to day 2')
  })
  it('says where an event fell', () => {
    const r = cycles(['2026-09-01', '2026-09-29'])
    const c = cycleInfo(r, '2026-10-20')
    expect(eventWhen(c, ev('x', '2026-09-24', []))).toBe('5 days before bleeding')
    expect(eventWhen(c, ev('x', '2026-09-30', []))).toBe('Bleeding day 2')
    expect(eventWhen(c, ev('x', '2026-10-20', []))).toBe('Cycle day 22 · about 7 days before bleeding is due')
    expect(eventWhen(cycleInfo(emptyRedesign()), ev('x', '2026-09-30', []))).toBe('')
  })
  it('marks and unmarks a day', () => {
    let r = setBleed(period(), '2026-12-03', true, 'heavy')
    expect(r.bleed).toEqual([{ day: '2026-12-03', flow: 'heavy' }])
    r = setBleed(r, '2026-12-03', false)
    expect(r.bleed).toEqual([])
  })
})

describe('spotting', () => {
  it('shows on its own but never starts a time', () => {
    let r = setBleed(period(), '2026-09-01', true)
    r = setBleed(r, '2026-09-20', true, 'spotting')
    r = setBleed(r, '2026-09-29', true)
    expect(runs(r.bleed).map((x) => numDay(x.start))).toEqual(['2026-09-01', '2026-09-29'])
  })
})
