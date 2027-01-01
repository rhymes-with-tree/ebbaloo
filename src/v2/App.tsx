import { useEffect, useRef, useState } from 'preact/hooks'
import { Backup, inIPhoneSafari } from '../app'
import { SENSE_NAMES } from './extras'
import { FavList, FavShelf, SensoryPage, sensoryOf } from './senses'
import { Bullseye, ExercisePage, FeelingPage, FeelingsPage, PracticePage, PracticeToday, ValueSort, ValuesPage } from './inner'
import { StimFull, StimHome, optsFor } from './stim'
import { drops, foldVolume, isMode } from './drops'
import type { Opts } from './stims'
import { birdsongFrom, songsOf } from './melodies'
import { WordHelp, clearTyped, lockWordsOf, setLockWords } from './words'
import { BodyPage } from './bodyPage'
import { SoundPage } from './sounds'
import { SOUNDS } from './sound'
import { TimerPage } from './timerPage'
import { busy, takeFinished, timerState, useTimer } from './timer'
import { Meals, RoutinePage, Routines, Sleep, nameRun, stepsDone } from './daily'
import type { Data } from '../model'
import { checkDevice, copyRefused, hasPassword, keepCopy, lockNow, open, retry, save, saveState, watchSaves, type SaveState } from '../store'
import type { Locked } from '../lock'
import { CopiesSection, VersionSection } from './copiesPage'
import { LockScreen, PasswordSection, SaveProblem, Unreadable } from './lockPage'
import { backupIsDue, dropLinked, lovedCount, newSinceBackup, removeEvent, saveEvent, whatsLogged, withBackup, withRedesign, type Data2, type Redesign } from './data'
import { RecordPage } from './recordPage'
import { NightsPage } from './nightsPage'
import { ProfilePage } from './profilePage'
import { CycleCalendar, CycleChart } from './cyclePages'
import { EventLog, ForPats, forNames, Home, ItemList, ItemPage, LogScreen, PatPage, Patterns, Soon, Tools, ToolsFor, type Ctx, type Screen } from './pages'
import { FirstVisit } from './firstVisits'
import { SkillPage, SkillsPage } from './skills'
import { ActivityPage, LifeList } from './lifePages'
import { PackPage, Packing } from './packingPage'
import { EntryPage, JournalPage } from './journalPages'
import { closeTop } from './overlay'
import { UndoBar } from './undoBar'
import { findSpot, spotOf, type Spot } from './spot'
import { onNav } from './runPie'
import { setVolume, volSet } from './sound'
import { onLockNow } from './lockApp'
import { forgetTyped, withTyped } from './typed'
import { peopleOf, setLockContacts } from './urgent'
import { onFirstVisit, onVisit, restart } from './onboard'
import './v2.css'

/** With a password on: how long away, or untouched, before it locks. */
const LOCK_AFTER = 5 * 60_000

/** How many pages to keep on the next back step, when jumping back several at once. */
let popTo: number | null = null

type Full = Data2 & { redesign: Redesign }

export function App() {
  const [data, setData] = useState<Full | null>(null)
  const [stack, setStack] = useState<Screen[]>([{ name: 'home' }])
  const [undo, setUndo] = useState<{ text: string; at: number; before?: Full; /** For what isn't saved data. */ back?: () => void } | null>(null)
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
  /** The newest data, for what runs outside a page's own turn (going out of sight, locking). */
  const latest = useRef<Full | null>(null)
  latest.current = data
  /** Saves text that's typed in a box and not saved yet, along with everything else. */
  const saveTyped = () => {
    const d = latest.current
    const r = d && withTyped(d.redesign)
    if (!d || !r || r === d.redesign) return
    latest.current = { ...d, redesign: r }
    setData(latest.current)
    save(latest.current)
  }
  /** Shown over an open app the first time it couldn't keep a copy before updating. */
  const [noCopy, setNoCopy] = useState(false)
  /** The last backup before the one just saved, in case that file didn't turn up. */
  const beforeBackup = useRef<Pick<Data, 'lastBackup' | 'backupHad' | 'backupEvents'>>({})
  /** What a restored backup didn't bring, shown on the Backup page until it's left. */
  const [restored, setRestored] = useState(0)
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
    if (copyRefused()) setNoCopy(true)
  }
  /** Puts the lock screen in the app's place, once everything is saved. A sound or a timer that's going goes on. */
  const lockApp = async () => {
    if (!hasPassword() || !latest.current) return
    // leaving a box saves it, where boxes save on leaving
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    saveTyped()
    const l = await lockNow()
    if (!l) { if (saveState() === 'stale') location.reload(); return }
    forgetTyped(); clearTyped()
    setUndo(null); setRestored(0); setData(null); setStack([{ name: 'home' }]); setLocked(l)
  }
  useEffect(() => onLockNow(lockApp), [])
  useEffect(() => {
    open().then((o) => 'locked' in o ? setLocked(o.locked)
      : 'unreadable' in o ? setUnreadable({ error: o.unreadable instanceof Error || o.unreadable instanceof DOMException })
      : start(o.data)).catch(() => setUnreadable({ error: false }))
  }, [])
  /** The page that's open, for the lock below. */
  const at = useRef('home')
  at.current = stack[stack.length - 1].name
  // Out of sight: what's typed is saved, and with a password on the page is covered, so the app switcher doesn't show it.
  // Away 5 minutes or more, or with nothing touched that long, it locks again.
  useEffect(() => {
    let away = 0, touched = Date.now()
    const root = document.documentElement
    const on = () => {
      if (document.hidden) {
        away = Date.now()
        if (hasPassword()) {
          root.setAttribute('data-cover', '')
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        }
        saveTyped()
        if (latest.current?.redesign.lockSoon) lockApp()
        return
      }
      const long = away && Date.now() - away >= LOCK_AFTER
      touched = Date.now()
      if (long && hasPassword()) lockApp().then(() => root.removeAttribute('data-cover'))
      else {
        root.removeAttribute('data-cover')
        // another tab may have saved while this one was out of sight
        checkDevice()
      }
    }
    const touch = () => { touched = Date.now() }
    // A timer being watched or a stim filling the screen is in use without being touched.
    const idle = setInterval(() => {
      if (document.hidden || Date.now() - touched < LOCK_AFTER || !hasPassword() || (busy() && timerState().running) || at.current === 'stimFull') return
      touched = Date.now()
      lockApp()
    }, 15_000)
    const TOUCHES = ['pointerdown', 'keydown', 'input', 'wheel', 'scroll'] as const
    document.addEventListener('visibilitychange', on)
    addEventListener('pagehide', saveTyped)
    for (const t of TOUCHES) addEventListener(t, touch, { capture: true, passive: true })
    return () => {
      clearInterval(idle)
      document.removeEventListener('visibilitychange', on)
      removeEventListener('pagehide', saveTyped)
      for (const t of TOUCHES) removeEventListener(t, touch, { capture: true })
    }
  }, [])
  // Urgent help on the lock screen shows the same people as inside.
  const people = JSON.stringify(data ? peopleOf(data.redesign) : [])
  useEffect(() => { if (data) setLockContacts(JSON.parse(people)) }, [!data, people])
  // So do the word groups they ticked for it. With no password there's no lock screen, so nothing is kept outside.
  const onLock = JSON.stringify(data && hasPassword() ? lockWordsOf(data) : [])
  useEffect(() => { if (data) setLockWords(JSON.parse(onLock)) }, [!data, onLock])
  // A timer that's going shows as a small pie on every page but its own.
  const nav = useRef<{ at: () => Screen; go: (s: Screen) => void } | null>(null)
  useEffect(() => onNav({ at: () => nav.current?.at(), go: (s) => nav.current?.go(s) }), [])
  // One that was going when the app closed gets its names and sounds back.
  useEffect(() => { if (data) nameRun(data.redesign) }, [!data])
  // Birdsong had two volumes that multiplied. What they came to goes into the one that's left, so nothing gets louder.
  const birdVol = data?.redesign.stim?.drops?.Volume
  useEffect(() => {
    if (!data || birdVol === undefined) return
    setVolume('birdsong', Math.min(1, foldVolume(Number(birdVol), volSet('birdsong'))))
    const { Volume: _, ...o } = data.redesign.stim!.drops
    const next = { ...data, redesign: { ...data.redesign, stim: { ...data.redesign.stim, drops: o } } }
    latest.current = next
    setData(next)
    save(next)
  }, [birdVol])
  // A timed routine's steps are saved as done when their time ends, whatever page is open.
  useTimer()
  useEffect(() => {
    const f = data && takeFinished()
    if (!f) return
    const mark = (d: Full): Full => { const r = stepsDone(d.redesign, f.owner, f.steps); return r === d.redesign ? d : { ...d, redesign: r } }
    const next = mark(data)
    if (next === data) return
    setData(next)
    setUndo((u) => u && (u.before ? { ...u, before: mark(u.before) } : u))
    save(next)
  })
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 15000)
    return () => clearTimeout(t)
  }, [undo])
  /** What was pressed to leave each page, by how deep the page is, so coming back lands on it. */
  const leftAt = useRef<Record<number, Spot | null>>({})
  const deep = useRef(1)
  useEffect(() => {
    const was = deep.current
    deep.current = stack.length
    if (stack.length >= was) return
    const spot = leftAt.current[stack.length]
    // after the page has drawn and put the focus on its title
    const t = requestAnimationFrame(() => {
      const el = spot && findSpot(spot)
      if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }) } else if (document.activeElement === document.body) document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(t)
  }, [stack])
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
  if (!data) nav.current = null
  if (locked) return <><LockScreen onOpen={start} onUnreadable={() => { setLocked(null); setUnreadable({ error: false }) }} />{opening}</>
  if (!data) return <><main class="pg" aria-busy="true" />{opening}</>

  /** Saves, and shows the Undo bar (with "Saved", "Event deleted" and so on) only once the change is really on the device. */
  const keep = (to: Full, text?: string) => {
    const r = withTyped(to.redesign)
    const next = r === to.redesign ? to : { ...to, redesign: r }
    latest.current = next
    setData(next)
    setUndo(null)
    const before = data
    save(next).then((ok) => { if (ok && text) setUndo({ text, before, at: Date.now() }) })
  }
  const update = (d: Data) => keep(withRedesign(d))
  const setR = (r: Redesign, text?: string) => keep({ ...data, redesign: r }, text)
  const go = (s: Screen) => { leftAt.current[stack.length] = spotOf(document.activeElement); history.pushState({ moved: true }, ''); setStack([...stack, s]); setUndo(null) }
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
  /** Saves a stim's settings. A Birdsong melody that's gone takes its tool with it. */
  const setStim = (id: string, o: Opts, text?: string) => {
    const was = data.redesign.stim?.[id]
    const r: Redesign = { ...data.redesign, stim: { ...data.redesign.stim, [id]: o } }
    const gone = id === 'drops' && was ? songsOf(was).filter((s) => !songsOf(o).some((x) => x.id === s.id)) : []
    setR(gone.reduce((acc, s) => dropLinked(acc, { name: 'stimFull', id: `drops:song:${s.id}` }), r), text)
  }
  nav.current = { at: () => stack[stack.length - 1], go }
  const ctx: Ctx = { r: data.redesign, set: setR, go, back, offer: (text, back) => setUndo({ text, back, at: Date.now() }), app: { favs: data.favorites, sensory: sensoryOf(data.redesign, data),
    unsaved: backupIsDue(data) ? newSinceBackup(data) : 0,
    homeNote: !data.homeScreenNoteDone && inIPhoneSafari() ? { logged: whatsLogged(data).n > 0 || lovedCount(data) > 0, done: () => update({ ...data, homeScreenNoteDone: true }) } : undefined } }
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
          setOpts={setStim}
          go={(id) => { history.replaceState(null, ''); setStack([...stack.slice(0, -1), { name: 'stimFull', id }]) }} />
      case 'nights': return <NightsPage ctx={ctx} />
      case 'profile': return <ProfilePage ctx={ctx} />
      case 'senses': return <SensoryPage ctx={ctx} data={data} />
      case 'sense': return <SensoryPage key={screen.id} ctx={ctx} data={data} only={SENSE_NAMES.find((n) => n === screen.id)} />
      case 'favorites': return <FavShelf data={data} update={update} undoable={undoable} back={back} open={(id) => go({ name: 'favorite', id })} />
      case 'favorite': return <FavList key={screen.id} id={screen.id} item={screen.item} data={data} update={update} undoable={undoable} back={back} ctx={ctx} />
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
      case 'backup': return <div class="app"><Backup data={data} onBack={() => { setRestored(0); back() }} onSaved={() => { beforeBackup.current = { lastBackup: data.lastBackup, backupHad: data.backupHad, backupEvents: data.backupEvents }; update(withBackup(data)) }}
        onNotSaved={() => update({ ...data, ...beforeBackup.current })}
        onImport={async (d, without) => {
          if (!without && !(await keepCopy('restore'))) return false
          // the Home Screen note is about this device, not the one the backup came from
          const { homeScreenNoteDone: _, ...rest } = d
          undoable(rest, 'Backup restored')
          setRestored(restored + 1)
          return true
        }}
        restored={restored > 0 && <div class="intro" role="status">
          <p><b>Your backup is restored.</b> What was here before is under Copies on this device.</p>
          <p>{hasPassword() ? 'This device keeps the password it has.' : "This device has no password yet. A backup doesn't bring one with it. You can add one below."} Dark mode and sound settings don't come across either, so set those here again.</p>
        </div>}>
        <CopiesSection key={restored} />
        <PasswordSection data={data} soon={data.redesign.lockSoon} setSoon={(on) => setR({ ...data.redesign, lockSoon: on || undefined })} onLock={lockApp} />
        <VersionSection />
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
      {saving === 'failed' || saving === 'stale' ? <SaveProblem state={saving} onRetry={retry} /> : undo
        ? <UndoBar key={undo.at} text={undo.text} onClose={() => setUndo(null)} onUndo={() => {
          if (undo.before) { latest.current = undo.before; setData(undo.before); save(undo.before) }
          undo.back?.()
          setUndo(null)
        }} />
        : noCopy && <div class="undo-bar save-problem" role="alert">
          <span>Ebbaloo updated, but this device couldn't keep a copy of what's here first. Save a backup file.</span>
          <button onClick={() => { setNoCopy(false); go({ name: 'backup' }) }}>Backup</button>
          <button class="undo-x" aria-label="Dismiss" onClick={() => setNoCopy(false)}>✕</button>
        </div>}
    </>
  )
}
