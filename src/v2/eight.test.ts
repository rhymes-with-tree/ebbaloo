/** The fixes from the review by eight different simulated users (2026-12-31). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyRedesign, feltLog, feelKey, mergeItems, newEvent, removeItem, saveEvent, scanOf, sensesThisMonth, splitList, withRedesign, withScan, type Data2, type Redesign } from './data'
import { defaultData } from '../model'
import { cycleInfo, dayNum, next, numDay, runs, setBleed } from './cycle'
import { WHEEL } from './extras'
import { eraseTyped } from './lockPage'
import { affectedDays, dayLevels, lifeLine } from './life'
import { findEntries, saveEntry, type Entry } from './journal'
import { CANT_TELL, iFeel, mightBe } from './meanings'
import { notYet, restart, started, stopAgain } from './onboard'
import { bleedLine, bleeding, record, recordText } from './record'
import { saveNight } from './daily'
import { SHADES } from './senses'
import { scanName } from './scanBody'
import { lockWordsOf, phrase, wordsOnLock } from './words'
import { peopleOf, setPeople, textLink } from './urgent'
import { profileRows, profileText } from './profilePage'

const with2 = (): [Redesign, string, string] => {
  const r = emptyRedesign()
  const id = (n: string) => r.items.find((x) => x.kind === 'scan' && x.name === n)!.id
  return [r, id('Pain'), id('Numb')]
}

describe('Scan by place', () => {
  it('reads older logs, which have no places, as they are', () => {
    const [, pain] = with2()
    expect(scanOf(newEvent({ scan: [pain] }))).toEqual([{ id: pain }])
    expect(withScan(newEvent({ scan: [pain] }), [{ id: pain }]).scanAt).toBeUndefined()
  })
  it('keeps one thing in two places, each with how bad, and the plain list in step', () => {
    const [r, pain] = with2()
    const e = withScan(newEvent(), [{ id: pain, at: 'arms', sev: 'severe' }, { id: pain, at: 'legs' }])
    expect(e.scan).toEqual([pain])
    expect(scanOf(e).map((m) => scanName('Pain', m))).toEqual(['Pain · Arms and hands (severe)', 'Pain · Legs and feet'])
    const less = withScan(e, scanOf(e).slice(1))
    expect(less.scan).toEqual([pain])
    expect(withScan(less, []).scan).toEqual([])
    expect(sensesThisMonth(saveEvent(r, e))).toEqual({ Inside: 1 })
  })
  it('the same place twice keeps the worse one', () => {
    const [, pain] = with2()
    expect(scanOf(withScan(newEvent(), [{ id: pain, at: 'head', sev: 'mild' }, { id: pain, at: 'head', sev: 'severe' }, { id: pain, at: 'head' }]))).toEqual([{ id: pain, at: 'head', sev: 'severe' }])
  })
  it('survives merging and deleting the thing', () => {
    const [r0, pain, numb] = with2()
    const r = saveEvent(r0, withScan(newEvent({ id: 'e' }), [{ id: pain, at: 'head', sev: 'mild' }, { id: numb, at: 'legs' }]))
    const m = mergeItems(r, pain, numb, 'Pain')
    expect(scanOf(m.events[0])).toEqual([{ id: pain, at: 'head', sev: 'mild' }, { id: pain, at: 'legs' }])
    expect(m.events[0].scan).toEqual([pain])
    const gone = removeItem(r, pain)
    expect(gone.gone?.[pain]).toBe('Pain')
    expect(gone.events[0].scan).toContain(pain)
  })
})

describe('the print page', () => {
  it('counts days by when each one started, says which lasted longer, and counts medicine by name from every log', () => {
    let r = emptyRedesign()
    const tool = (n: string) => r.items.find((x) => x.kind === 'tool' && x.name === n)!.id
    const [relief, daily] = [tool('Pain reliever'), tool('Daily medicine')]
    const pain = r.items.find((x) => x.kind === 'scan' && x.name === 'Pain')!.id
    r = { ...r, pats: [{ id: 'p', name: 'Migraines', triggers: [], symptoms: [], tools: [] }, { id: 'c', name: 'Cramps', triggers: [], symptoms: [], tools: [] }] }
    for (const e of [
      withScan(newEvent({ at: '2026-12-02T15:00:00', pat: 'p', long: '1 to 3 days', tools: [{ id: relief }, { id: daily }], life: [{ id: 'life:cook' }] }), [{ id: pain, at: 'head', sev: 'severe' }]),
      newEvent({ at: '2026-12-09T15:00:00', pat: 'c', tools: [{ id: relief }] }),
      newEvent({ at: '2026-12-09T19:00:00', tools: [{ id: relief }, { id: tool('Antacid') }] }),
    ]) r = saveEvent(r, e)
    const rec = record(r, 'p')
    expect(rec.months).toEqual([{ month: '2026-12', days: 1, over: 1, severe: 1, meds: [{ name: 'Pain reliever', days: 2 }, { name: 'Daily medicine', days: 1 }] }])
    expect(rec.rows[0]).toMatchObject({ scan: 'Pain · Head (severe)', life: 'Cooking' })
    const text = recordText('T', rec, { notes: false })
    expect(text).toMatch(/started on 1 day \(1 lasted over a day\), severe on 1\. Medicine: Pain reliever 2 days, Daily medicine 1 day/)
    expect(text).toMatch(/Daily life: Cooking/)
    expect(record(r, 'none')).toEqual({ rows: [], months: [] })
  })
  it('shows where each one fell around bleeding only when asked, and bleeding itself for Period', () => {
    let r: Redesign = { ...emptyRedesign(), pats: [{ id: 'p', name: 'Migraines', triggers: [], symptoms: [], tools: [] }, { id: 'c', name: 'Period', cycle: true, triggers: [], symptoms: [], tools: [] }] }
    for (const d of ['2026-11-04', '2026-11-05', '2026-12-02']) r = setBleed(r, d, true)
    r = saveEvent(r, newEvent({ at: '2026-11-30T12:00:00', pat: 'p' }))
    const rec = record(r, 'p')
    expect(rec.rows[0].around).toBe('2 days before bleeding')
    expect(recordText('T', rec, { notes: false, around: true })).toMatch(/before bleeding/)
    expect(recordText('T', rec, { notes: false })).not.toMatch(/bleeding/i)
    const b = bleeding(r)
    expect(b.map((x) => [x.from, x.days, x.gap])).toEqual([['2026-12-02', 1, 28], ['2026-11-04', 2, undefined]])
    expect(bleedLine(b[0])).toMatch(/1 day, 28 days after the one before$/)
  })
})

describe('when bleeding is next', () => {
  it('gives a range from the shortest and longest gap', () => {
    const day = (n: number) => numDay(dayNum('2026-01-01') + n)
    const bleed = [0, 24, 65, 95].map((n) => ({ day: day(n) }))
    const x = next(runs(bleed))!
    expect([numDay(x.from), numDay(x.to)]).toEqual([day(95 + 24), day(95 + 41)])
    expect(cycleInfo({ ...emptyRedesign(), bleed }, day(100))).toBeNull()
  })
})

describe('small things that lost or misfiled entries', () => {
  it('two sleeps on one day can both be kept', () => {
    const a = { id: 'a', date: '2026-12-30' }, b = { id: 'b', date: '2026-12-30' }
    expect(saveNight([a], b).map((x) => x.id)).toEqual(['b'])
    expect(saveNight([a], b, true).map((x) => x.id)).toEqual(['b', 'a'])
    expect(saveNight([b, a], { ...a, note: 'x' } as never, true).length).toBe(2)
  })
  it('an activity added without a level counts and shows by name', () => {
    const evs = [newEvent({ at: '2026-12-02T12:00:00', life: [{ id: 'life:cook' }] }), newEvent({ at: '2026-12-02T13:00:00', life: [{ id: 'life:cook', level: 'fine' }] }), newEvent({ at: '2026-12-03T12:00:00', life: [{ id: 'life:cook', level: 'fine' }] })]
    expect(lifeLine(emptyRedesign(), evs[0])).toBe('Cooking')
    expect(lifeLine(emptyRedesign(), evs[2])).toBe('')
    expect(affectedDays(evs, 'life:cook', '2026-12')).toBe(1)
    expect(dayLevels(evs, 'life:cook').get('2026-12-02')?.level).toBeUndefined()
  })
  it('a sentence with a semicolon stays whole; a list of names splits', () => {
    expect(splitList('Cats; Dust; Pollen')).toEqual(['Cats', 'Dust', 'Pollen'])
    expect(splitList('I need to leave now; it is too loud here for me')).toHaveLength(1)
    expect(splitList('Too loud; I want to go.')).toHaveLength(1)
  })
  it('erasing needs the word typed', () => {
    expect([eraseTyped('erase'), eraseTyped(' Erase '), eraseTyped('eras'), eraseTyped('')]).toEqual([true, true, false, false])
  })
  it('Things I Love tiles are dark enough for white words', () => {
    const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0)
    for (const s of SHADES) expect(1.05 / (lum(s) + 0.05), s).toBeGreaterThanOrEqual(4.5)
  })
})

describe('Word Help', () => {
  it('leaves off "I need" where it makes no sense', () => {
    expect(phrase('I need', 'Can I go to the library?')).toBe('Can I go to the library?')
    expect(phrase('I need', 'Please wait')).toBe('Please wait')
    expect(phrase('I need', "Don't touch me")).toBe("Don't touch me")
    expect(phrase('I need', 'Quiet')).toBe('I need quiet')
    expect(phrase('I need', 'Ice')).toBe('I need ice')
    expect(phrase('I need', 'Nothing')).toBe('I need nothing')
  })
  it('puts only ticked groups on the lock screen, in place of a starter group with the same name', () => {
    const d = withRedesign({ ...defaultData(), words: [{ id: 'quick', name: 'Quick', words: [{ id: 'w', text: 'Mine', glyph: '' }] }, { id: 's', name: 'School', words: [] }] } as Data2)
    expect(lockWordsOf(d)).toEqual([])
    const mine = lockWordsOf({ ...d, redesign: { ...d.redesign, lockWords: ['quick'] } })
    const lock = wordsOnLock(withRedesign(defaultData()), mine)
    expect(lock.words!.filter((c) => c.name === 'Quick').flatMap((c) => c.words.map((w) => w.text))).toContain('Mine')
    expect(lock.words!.filter((c) => c.name === 'Quick')).toHaveLength(1)
    expect(lock.words!.some((c) => c.name === 'School')).toBe(false)
  })
})

describe('Urgent help', () => {
  it('reads the one person older data has, and keeps the first one where older versions look', () => {
    const a = { name: 'A', phone: '1' }, b = { name: 'B', phone: '2' }
    expect(peopleOf({ contact: a })).toEqual([a])
    const r = setPeople({ ...emptyRedesign(), contact: a }, [b, a])
    expect([r.contact, peopleOf(r)]).toEqual([b, [b, a]])
    expect(setPeople(r, []).contact).toBeUndefined()
    expect(textLink('(616) 555-0100', 'Hi there')).toBe('sms:6165550100?&body=Hi%20there')
    expect(textLink('988')).toBe('sms:988')
  })
})

describe('feelings', () => {
  it('offers words that are all on the wheel', () => {
    const all = WHEEL.flatMap((w) => [w.core, ...w.cols.flat()].map((x) => feelKey(w.core, x)))
    for (const x of emptyRedesign().items.filter((i) => i.kind === 'scan')) {
      expect(mightBe(x.name).length, x.name).toBeGreaterThan(1)
      for (const k of mightBe(x.name)) expect(all).toContain(k)
    }
    expect(mightBe('Something new')).toHaveLength(4)
    expect(iFeel(CANT_TELL)).toBe("I can't tell what I feel yet")
  })
  it('counts ones tagged in the Journal, once when an event was made from the entry', () => {
    const e: Entry = { id: 'j', at: '2026-12-30T10:00:00.000Z', text: '', tags: [{ kind: 'feel', id: 'Angry:Annoyed' }] }
    let r = saveEntry(emptyRedesign(), e)
    expect(feltLog(r)).toMatchObject([{ key: 'Angry:Annoyed', entry: 'j' }])
    r = saveEvent(r, newEvent({ at: e.at, felt: ['Angry:Annoyed'] }))
    expect(feltLog(r)).toHaveLength(1)
  })
})

describe('finding a journal entry', () => {
  const e = (id: string, text: string, title?: string): Entry => ({ id, at: '2026-12-30T10:00:00.000Z', text, title, tags: [] })
  const es = [e('a', 'The foreman moved the panel again.'), e('b', 'Quiet day', 'Café with Sam'), e('c', 'Disagreement at work')]
  const find = (q: string) => findEntries(emptyRedesign(), es, q).map((x) => x.id)
  it('forgives a wrong letter or two', () => {
    expect(find('pannel')).toEqual(['a']); expect(find('formean')).toEqual(['a']); expect(find('cafe')).toEqual(['b'])
    expect(find('disagrement')).toEqual(['c']); expect(find('panel foreman')).toEqual(['a'])
    expect(find('')).toHaveLength(3); expect(find('zebra')).toEqual([]); expect(find('sum')).toEqual([])
  })
})

describe('seeing the first-visit steps again', () => {
  it('leaves Home as it was, and Back puts everything back', () => {
    const was = { step: 6, day: '2026-12-01', done: true }
    const r = restart({ ...emptyRedesign(), onboard: was })
    expect(notYet(started(r.onboard!, false))).toEqual([])
    expect(stopAgain(r).onboard).toEqual(was)
    expect(stopAgain(restart(emptyRedesign())).onboard).toBeUndefined()
    expect(notYet(started({ step: 0, day: '' }, false)).length).toBeGreaterThan(5)
  })
})

describe('the sensory profile to print', () => {
  it('has every sense, with what it avoids and seeks', () => {
    const levels = { Sound: 4, Light: 2, Touch: 2, Smell: 2, Taste: 2, Motion: 2, Body: 2, Inside: 2 }
    const rows = profileRows({ levels, items: [{ id: '1', sense: 'Sound', side: 'avoid', name: 'Leaf blower' }] })
    expect(rows).toHaveLength(8)
    expect(profileText(rows)).toMatch(/Sound: 4 of 4\nAvoid: Leaf blower/)
  })
})

describe('a timed run', () => {
  const store = new Map<string, string>()
  const fresh = async () => { vi.resetModules(); vi.doMock('./sound', () => ({ CHIME_END: [], CHIME_STEP: [], chime: () => {}, unlockAudio: () => {} })); return import('./timer') }
  const steps = ['Teeth', 'Shower', 'Dress', 'Eat'].map((name) => ({ name, sec: 300, color: '' }))
  beforeEach(() => {
    store.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 31, 9)); vi.stubGlobal('window', globalThis)
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('keeps its place through Pause and leaving the page; only Start takes its place', async () => {
    const t = await fresh()
    t.begin('rt', steps, 1, 'Morning')
    vi.advanceTimersByTime(400_000); t.startPause()
    t.prepare('timer', [{ name: '', sec: 60, color: '' }]); t.prepare('rt', steps)
    expect([t.timerState().owner, t.timerState().idx, t.leftNow()]).toEqual(['rt', 1, 200])
    t.begin('timer', [{ name: '', sec: 60, color: '' }])
    expect([t.timerState().owner, t.leftNow()]).toEqual(['timer', 60])
  })
  it('after the phone was locked, lands on the step it would be on by now', async () => {
    const t = await fresh()
    t.begin('rt', steps)
    vi.setSystemTime(Date.now() + 17 * 60_000) // no timer ran in between
    vi.advanceTimersByTime(300_000 - 0)
    // 22 minutes in all is past the end of 20
    expect(t.timerState().done).toBe(true)
    t.begin('rt', steps)
    vi.setSystemTime(Date.now() + 12 * 60_000)
    vi.advanceTimersByTime(300_000)
    expect([t.timerState().idx, Math.round(t.leftNow())]).toEqual([3, 180])
  })
  it('hands over each finished step once, and Next moves on', async () => {
    const t = await fresh()
    t.begin('rt', steps)
    expect(t.takeFinished()).toBeNull()
    t.skip()
    expect(t.takeFinished()).toEqual({ owner: 'rt', steps: [0] })
    expect(t.takeFinished()).toBeNull()
    vi.advanceTimersByTime(300_000); t.skip(); t.skip()
    expect(t.timerState().done).toBe(true)
    expect(t.takeFinished()!.steps).toEqual([1, 2, 3])
  })
  it('goes on after the app closes, with no names kept outside the password', async () => {
    let t = await fresh()
    t.begin('rt', steps, 1, 'Morning')
    vi.advanceTimersByTime(310_000)
    expect([...store.values()].join()).not.toMatch(/Teeth|Morning/)
    const now = Date.now()
    vi.clearAllTimers(); vi.setSystemTime(now + 5 * 60_000)
    t = await fresh()
    vi.advanceTimersByTime(1)
    expect(t.timerState().idx).toBe(2)
    t.prepare('rt', steps, 1, 'Morning')
    expect([t.timerState().steps[2].name, t.timerState().label, Math.round(t.leftNow())]).toEqual(['Dress', 'Morning', 290])
    expect(t.takeFinished()!.steps).toEqual([0, 1])
    // the next day it starts clean
    vi.clearAllTimers(); vi.setSystemTime(new Date(2027, 0, 1, 9))
    expect((await fresh()).busy()).toBe(false)
  })
})
