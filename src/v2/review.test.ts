import { describe, expect, it } from 'vitest'
import { addItem, backupIsDue, dropDraft, emptyRedesign, keepDraft, newEvent, poorSleepOffer, removeItem, saveEvent, whatsLogged, withRedesign, type Data2 } from './data'
import { nightName, saveNight, timeBox } from './daily'
import { helpedCount, isMedicine, record, recordText } from './record'
import { QUICK_PHRASES, backedUp, defaultData } from '../model'

describe('unfinished logs', () => {
  it('are kept until saved, and saving one takes it off the list', () => {
    const e = newEvent({ note: 'half' })
    const r = keepDraft(keepDraft(emptyRedesign(), e), { ...e, note: 'half more' })
    expect(r.drafts).toEqual([{ ...e, note: 'half more' }])
    expect(r.events).toEqual([])
    const saved = saveEvent(r, { ...e, note: 'whole' })
    expect(saved.drafts).toBeUndefined()
    expect(saved.events.map((x) => x.note)).toEqual(['whole'])
    expect(dropDraft(r, 'other')).toBe(r)
  })
})

describe('deleted items', () => {
  it('keep their name only when a past log uses them', () => {
    const [r1, a] = addItem(emptyRedesign(), 'symptom', 'Zing', 'HEAD')
    expect(removeItem(r1, a.id).gone).toBeUndefined()
    const r2 = removeItem(saveEvent(r1, newEvent({ symptoms: [{ id: a.id }] })), a.id)
    expect(r2.gone).toEqual({ [a.id]: 'Zing' })
  })
})

describe('backup reminder', () => {
  it('counts what was logged since the last backup, on every page that logs', () => {
    const r = { ...emptyRedesign(), events: Array.from({ length: 18 }, () => newEvent({ at: '2026-12-01T10:00:00.000Z' })), bleed: [{ day: '2026-12-02' }, { day: '2026-12-03' }] }
    const d: Data2 = { ...defaultData(), redesign: r }
    expect(whatsLogged(d)).toEqual({ n: 20, newest: '2026-12-03' })
    expect(backupIsDue(d)).toBe(true)
    expect(backupIsDue({ ...d, lastBackup: '2026-12-02T09:00:00.000Z' })).toBe(false)
    expect(backupIsDue(backedUp(d) as Data2)).toBe(false)
  })
})

describe('sleep nights', () => {
  it('are named by their two days, one a day, newest first', () => {
    expect(nightName('2026-12-31', '2026-12-31')).toBe('Last night')
    expect(nightName('2026-12-30', '2026-12-31')).toBe('Dec 29 to 30')
    expect(nightName('2026-12-01', '2026-12-31')).toBe('Nov 30 to Dec 1')
    const a = { id: 'a', date: '2026-12-29' }, b = { id: 'b', date: '2026-12-30' }
    expect(saveNight([b, a], { id: 'c', date: '2026-12-29' }).map((x) => x.id)).toEqual(['b', 'c'])
    expect(saveNight([b, a], { ...b, date: '2026-12-28' }).map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('open again with the time that was saved', () => {
    expect(timeBox('11:05\u202fPM')).toBe('23:05')
    expect(timeBox('12:30 AM')).toBe('00:30')
    expect(timeBox('07:15')).toBe('07:15')
    expect(timeBox()).toBe('')
  })
})

describe('a pattern record', () => {
  it('counts days a month, keeps doses and how much each thing helped, and leaves notes out unless asked', () => {
    let r = emptyRedesign(), head, pill
    ;[r, head] = addItem(r, 'symptom', 'Zing', 'HEAD')
    ;[r, pill] = addItem(r, 'tool', 'Blue pill', 'MEDICINE')
    r = { ...r, pats: [{ id: 'p', name: 'Migraine', triggers: [], symptoms: [], tools: [] }] }
    const ev = (at: string, eff: 'lot' | 'none') => newEvent({ at, pat: 'p', long: '4 to 12 hours', symptoms: [{ id: head!.id, sev: 'severe' }], tools: [{ id: pill!.id, dose: '50 mg', eff }], note: 'secret' })
    for (const e of [ev('2026-10-05T15:00:00', 'lot'), ev('2026-10-05T20:00:00', 'none'), ev('2026-12-02T15:00:00', 'lot')]) r = saveEvent(r, e)
    expect(isMedicine(pill)).toBe(true)
    expect(isMedicine({ ...pill!, group: 'MEDITATION' })).toBe(false)
    expect(helpedCount(r, pill!.id)).toEqual({ n: 2, of: 3 })
    const rec = record(r, 'p')
    expect(rec.months).toEqual([
      { month: '2026-12', days: 1, over: 0, severe: 1, meds: [{ name: 'Blue pill', days: 1 }] },
      { month: '2026-11', days: 0, over: 0, severe: 0, meds: [] },
      { month: '2026-10', days: 1, over: 0, severe: 1, meds: [{ name: 'Blue pill', days: 1 }] },
    ])
    expect(rec.rows[0]).toMatchObject({ long: '4 to 12 hours', symptoms: 'Zing (severe)' })
    expect(rec.rows[0].tools).toMatch(/^Blue pill 50 mg \(/)
    expect(record(r, 'p', '2026-11-01').rows.length).toBe(1)
    expect(recordText('T', rec, { notes: false })).not.toMatch(/secret/)
    expect(recordText('T', rec, { notes: true })).toMatch(/Note: secret/)
  })
})

describe('Quick phrases', () => {
  const quick = (d: Data2) => d.words?.find((c) => c.id === 'quick')?.words.map((w) => w.text) ?? []
  it('are in a new Word Help once', () => {
    expect(quick(withRedesign(defaultData())).filter((t) => QUICK_PHRASES.includes(t))).toEqual(QUICK_PHRASES)
  })
  it('join the end of an existing Quick once, and stay gone if deleted', () => {
    const d = withRedesign(defaultData())
    const old: Data2 = { ...d, words: d.words!.map((c) => (c.id === 'quick' ? { ...c, words: [{ id: 'a', text: 'Mine', glyph: '' }, { id: 'b', text: 'give me a minute.', glyph: '' }] } : c)), redesign: { ...d.redesign, fixes: d.redesign.fixes!.filter((x) => x !== 'phrases') } }
    const now = withRedesign(old)
    expect(quick(now)).toEqual(['Mine', 'give me a minute.', ...QUICK_PHRASES.filter((t) => t !== 'Give me a minute')])
    const cut = { ...now, words: now.words!.map((c) => (c.id === 'quick' ? { ...c, words: c.words.slice(0, 1) } : c)) }
    expect(quick(withRedesign(cut))).toEqual(['Mine'])
    const none = { ...old, words: old.words!.filter((c) => c.id !== 'quick') }
    expect(withRedesign(none).words!.some((c) => c.id === 'quick')).toBe(false)
  })
})

describe('Slept poorly', () => {
  it('is offered only after a poor night, and only until it is on the log', () => {
    const [r0, poor] = addItem(emptyRedesign(), 'trigger', 'Slept poorly', "HOW I'VE BEEN")
    const r = { ...r0, nights: [{ id: 'n', date: '2026-12-30', quality: 'poorly' as const }] }
    const e = newEvent({ at: new Date('2026-12-30T12:00:00').toISOString() })
    expect(poorSleepOffer(r, e)?.id).toBe(poor.id)
    expect(poorSleepOffer(r, { ...e, triggers: [poor.id] })).toBeUndefined()
    expect(poorSleepOffer(r, { ...e, at: new Date('2026-12-29T12:00:00').toISOString() })).toBeUndefined()
    expect(poorSleepOffer({ ...r, nights: [{ id: 'n', date: '2026-12-30', quality: 'ok' }] }, e)).toBeUndefined()
  })
})
