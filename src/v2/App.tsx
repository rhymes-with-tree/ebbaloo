import { useEffect, useState } from 'preact/hooks'
import { Backup, inIPhoneSafari } from '../app'
import { SENSE_NAMES } from './extras'
import { FavList, FavShelf, SensoryPage, sensoryOf } from './senses'
import { Bullseye, ExercisePage, FeelingPage, FeelingsPage, PracticePage, PracticeToday, ValueSort, ValuesPage } from './inner'
import { StimFull, StimHome, optsFor } from './stim'
import { drops, isMode } from './drops'
import { birdsongFrom } from './melodies'
import { WordHelp, lockWordsOf, setLockWords } from './words'
import { BodyPage } from './bodyPage'
import { SoundPage } from './sounds'
import { SOUNDS } from './sound'
import { TimerPage } from './timerPage'
import { takeFinished, useTimer } from './timer'
import { Meals, RoutinePage, Routines, Sleep, stepsDone } from './daily'
import { backedUp, type Data } from '../model'
import { checkDevice, hasPassword, open, retry, save, saveState, watchSaves, type SaveState } from '../store'
import type { Locked } from '../lock'
import { CopiesSection } from './copiesPage'
import { LockScreen, PasswordSection, SaveProblem, Unreadable } from './lockPage'
import { backupIsDue, newSinceBackup, removeEvent, saveEvent, whatsLogged, withRedesign, type Data2, type Redesign } from './data'
import { RecordPage } from './recordPage'
import { ProfilePage } from './profilePage'
import { CycleCalendar, CycleChart } from './cyclePages'
import { EventLog, ForPats, forNames, Home, ItemList, ItemPage, LogScreen, PatPage, Patterns, Soon, Tools, ToolsFor, type Ctx, type Screen } from './pages'
import { FirstVisit } from './firstVisits'
import { SkillPage, SkillsPage } from './skills'
import { ActivityPage, LifeList } from './lifePages'
import { PackPage, Packing } from './packingPage'
import { EntryPage, JournalPage } from './journalPages'
import { closeTop } from './overlay'
import { peopleOf, setLockContacts } from './urgent'
import { onFirstVisit, onVisit, restart } from './onboard'
import './v2.css'

/** How many pages to keep on the next back step, when jumping back several at once. */
let popTo: number | null = null

type Full = Data2 & { redesign: Redesign }

export function App() {
  const [data, setData] = useState<Full | null>(null)
  const [stack, setStack] = useState<Screen[]>([{ name: 'home' }])
  const [undo, setUndo] = useState<{ text: string; before: Full; at: number } | null>(null)
  /** The opening screen: Stellyn's wordmark for about a second each time the app opens (picked 2026-12-25). */
  const [splash, setSplash] = useState<'on' | 'fading' | 'off'>('on')
  useEffect(() => {
    const a = setTimeout(() => setSplash((x) => (x === 'on' ? 'fading' : x)), 1000)
    const b = setTimeout(() => setSplash('off'), 1400)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  const opening = splash !== 'off' && (
    <div class={`splash${splash === 'fading' ? ' fading' : ''}`} role="img" aria-label="ebbaloo" onClick={() => setSplash('off')}>
      <div class="splash-in">
        <img class="splash-word" src={`${import.meta.env.BASE_URL}wordmark.svg`} alt="" />
        <img class="splash-bird" src={`${import.meta.env.BASE_URL}bird.svg`} alt="" />
      </div>
    </div>
  )

  const [locked, setLocked] = useState<Locked | null>(null)
  const [unreadable, setUnreadable] = useState<{ error: boolean } | null>(null)
  const [saving, setSaving] = useState<SaveState>(saveState())
  useEffect(() => watchSaves(setSaving), [])
  const start = (d: Data) => {
    let full: Full
    // Data this version trips over is left alone, with a way back, rather than a blank screen.
    try { full = withRedesign(d) } catch { setLocked(null); setUnreadable({ error: false }); return }
    // A new day brings a new person's next stepping stone.
    const o = full.redesign.onboard
    if (o && onVisit(o) !== o) full = { ...full, redesign: { ...full.redesign, onboard: onVisit(o) } }
    if (full !== d) save(full)
    setLocked(null)
    setData(full)
  }
  useEffect(() => {
    open().then((o) => 'locked' in o ? setLocked(o.locked)
      : 'unreadable' in o ? setUnreadable({ error: o.unreadable instanceof Error || o.unreadable instanceof DOMException })
      : start(o.data)).catch(() => setUnreadable({ error: false }))
  }, [])
  // With a password on, being away 5 minutes or more locks the app again (it opens fresh, asking for the password).
  useEffect(() => {
    let away = 0
    const on = () => {
      if (document.hidden) { away = Date.now(); return }
      if (away && hasPassword() && Date.now() - away >= 5 * 60_000) location.reload()
      // another tab may have saved while this one was out of sight
      else checkDevice()
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  // Urgent help on the lock screen shows the same people as inside.
  const people = JSON.stringify(data ? peopleOf(data.redesign) : [])
  useEffect(() => { if (data) setLockContacts(JSON.parse(people)) }, [!data, people])
  // So do the word groups they ticked for it. With no password there's no lock screen, so nothing is kept outside.
  const onLock = JSON.stringify(data && hasPassword() ? lockWordsOf(data) : [])
  useEffect(() => { if (data) setLockWords(JSON.parse(onLock)) }, [!data, onLock])
  // A timed routine's steps are saved as done when their time ends, whatever page is open.
  useTimer()
  useEffect(() => {
    const f = data && takeFinished()
    if (!f) return
    const mark = (d: Full): Full => { const r = stepsDone(d.redesign, f.owner, f.steps); return r === d.redesign ? d : { ...d, redesign: r } }
    const next = mark(data)
    if (next === data) return
    setData(next)
    setUndo((u) => u && { ...u, before: mark(u.before) })
    save(next)
  })
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 15000)
    return () => clearTimeout(t)
  }, [undo])
  // The phone's back gesture steps back through pages instead of leaving the app.
  useEffect(() => {
    const onPop = () => {
      // Back closes an open panel or a word filling the screen first; the page's own step in the history goes back in place.
      if (popTo === null && closeTop()) { history.pushState({ moved: true }, ''); return }
      setStack((s) => {
        const keep = popTo ?? s.length - 1
        popTo = null
        return keep >= 1 ? s.slice(0, keep) : s
      })
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && closeTop()) e.preventDefault() }
    addEventListener('popstate', onPop)
    addEventListener('keydown', onKey)
    return () => { removeEventListener('popstate', onPop); removeEventListener('keydown', onKey) }
  }, [])
  if (unreadable) return <><Unreadable error={unreadable.error} />{opening}</>
  if (locked) return <><LockScreen onOpen={start} onUnreadable={() => { setLocked(null); setUnreadable({ error: false }) }} />{opening}</>
  if (!data) return <><main class="pg" aria-busy="true" />{opening}</>

  /** Saves, and shows the Undo bar (with "Saved", "Event deleted" and so on) only once the change is really on the device. */
  const keep = (next: Full, text?: string) => {
    setData(next)
    setUndo(null)
    const before = data
    save(next).then((ok) => { if (ok && text) setUndo({ text, before, at: Date.now() }) })
  }
  const update = (d: Data) => keep(withRedesign(d))
  const setR = (r: Redesign, text?: string) => keep({ ...data, redesign: r }, text)
  const go = (s: Screen) => { history.pushState({ moved: true }, ''); setStack([...stack, s]); setUndo(null) }
  const back = () => { setUndo(null); if (stack.length > 1) history.back() }
  /** Leaves the log and anything it was started from that no longer applies, landing on the Event Log. */
  const toEvents = () => {
    const at = stack.findIndex((s) => s.name === 'events')
    if (at >= 0) { popTo = at + 1; history.go(at - (stack.length - 1)); return }
    history.replaceState(null, '')
    setStack([...stack.slice(0, -1), { name: 'events' }])
  }
  // Birdsong's loop plays on any page, and the ♪ panel offers its saved melodies: keep both in step with its settings
  birdsongFrom(optsFor(data.redesign.stim, drops), (o) => setR({ ...data.redesign, stim: { ...data.redesign.stim, drops: o } }))
  const ctx: Ctx = { r: data.redesign, set: setR, go, back, app: { favs: data.favorites, sensory: sensoryOf(data.redesign, data),
    unsaved: backupIsDue(data) ? newSinceBackup(data) : 0,
    homeNote: !data.homeScreenNoteDone && inIPhoneSafari() ? { logged: whatsLogged(data).n > 0, done: () => update({ ...data, homeScreenNoteDone: true }) } : undefined } }
  const screen = stack[stack.length - 1]
  const undoable = (d: Data, text: string) => keep(withRedesign(d), text)

  const view = (() => {
    switch (screen.name) {
      case 'home': return onFirstVisit(data.redesign.onboard) ? <FirstVisit r={data.redesign} set={setR} /> : <Home ctx={ctx} />
      case 'list': return <ItemList key={screen.kind} ctx={ctx} kind={screen.kind} />
      case 'item': return <ItemPage key={screen.id} ctx={ctx} id={screen.id} />
      case 'patterns': return <Patterns ctx={ctx} />
      case 'pat': {
        // Offer to move Not sure yet events in only when the pattern is first opened, not on coming back to it.
        const fresh = screen.fresh
        screen.fresh = false
        return <PatPage key={screen.id} ctx={ctx} id={screen.id} fresh={fresh} />
      }
      case 'tools': return <Tools ctx={ctx} />
      case 'toolsFor': return <ToolsFor key={screen.pat ?? screen.feel ?? 'all'} ctx={ctx} pat={screen.pat} feel={screen.feel} edit={screen.edit} />
      case 'events': return <EventLog ctx={ctx} />
      case 'log':
        return <LogScreen key={screen.ev.id} ctx={ctx} start={screen.ev} isNew={screen.isNew}
          onSave={(e) => { setR(saveEvent(data.redesign, e), screen.isNew ? 'Saved' : undefined); toEvents() }}
          onDelete={(e) => { setR(removeEvent(data.redesign, e.id), 'Event deleted'); toEvents() }} />
      case 'soon': return <Soon section={screen.section} back={back} />
      case 'words': return <WordHelp data={data} update={update} undoable={undoable} back={back} />
      case 'stim': return <StimHome saved={data.redesign.stim} back={back} open={(id) => go({ name: 'stimFull', id })} openSound={(id) => go({ name: 'sound', id })} />
      case 'timer': return <TimerPage ctx={ctx} />
      case 'routines': return <Routines ctx={ctx} />
      case 'routine': return <RoutinePage key={screen.id} ctx={ctx} id={screen.id} />
      case 'record': return <RecordPage key={screen.id} ctx={ctx} id={screen.id} />
      case 'packing': return <Packing ctx={ctx} />
      case 'cycleChart': return <CycleChart ctx={ctx} />
      case 'cycleCal': return <CycleCalendar key={screen.month ?? ''} ctx={ctx} month={screen.month} />
      case 'pack': return <PackPage key={screen.id} ctx={ctx} id={screen.id} />
      case 'journal': return <JournalPage ctx={ctx} />
      case 'entry': return <EntryPage key={screen.id} ctx={ctx} id={screen.id} pre={screen.pre} />
      case 'meals': return <Meals ctx={ctx} />
      case 'sleep': return <Sleep ctx={ctx} />
      case 'sound': return <SoundPage id={screen.id} back={back}
        extra={<ForPats ctx={ctx} thing={{ name: SOUNDS.find((x) => x.id === screen.id)?.name ?? screen.id, link: { name: 'sound', id: screen.id } }} />} />
      case 'stimFull':
        return <StimFull id={screen.id} saved={data.redesign.stim} close={back}
          extra={(st) => {
            // named, so it's clear this tags the whole stim (Birdsong's scales are tagged on their own row under Scale)
            return <ForPats key={st.id} compact label={`${st.name} is a tool for`} ctx={ctx} thing={{ name: st.name, link: { name: 'stimFull', id: st.id } }} />
          }}
          // one row under Birdsong's Scale: the scale's own word, and the patterns or feelings it's for (it opens Birdsong in that scale)
          tagWord={(st, val, _label, word) => <ForPats key={`${st.id}:${val}`} compact label={`This ${isMode(val) ? 'mode' : 'scale'} is a tool for`} ctx={ctx} word={word}
            thing={{ name: `${st.name} · ${val}`, link: { name: 'stimFull', id: `${st.id}:${val}` } }} />}
          variantNames={(st, val) => forNames(ctx, { name: `${st.name} · ${val}`, link: { name: 'stimFull', id: `${st.id}:${val}` } })}
          tagSong={(song) => <ForPats key={song.id} compact label="This Birdsong melody is a tool for" ctx={ctx} thing={{ name: `Birdsong · ${song.name}`, link: { name: 'stimFull', id: `drops:song:${song.id}` } }} />}
          setOpts={(id, o) => setR({ ...data.redesign, stim: { ...data.redesign.stim, [id]: o } })}
          go={(id) => { history.replaceState(null, ''); setStack([...stack.slice(0, -1), { name: 'stimFull', id }]) }} />
      case 'profile': return <ProfilePage ctx={ctx} />
      case 'senses': return <SensoryPage ctx={ctx} data={data} />
      case 'sense': return <SensoryPage key={screen.id} ctx={ctx} data={data} only={SENSE_NAMES.find((n) => n === screen.id)} />
      case 'favorites': return <FavShelf data={data} update={update} undoable={undoable} back={back} open={(id) => go({ name: 'favorite', id })} />
      case 'favorite': return <FavList key={screen.id} id={screen.id} data={data} update={update} undoable={undoable} back={back} ctx={ctx} />
      case 'values': return <ValuesPage ctx={ctx} />
      case 'valueSort': return <ValueSort ctx={ctx} />
      case 'bullseye': return <Bullseye ctx={ctx} />
      case 'practice': return <PracticePage ctx={ctx} />
      case 'practiceToday': return <PracticeToday ctx={ctx} />
      case 'exercise': return <ExercisePage key={screen.id} ctx={ctx} id={screen.id} />
      case 'life': return <LifeList ctx={ctx} />
      case 'activity': return <ActivityPage key={screen.id} ctx={ctx} id={screen.id} />
      case 'skills': return <SkillsPage ctx={ctx} />
      case 'skill': return <SkillPage key={screen.id} ctx={ctx} id={screen.id} />
      case 'feelings': return <FeelingsPage ctx={ctx} place={screen} />
      case 'body': return <BodyPage ctx={ctx} />
      case 'feeling': return <FeelingPage key={screen.core + screen.word} ctx={ctx} core={screen.core} word={screen.word} />
      case 'backup': return <div class="app"><Backup data={data} onBack={back} onSaved={() => update(backedUp(data))} onImport={(d) => { undoable(d, 'Backup restored'); back() }}>
        <CopiesSection />
        <PasswordSection data={data} />
        <section class="backup-steps" aria-labelledby="first-steps">
          <h2 id="first-steps">First-visit steps</h2>
          <p class="muted">See the welcome steps again. Nothing you've added is changed or removed.</p>
          <button class="secondary" onClick={() => { setR(restart(data.redesign)); setStack([{ name: 'home' }]) }}>Show the first-visit steps</button>
        </section>
      </Backup></div>
    }
  })()

  return (
    <>
      {view}
      {opening}
      {saving === 'failed' || saving === 'stale' ? <SaveProblem state={saving} onRetry={retry} /> : undo && (
        <div class="undo-bar" role="status" key={undo.at}>
          <span>{undo.text}</span>
          <button onClick={() => { setData(undo.before); save(undo.before); setUndo(null) }}>Undo</button>
          <button class="undo-x" aria-label="Dismiss" onClick={() => setUndo(null)}>✕</button>
        </div>
      )}
    </>
  )
}
