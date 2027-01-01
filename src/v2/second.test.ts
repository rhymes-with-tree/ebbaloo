/** What the second review of eight people found (see also ../second.test.ts for saving and the lock). */
import { describe, expect, it, vi } from 'vitest'
import { addFavorite, addFavoriteGroup, addFavoriteList, defaultData, favoriteIn, moveFavoriteTo, removeFavoriteAt, renameFavoriteAt, ungroupFavorites, type Data } from '../model'
import {
  addItem, addPat, didntHelp, dropLinked, editItem, emptyRedesign, feelKey, favLink, keepDraft, linkTool, mergeItems, mergePats, newEvent, poorSleepOffer, removeItem, removePat, saveEvent,
  setFeel, setForSymptom, setLink, setSense, splitLines, splitList, toolsForSymptom, withRedesign, wokeDay, type Item, type Redesign,
} from './data'
import { afterPoorSleep, hours, isNap, nightName, saveNight, showTime, sleepDays, sleepMin, sleepName, sleepText, sleepTotals } from './nights'
import { record } from './record'
import { profileRows, profileText } from './profilePage'
import { levelSet, sensoryFrom, setLevel, type Night } from './extras'
import { playable } from './playable'
import { textLink, TEXT_LINE } from './urgent'
import { keepTyped, forgetTyped, typedIn, withTyped } from './typed'
import type { Entry } from './journal'

const item = (r: Redesign, kind: Item['kind'], name: string) => r.items.find((x) => x.kind === kind && x.name === name)!
const at = (day: string, h = 12) => new Date(`${day}T${String(h).padStart(2, '0')}:00`).toISOString()

describe('sleeps', () => {
  const a: Night = { id: 'a', date: '2026-12-30', bed: '23:00', wake: '06:30' }, b: Night = { id: 'b', date: '2026-12-30', bed: '13:00', wake: '14:20' }, c: Night = { id: 'c', date: '2026-12-29' }
  it('replacing one leaves the other one on that day', () => {
    expect(saveNight([a, b, c], { ...a, id: 'n' }, 'a').map((x) => x.id)).toEqual(['n', 'b', 'c'])
    expect(saveNight([a, b, c], { ...a, id: 'n' }, 'b').map((x) => x.id)).toEqual(['n', 'a', 'c'])
  })
  it('changing one keeps every other', () => {
    expect(saveNight([a, b, c], { ...b, note: 'hot' }, true).map((x) => x.id).sort()).toEqual(['a', 'b', 'c'])
  })
  it('read and show times from older versions and new ones the same', () => {
    expect(showTime('11:05\u202fPM')).toBe(showTime('23:05'))
    expect(showTime('whenever')).toBe('whenever')
    expect(sleepMin({ id: 'x', date: '2026-12-30', bed: '11:30 PM', wake: '7:00 AM' } as Night)).toBe(450)
    expect(hours(450)).toBe('7 h 30 min')
    expect(hours(480)).toBe('8 h')
  })
  it('call a short daytime sleep a nap, but not a night worker\'s long one', () => {
    expect(isNap(b)).toBe(true)
    expect(isNap(a)).toBe(false)
    expect(isNap({ bed: '09:00', wake: '16:00' })).toBe(false)
    expect(sleepName(b, '2026-12-31')).toBe('Nap, Dec 30')
    expect(nightName('2027-01-01', '2026-12-31')).toBe('Tonight')
  })
  it('add up on the page to print, each day once', () => {
    const days = sleepDays([a, b, c, { id: 'd', date: '2026-10-01' }], '2026-12-01')
    expect(days.map((d) => [d.date, d.sleeps.map((n) => n.id), d.min])).toEqual([['2026-12-30', ['a', 'b'], 530], ['2026-12-29', ['c'], undefined]])
    expect(sleepTotals(days)).toBe('2 days logged, 8 h 50 min a day on average (from the 1 with both times)')
    const text = sleepText('Sleep', [{ ...days[0], sleeps: days[0].sleeps.map((n) => ({ ...n, note: 'secret' })) }], false)
    expect(text).toContain('Nap, 1:00')
    expect(text).not.toContain('secret')
  })
  it('a log after midnight belongs to the day before', () => {
    expect(wokeDay(at('2026-12-31', 1))).toBe('2026-12-30')
    expect(wokeDay(at('2026-12-31', 6))).toBe('2026-12-31')
    const r: Redesign = { ...emptyRedesign(), nights: [{ id: 'n', date: '2026-12-30', quality: 'poorly' }] }
    expect(poorSleepOffer(r, newEvent({ at: at('2026-12-31', 1) }))?.name).toBe('Slept poorly')
    expect(poorSleepOffer(r, newEvent({ at: at('2026-12-31', 9) }))).toBeUndefined()
  })
  it('what poor sleep leads to counts from the nights, over 30 days', () => {
    const [r0, p] = addPat(emptyRedesign(), 'Migraine')
    const now = new Date('2027-01-02T12:00')
    const r = [at('2026-12-20'), at('2026-12-21'), at('2026-10-01')].reduce<Redesign>((acc, x) => saveEvent(acc, newEvent({ at: x, pat: p.id })), { ...r0, nights: [{ id: 'n', date: '2026-12-20', quality: 'poorly' as const }, { id: 'o', date: '2026-10-01', quality: 'poorly' as const }] })
    expect(afterPoorSleep(r, p.id, [], now)).toBe(1)
  })
})

describe('deleted medicine', () => {
  const start = () => {
    const [r0, p] = addPat(emptyRedesign(), 'Migraine')
    const [r1, med] = addItem(r0, 'tool', 'Triptan', 'MEDICINE')
    const r2 = setLink(r1, p.id, med, true)
    return { p, med, r: saveEvent(saveEvent(r2, newEvent({ at: at('2026-11-10'), pat: p.id })), newEvent({ at: at('2026-11-12'), tools: [{ id: med.id }] })) }
  }
  it('still counts in the months it was taken', () => {
    const { p, med, r } = start()
    const before = record(r, p.id).months
    expect(before[0].meds).toEqual([{ name: 'Triptan', days: 1 }])
    expect(record(removeItem(r, med.id), p.id).months).toEqual(before)
  })
  it('counts when it was deleted by an older version, if a dose or its name says so', () => {
    const { p, med, r } = start()
    const old = (x: Redesign): Redesign => { const { goneMeds: _, ...rest } = x; return rest }
    const dosed = { ...r, events: r.events.map((e) => ({ ...e, pat: p.id, tools: e.tools.map((t) => ({ ...t, dose: '50 mg' })) })) }
    expect(record(old(removeItem(dosed, med.id)), p.id).months[0].meds).toEqual([{ name: 'Triptan', days: 1 }])
    const reliever = item(r, 'tool', 'Pain reliever')
    const r2 = saveEvent(r, newEvent({ at: at('2026-11-13'), pat: p.id, tools: [{ id: reliever.id }] }))
    expect(record(old(removeItem(r2, reliever.id)), p.id).months[0].meds.map((m) => m.name)).toContain('Pain reliever')
  })
  it('a deleted tool that was no medicine does not', () => {
    const { p, r } = start()
    const w = item(r, 'tool', 'Water')
    const r2 = removeItem(saveEvent(r, newEvent({ at: at('2026-11-14'), pat: p.id, tools: [{ id: w.id }] })), w.id)
    expect(record(r2, p.id).months[0].meds.map((m) => m.name)).toEqual(['Triptan'])
  })
})

describe('merging and removing', () => {
  const entry = (tags: Entry['tags']): Entry => ({ id: 'j', at: at('2026-12-01'), text: 'x', tags })
  it('takes the Journal and unfinished logs along', () => {
    const r0 = emptyRedesign(), a = item(r0, 'symptom', 'Dizzy'), b = item(r0, 'symptom', 'Foggy')
    const r = keepDraft({ ...r0, journal: [entry([{ kind: 'sym', id: b.id, word: 'fog' }, { kind: 'sym', id: a.id }])] }, newEvent({ symptoms: [{ id: b.id, sev: 'severe' }] }))
    const m = mergeItems(r, a.id, b.id, 'Dizzy')
    expect(m.journal![0].tags).toEqual([{ kind: 'sym', id: a.id, word: 'fog' }])
    expect(m.drafts![0].symptoms).toEqual([{ id: a.id, sev: 'severe' }])
  })
  it('of patterns too, and removing one leaves no dead tag', () => {
    const [r1, p] = addPat(emptyRedesign(), 'One'), [r2, q] = addPat(r1, 'Two')
    const r = keepDraft({ ...r2, journal: [entry([{ kind: 'pat', id: q.id }])] }, newEvent({ pat: q.id }))
    const m = mergePats(r, p.id, q.id, 'One')
    expect([m.journal![0].tags[0].id, m.drafts![0].pat]).toEqual([p.id, p.id])
    const gone = removePat(r, q.id)
    expect([gone.journal![0].tags, gone.drafts![0].pat]).toEqual([[], undefined])
  })
  it('a symptom named like a feeling keeps its tools when it stops being that feeling', () => {
    const r0 = emptyRedesign(), anx = item(r0, 'symptom', 'Anxious'), water = item(r0, 'tool', 'Water')
    const r = setForSymptom(r0, water, anx, true)
    const names = (x: Redesign) => toolsForSymptom(x, x.items.find((y) => y.id === anx.id)!).map((t) => t.name)
    expect(names(r)).toEqual(['Water'])
    expect(names(editItem(r, anx.id, { name: 'On edge' }))).toEqual(['Water'])
    expect(names(setSense(r, anx.id, 'Inside'))).toEqual(['Water'])
    const other = item(r, 'symptom', 'Shaky')
    expect(names(mergeItems(r, anx.id, other.id, 'Shaky'))).toEqual(['Water'])
    const k = feelKey('Scared', 'Anxious')
    expect(editItem(r, anx.id, { name: 'On edge' }).feelingNotes![k].tools).toEqual([water.id])
    // and taking it back works after a name came and went
    const round = editItem(editItem(r, anx.id, { name: 'On edge' }), anx.id, { name: 'Anxious' })
    expect(names(setForSymptom(round, round.items.find((x) => x.id === water.id)!, round.items.find((x) => x.id === anx.id)!, false))).toEqual([])
  })
  it('a deleted page takes its tool with it, and past logs keep the name', () => {
    const [r1, t] = linkTool(emptyRedesign(), 'Wind down', { name: 'routine', id: 'rt' })
    const r = dropLinked(saveEvent(r1, newEvent({ tools: [{ id: t.id }] })), { name: 'routine', id: 'rt' })
    expect(r.items.some((x) => x.id === t.id)).toBe(false)
    expect(r.gone![t.id]).toBe('Wind down')
  })
  it('a tool that never helped is only ever set apart, not gone', () => {
    const r0 = emptyRedesign(), t = item(r0, 'tool', 'Sunglasses')
    const r = saveEvent(r0, newEvent({ tools: [{ id: t.id, eff: 'none' }] }))
    expect(didntHelp(r, t.id)).toBe(true)
    expect(didntHelp(setFeel(r, feelKey('Sad', 'Sad'), t, true, 'tools'), t.id)).toBe(false)
  })
})

describe('Things I Love', () => {
  const make = () => {
    let d: Data = withRedesign(addFavoriteList(defaultData(), 'Movies'))
    const id = d.favorites[0].id
    d = addFavoriteGroup(d, id, 'iPhone games')
    const g = d.favorites[0].groups![0].id
    d = addFavorite(addFavorite(addFavorite(d, id, 'Dune'), id, 'Up'), id, 'Coco', g)
    return { d, id, g }
  }
  it('keeps a subtitle as typed, and takes one away without its titles', () => {
    const { d, id, g } = make()
    expect(d.favorites[0].groups![0].name).toBe('iPhone games')
    const e = ungroupFavorites(d, id, g)
    expect([e.favorites[0].items, e.favorites[0].groups]).toEqual([['Dune', 'Up', 'Coco'], []])
  })
  it('turns down a name that is in the list already, and allows a change of capitals', () => {
    const { d, id, g } = make()
    expect(renameFavoriteAt(d, id, 0, 'coco')).toBe(d)
    expect(renameFavoriteAt(d, id, 0, ' ')).toBe(d)
    expect(renameFavoriteAt(d, id, 0, 'DUNE').favorites[0].items).toEqual(['DUNE', 'Up'])
    expect([favoriteIn(d, id, 'up'), favoriteIn(d, id, 'COCO'), favoriteIn(d, id, 'Jaws')]).toEqual(['Movies', 'iPhone games', null])
    expect(moveFavoriteTo(d, id, 'Up', undefined, g).favorites[0].groups![0].items).toEqual(['Coco', 'Up'])
  })
  it('deletes one of two doubles by its place', () => {
    const { d, id } = make()
    const twice = { ...d, favorites: [{ ...d.favorites[0], items: ['Up', 'Dune', 'Up'] }] }
    expect(removeFavoriteAt(twice, id, 2).favorites[0].items).toEqual(['Up', 'Dune'])
  })
  it('takes one thing a line, semicolons and all', () => {
    expect(splitLines('Yes; No\n\n Dune \ndune')).toEqual(['Yes; No', 'Dune'])
    expect(splitList('a; b\nc')).toEqual(['a; b', 'c'])
    expect(splitList('a; b; A')).toEqual(['a', 'b'])
  })
  it('Remind me never shows the same one twice running', async () => {
    vi.stubGlobal('AudioContext', class {})
    const { another } = await import('./senses')
    const all = [{ name: 'Up', list: 'Movies' }, { name: 'Dune', list: 'Movies' }]
    for (const x of [0, 0.4, 0.99]) expect(another(all, all[0], () => x)).toBe(all[1])
    expect(another([all[0]], all[0])).toBe(all[0])
  })
  it('a list opened from a tool knows which title', () => expect(favLink('l', 'Up')).toEqual({ name: 'favorite', id: 'l', item: 'Up' }))
})

describe('the sensory profile', () => {
  it("says a level wasn't set until it is, even at the starting one", () => {
    const s = sensoryFrom([])
    expect(profileRows(s).every((x) => x.level === undefined)).toBe(true)
    expect(profileText(profileRows(s))).toContain('Sound: not set')
    const t = setLevel(s, 'Sound', 2)
    expect([levelSet(t, 'Sound'), levelSet(t, 'Light'), profileRows(t)[0].level]).toEqual([true, false, 2])
    // saved by an older version: only what was moved says something
    expect(levelSet({ levels: { ...s.levels, Touch: 4 }, items: [] }, 'Touch')).toBe(true)
    expect(setLevel(t, 'Sound', 9).levels.Sound).toBe(4)
  })
})

it('only a thing called Noise or White noise plays as white noise', () => {
  for (const n of ['Noise', 'white noise ']) expect(playable(n, 'Sound')).toEqual({ sound: 'noise', color: 0 })
  for (const n of ['Crowd noise', 'Background noise', 'Loud noises']) expect(playable(n, 'Sound')).toBeNull()
  expect(playable('Brown noise')).toEqual({ sound: 'noise', color: 70 })
})

it('a text to 911 or 988 starts by saying why', () => expect(textLink('911', TEXT_LINE)).toBe("sms:911?&body=I%20can't%20talk%20right%20now.%20Please%20text%20me."))

describe('half-typed text', () => {
  it('goes in with a save, comes back, and is gone once saved', () => {
    forgetTyped()
    const r = emptyRedesign()
    expect(withTyped(r)).toBe(r)
    keepTyped('feel:x', 'tight chest')
    const kept = withTyped(r)
    expect(kept.typed).toEqual({ 'feel:x': 'tight chest' })
    expect(withTyped(kept)).toBe(kept)
    forgetTyped() // locked
    expect(typedIn(kept, 'feel:x')).toBe('tight chest')
    keepTyped('feel:x', null)
    expect(typedIn(kept, 'feel:x')).toBeUndefined()
    expect('typed' in withTyped(kept)).toBe(false)
    forgetTyped()
  })
})
