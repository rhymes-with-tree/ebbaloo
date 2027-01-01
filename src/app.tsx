import { Fragment } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import {
  EFFECTS, SENSES, addFavorite, addFavoriteList, moveFavorite, removeFavorite, removeFavoriteList, addFavoriteGroup, moveFavoriteGroup, removeFavoriteGroup, renameFavoriteGroup, moveFavoriteTo, favoriteCount, type FavoriteList, type FavoriteGroup, SEVERITIES, addSenseItem, cleanNotes, prefOf, removeSenseItem, senseGroupItems, setSensePref, effectLabel, severityLabel, effectPattern, evidence, hasExamples, newId, STARTERS, vocabulary, withoutExamples,
  type Data, type Effect, type SensePref, type Entry, type NoteSection, type Pattern, type Severity, type Tracker,
  WORD_COLORS, WORD_GLYPHS, WORD_SIZES, addWord, addWordCategory, editWord, moveWord, moveWordCategory, moveWordTo, recolorWordCategory,
  removeWord, removeWordCategory, renameWordCategory, styleWord, wordGroups, wordRows, WORD_TEMPLATES, applyWordTemplate, type Word, type WordCategory,
  addTrackerWord, moveTrackerWord, removeTrackerWord, rememberWords, renameTrackerWord, trackerWords, type WordSection,
  activeTrackers, removeTracker, suggestPatterns, keepSuggestion, dismissSuggestion, knownSupport, setKnownSupport, helpedCounts,
  addPlanStep, removePlanStep, movePlanStep, helpNowEntry, toggleStep, addPlan, removePlan, editPlan, planFor, type Plan,
  eventCount, unfinishedCount, helpNowOptions, suggestSupports, keepSupport, dismissSupport, backupDue,
  listOf, addToList, editListItem, filterList, sortList, listIdeas, keepIdea, dismissIdea, noteOnEvent, unnoteOnEvent, inCat, groupIn, groupsIn, leaveCat, onEvent, openEvent, inList, type ListItem, type ListKind,
} from './model'
import { lovedCount, whatsLogged, withBackup, withRedesign } from './v2/data'
import { exportFile, hasPassword, importFile, keepCopy, load, NeedsPassword, NOT_ONE, save } from './store'
import { ICON_NAMES, Icon, Plus } from './icons'

type Screen =
  | { name: 'home' }
  | { name: 'log'; entry: Entry; isNew: boolean }
  | { name: 'events'; only?: { ids: string[]; label: string } }
  | { name: 'patterns' }
  | { name: 'senses' }
  | { name: 'sense'; id: string }
  | { name: 'favorites' }
  | { name: 'favorite'; id: string }
  | { name: 'words'; back?: Screen }
  | { name: 'addTracker' }
  | { name: 'trackerWords'; id: string }
  | { name: 'backup' }
  | { name: 'notice'; entry: Entry }
  | { name: 'addPattern'; trackerId?: string }
  | { name: 'plan'; id: string; back?: Screen }
  | { name: 'plans' }
  | { name: 'helpNow'; entry?: Entry; planId?: string }

/** Removes, deletes and saves that can be taken back for a few seconds. */
type Undoable = (d: Data, text: string) => void

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const lc = (s: string) => s.toLowerCase()
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function App() {
  const [data, setData] = useState<Data | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [undo, setUndo] = useState<{ text: string; before: Data; at: number } | null>(null)

  useEffect(() => { load().then(setData) }, [])
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 15000)
    return () => clearTimeout(t)
  }, [undo])
  if (!data) return <main class="app" aria-busy="true" />

  const update = (d: Data) => { setData(d); save(d); setUndo(null) }
  const undoable: Undoable = (d, text) => { update(d); setUndo({ text, before: data, at: Date.now() }) }
  const home = () => setScreen({ name: 'home' })
  /** Logging starts from My Events, so a log goes back there. */
  const events = () => setScreen({ name: 'events' })
  const tracker = (id: string) => data.trackers.find((t) => t.id === id)

  const startLog = (t: Tracker) =>
    setScreen({ name: 'log', isNew: true, entry: { id: newId(), trackerId: t.id, at: new Date().toISOString(), triggers: [], symptoms: [], tried: [] } })
  const editLog = (e: Entry) => setScreen({ name: 'log', isNew: false, entry: structuredClone(e) })
  const withEntry = (e: Entry) => {
    const rest = data.entries.filter((x) => x.id !== e.id)
    return rememberWords({ ...data, entries: [...rest, cleanNotes(e)].sort((a, b) => b.at.localeCompare(a.at)) }, e, data.entries.find((x) => x.id === e.id))
  }
  const saveEntry = (e: Entry) => {
    const { unfinished: _, ...done } = e
    update(withEntry(done))
    events()
  }
  /** Back from a log keeps what was tapped, with Undo; an untouched new log is dropped. */
  const leaveLog = (e: Entry, initial: Entry, isNew: boolean) => {
    const changed = JSON.stringify(cleanNotes(e)) !== JSON.stringify(cleanNotes(initial))
    const empty = !e.triggers.length && !e.symptoms.length && !e.tried.length && !Object.values(cleanNotes(e).notes ?? {}).length
    if (changed && !(isNew && empty)) undoable(withEntry(e), 'Saved')
    events()
  }
  const deleteEntry = (id: string) => { undoable({ ...data, entries: data.entries.filter((x) => x.id !== id) }, 'Event deleted'); events() }
  /** Help now starts an event when it opens, but saves it only once a step is checked. */
  const helpNow = (t: Tracker) => setScreen({ name: 'helpNow', entry: helpNowEntry(t.id), planId: planFor(data, t.id)?.id })
  /** A plan with no category saves its event under Not Sure Yet, or saves none if that category is gone. */
  const helpNowPlan = (p: Plan) => {
    const id = p.trackerId ?? (activeTrackers(data).some((t) => t.id === 'unsure') ? 'unsure' : '')
    setScreen({ name: 'helpNow', entry: helpNowEntry(id), planId: p.id })
  }
  const tickStep = (e: Entry, step: string, planId?: string) => {
    const cur = data.entries.find((x) => x.id === e.id) ?? e
    const next = toggleStep(cur, step)
    if (tracker(next.trackerId)) update({ ...data, entries: [next, ...data.entries.filter((x) => x.id !== e.id)].sort((a, b) => b.at.localeCompare(a.at)) })
    setScreen({ name: 'helpNow', entry: next, planId })
  }
  /** Opens a category's tools, making an empty list for it first if it has none (dropped again if left empty). */
  const openPlanFor = (trackerId: string, back: (planId: string) => Screen) => {
    const have = planFor(data, trackerId)
    if (have) return setScreen({ name: 'plan', id: have.id, back: back(have.id) })
    const [d, id] = addPlan(data, tracker(trackerId)?.name ?? '', trackerId)
    update(d)
    setScreen({ name: 'plan', id, back: back(id) })
  }

  const view = (() => {
    switch (screen.name) {
      case 'home':
        return <Home data={data} update={update} undoable={undoable} go={setScreen} />
      case 'log':
        return (
          <LogScreen key={screen.entry.id} data={data} initial={screen.entry} isNew={screen.isNew} update={update}
            onSave={saveEntry} onDelete={deleteEntry} onBack={(e) => leaveLog(e, screen.entry, screen.isNew)}
            onAddTracker={(t) => update({ ...data, trackers: [...data.trackers, t] })} />
        )
      case 'events':
        return <Events data={data} only={screen.only} onEdit={editLog} onPick={startLog} go={setScreen} update={update} undoable={undoable} onNotice={(entry) => setScreen({ name: 'notice', entry })}
          onClear={() => setScreen({ name: 'events' })} onBack={screen.only ? () => setScreen({ name: 'patterns' }) : home} />
      case 'patterns':
        return <PatternsScreen data={data} update={update} undoable={undoable} onBack={home} onAdd={(trackerId) => setScreen({ name: 'addPattern', trackerId })}
          onShow={(ids, label) => setScreen({ name: 'events', only: { ids, label } })} onPlan={(id) => openPlanFor(id, () => ({ name: 'patterns' }))} />
      case 'plans':
        return <PlansScreen data={data} onBack={home} onOpen={(id) => setScreen({ name: 'plan', id, back: { name: 'plans' } })}
          onAdd={(name) => { const [d, id] = addPlan(data, name); update(d); setScreen({ name: 'plan', id, back: { name: 'plans' } }) }} />
      case 'plan': {
        /** Leaving a list with no tools in it drops the list, so peeking never leaves an empty one behind. */
        const back = () => {
          const p = (data.plans ?? []).find((x) => x.id === screen.id)
          if (p && !p.steps.length) update(removePlan(data, p.id))
          setScreen(screen.back ?? { name: 'plans' })
        }
        return <PlanScreen data={data} id={screen.id} update={update} undoable={undoable} onBack={back}
          onRemove={(p) => { undoable(removePlan(data, p.id), `${p.name} tools removed`); setScreen(screen.back ?? { name: 'plans' }) }} />
      }
      case 'helpNow': {
        const e = screen.entry, planId = screen.planId
        if (!e) return <HelpNowPick data={data} onBack={home} onPlan={helpNowPlan} onPick={(id) => helpNow(tracker(id)!)} />
        const plan = (data.plans ?? []).find((p) => p.id === planId)
        const cur = data.entries.find((x) => x.id === e.id) ?? e
        return <HelpNow data={data} plan={plan} entry={cur} onTick={(x, s) => tickStep(x, s, planId)} onDone={home}
          onBack={() => setScreen({ name: 'helpNow' })}
          onWords={() => setScreen({ name: 'words', back: { name: 'helpNow', entry: cur, planId } })}
          onWrite={() => (plan ? setScreen({ name: 'plan', id: plan.id, back: { name: 'helpNow', entry: cur, planId } })
            : e.trackerId ? openPlanFor(e.trackerId, (id) => ({ name: 'helpNow', entry: cur, planId: id })) : setScreen({ name: 'plans' }))} />
      }
      case 'senses':
        return <SensesScreen data={data} update={update} onBack={home} onOpen={(id) => setScreen({ name: 'sense', id })} />
      case 'sense':
        return <SenseScreen data={data} id={screen.id} update={update} onBack={() => setScreen({ name: 'senses' })} />
      case 'favorites':
        return <FavoritesScreen data={data} update={update} undoable={undoable} onBack={home} onOpen={(id) => setScreen({ name: 'favorite', id })} />
      case 'favorite':
        return <FavoriteScreen data={data} id={screen.id} update={update} undoable={undoable} onBack={() => setScreen({ name: 'favorites' })} />
      case 'words':
        return <WordsScreen data={data} update={update} undoable={undoable} onBack={() => setScreen(screen.back ?? { name: 'home' })} />
      case 'trackerWords':
        return <TrackerWordsScreen data={data} id={screen.id} update={update} onBack={events} />
      case 'notice':
        return (
          <NoticePattern data={data} entry={screen.entry} title={tracker(screen.entry.trackerId)?.name ?? 'Pattern'} good={tracker(screen.entry.trackerId)?.good}
            onBack={() => setScreen({ name: 'events' })}
            onSave={(p) => { update({ ...data, patterns: [...data.patterns, p] }); setScreen({ name: 'patterns' }) }} />
        )
      case 'addPattern': {
        const back = () => setScreen({ name: 'patterns' })
        const t = screen.trackerId ? tracker(screen.trackerId) : undefined
        if (!t) return <ChooseTracker title="Add a pattern" data={data} onBack={back} onPick={(id) => setScreen({ name: 'addPattern', trackerId: id })} />
        const v = vocabulary(data, t.id)
        const st = STARTERS[t.id]
        const merge = (mine: string[], extra: string[] = []) =>
          [...mine, ...extra.filter((x) => !mine.some((m) => same(m, x)))]
        const known: Entry = {
          id: '', trackerId: t.id, at: '', triggers: merge(v.triggers, st?.triggers),
          symptoms: merge(v.symptoms, st?.symptoms).map((name) => ({ name })),
          tried: merge([...new Set([...v.helped, ...v.tried])], st?.tried).map((name) => ({ name })),
        }
        return (
          <NoticePattern data={data} entry={known} title={t.name} good={t.good} free onBack={back}
            onSave={(p) => { update({ ...data, patterns: [...data.patterns, p] }); back() }} />
        )
      }
      case 'addTracker':
        return (
          <AddTracker onBack={events} onSave={(t) => { update({ ...data, trackers: [...data.trackers, t] }); events() }} />
        )
      case 'backup':
        return <Backup data={data} onBack={home} onSaved={() => update(withBackup(data))} onNotSaved={() => {}} onImport={async (d, without) => { if (!without && !(await keepCopy('restore'))) return false; update(d); home(); return true }} />
    }
  })()

  return (
    <>
      {view}
      {undo && (
        <div class="toast" role="status" key={undo.at}>
          <span>{undo.text}</span>
          <button class="toast-undo" onClick={() => { update(undo.before); setUndo(null) }}>Undo</button>
        </div>
      )}
    </>
  )
}

function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: preact.ComponentChildren }) {
  return (
    <header class="header">
      <div class="header-row">
        {onBack ? <button class="link" onClick={onBack}>‹ Back</button> : <span />}
        {right}
      </div>
      <h1>{title}</h1>
    </header>
  )
}

/** Safari on an iPhone or iPad can clear a site's data after 7 days without a visit; an app on the Home Screen keeps it. */
export const inIPhoneSafari = () => {
  const nav = navigator as Navigator & { standalone?: boolean }
  // iPads say they're a Mac; only their screens take several touches.
  const ipad = /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1
  return (ipad || /iPhone|iPad|iPod/.test(nav.userAgent)) && !nav.standalone && !matchMedia('(display-mode: standalone)').matches
}

/** Home: your tools and triggers, filtered by feeling and sense. Tap to note one on today's event; hold to change it. */
function Home({ data, update, undoable, go }: { data: Data; update: (d: Data) => void; undoable: Undoable; go: (s: Screen) => void }) {
  const [cat, setCat] = useState<string | null>(null)
  const [sense, setSense] = useState<string | null>(null)
  const [held, setHeld] = useState<{ kind: ListKind; id: string } | null>(null)
  const [adding, setAdding] = useState<{ kind: ListKind; group?: string } | null>(null)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [open, setOpen] = useState<ListKind | null>(null)
  const toFinish = unfinishedCount(data)
  const cats = activeTrackers(data).filter((t) => !t.good)
  const all = [...listOf(data, 'tools'), ...listOf(data, 'triggers')]
  const senses = SENSES.filter((x) => x.id === sense || all.some((i) => i.sense === x.id))
  const fallback = cats.find((t) => t.id === 'unsure')?.id ?? cats[0]?.id
  const recent = data.entries.find((e) => cats.some((t) => t.id === e.trackerId))?.trackerId
  const here = (cat && cats.some((t) => t.id === cat) ? cat : null) ?? recent ?? fallback
  const event = here ? openEvent(data, here) : undefined
  const hereName = cats.find((t) => t.id === here)?.name ?? ''
  const toggle = (kind: ListKind, item: ListItem) => {
    if (!here) return
    if (onEvent(event, kind, item.name)) update(unnoteOnEvent(data, kind, item.name, here))
    else update(noteOnEvent(data, kind, item.name, here))
  }
  const tags = { ...(sense ? { sense } : {}), ...(here ? { trackerId: here } : {}) }
  const heldItem = held && listOf(data, held.kind).find((x) => x.id === held.id)
  const recorded = event ? [...event.triggers, ...event.tried.map((t) => t.name)] : []

  const chipFor = (kind: ListKind, x: ListItem) => (
    <Holdable key={x.id} class="chip item" label={x.name} pressed={onEvent(event, kind, x.name)}
      onTap={() => toggle(kind, x)} onHold={() => setHeld({ kind, id: x.id })}>
      {x.name}
    </Holdable>
  )
  const adder = (kind: ListKind, group?: string) => (
    <ListAdder kind={kind} data={data} sense={sense} cat={here} group={group}
      onAdd={(n) => update(addToList(data, kind, n, { ...tags, ...(group ? { group } : {}) }))} onClose={() => setAdding(null)} />
  )

  const list = (kind: ListKind) => {
    const shown = sortList(data, kind, filterList(listOf(data, kind), here ?? undefined, sense ?? undefined))
    // A group is one chip, placed where its most-used item would be.
    const entries: ({ item: ListItem } | { group: string; items: ListItem[] })[] = []
    for (const x of shown) {
      const g = here ? groupIn(x, here) : ''
      if (!g) { entries.push({ item: x }); continue }
      const cur = entries.find((e) => 'group' in e && e.group === g) as { group: string; items: ListItem[] } | undefined
      if (cur) cur.items.push(x); else entries.push({ group: g, items: [x] })
    }
    const cap = 8
    const visible = open === kind ? entries : entries.slice(0, cap)
    const idea = sense || open !== kind ? undefined : listIdeas(data, kind).filter((x) => x.trackerId === here)[0]
    const catName = (id: string) => data.trackers.find((t) => t.id === id)?.name ?? ''
    const gKey = (g: string) => `${kind}|${g}`
    const opened = visible.find((e) => 'group' in e && gKey(e.group) === openGroup) as { group: string; items: ListItem[] } | undefined
    return (
      <section class={`hlist ${kind}`} aria-label={kind === 'tools' ? 'Tools' : 'Triggers'}>
        <div class="list-head">
          <h2 class="nav-head">{kind === 'tools' ? 'Tools' : 'Triggers'}</h2>
          {entries.length > cap && (
            <button class="link small" onClick={() => setOpen(open === kind ? null : kind)}>{open === kind ? 'Fewer' : `All ${entries.length}`}</button>
          )}
          <button class="chip plus" aria-label={kind === 'tools' ? 'Add a tool' : 'Add a trigger'} onClick={() => setAdding({ kind })}><Plus size={18} /></button>
        </div>
        {idea && (
          <div class="idea">
            <span class="idea-text">{idea.name} <span class="count">{kind === 'tools' ? `helped ${plural(idea.n, 'time')}` : `${idea.n} of ${idea.of} ${catName(idea.trackerId)}`}</span></span>
            <button class="pill keep" onClick={() => update(keepIdea(data, idea))}>Keep</button>
            <button class="link small" onClick={() => update(dismissIdea(data, idea))}>Not this</button>
          </div>
        )}
        <div class="chips">
          {visible.map((e) => 'item' in e ? chipFor(kind, e.item) : (
            <button key={gKey(e.group)} class="chip group" aria-expanded={openGroup === gKey(e.group)}
              data-on={e.items.some((x) => onEvent(event, kind, x.name)) || undefined}
              onClick={() => setOpenGroup(openGroup === gKey(e.group) ? null : gKey(e.group))}>
              {e.group}<span class="group-n">{e.items.length}</span>
            </button>
          ))}
        </div>
        {opened && (
          <div class="group-box" aria-label={opened.group}>
            <div class="chips">
              {opened.items.map((x) => chipFor(kind, x))}
              <button class="chip plus" aria-label={`Add to ${opened.group}`} onClick={() => setAdding({ kind, group: opened.group })}><Plus size={16} /></button>
            </div>
            {adding?.kind === kind && adding.group === opened.group && adder(kind, opened.group)}
          </div>
        )}
        {adding?.kind === kind && !adding.group && adder(kind)}
      </section>
    )
  }

  return (
    <main class="app home two-lists">
      <div class="chips filters" role="group" aria-label="What's going on?">
        {cats.map((t) => <button key={t.id} class="chip trigger" aria-pressed={here === t.id} onClick={() => setCat(t.id)}>{t.name}</button>)}
      </div>
      <div class={`recorded${event ? ' on' : ''}`}>
        <span class="recorded-text">
          <b>Today's {hereName}</b>
          <span>{recorded.length ? recorded.join(', ') : 'nothing yet'}</span>
        </span>
        {event && <button class="link small" onClick={() => go({ name: 'log', entry: structuredClone(event), isNew: false })}>Open</button>}
      </div>
      {senses.length > 0 && (
        <div class="chips filters" role="group" aria-label="Sense">
          {senses.map((x) => <button key={x.id} class="chip trigger" aria-pressed={sense === x.id} onClick={() => setSense(sense === x.id ? null : x.id)}>{x.name}</button>)}
        </div>
      )}
      {list('triggers')}
      {list('tools')}
      {!data.homeScreenNoteDone && inIPhoneSafari() && (
        <div class="intro">
          <p>Add this app to your Home Screen (Share, then Add to Home Screen) so Safari doesn't clear your events.</p>
          <div class="row"><button class="primary" onClick={() => update({ ...data, homeScreenNoteDone: true })}>OK</button></div>
        </div>
      )}
      <nav class="home-btns">
        <button class="navbtn" onClick={() => go({ name: 'events' })}>Log{toFinish > 0 && <span class="nav-count">{toFinish} to finish</span>}</button>
        <button class="navbtn words" onClick={() => go({ name: 'words' })}>Words</button>
        <button class="navbtn favorites" onClick={() => go({ name: 'favorites' })}>Favorites</button>
      </nav>
      <button class={`link small${backupDue(data) ? ' due' : ''}`} onClick={() => go({ name: 'backup' })}>{backupDue(data) ? 'Time for a backup' : 'Backup and restore'}</button>
      {held && heldItem && (
        <HoldMenu data={data} kind={held.kind} item={heldItem} cat={here} onClose={() => setHeld(null)} update={update}
          onRemove={() => { undoable(editListItem(data, held.kind, heldItem.id, null), `${heldItem.name} removed`); setHeld(null) }} />
      )}
    </main>
  )
}

/** A button that does one thing on a tap and another when held (or right-clicked). */
function Holdable({ class: cls, label, pressed, onTap, onHold, children }: {
  class: string; label: string; pressed?: boolean; onTap: () => void; onHold: () => void; children: preact.ComponentChildren
}) {
  const timer = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  const start = () => { fired.current = false; timer.current = window.setTimeout(() => { fired.current = true; onHold() }, 500) }
  const stop = () => window.clearTimeout(timer.current)
  return (
    <button class={cls} aria-label={label} aria-pressed={pressed} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(ev) => { ev.preventDefault(); stop(); fired.current = true; onHold() }}
      onClick={() => { if (fired.current) { fired.current = false; return } onTap() }}>
      {children}
    </button>
  )
}

/**
 * Adding a tool or trigger to a category (and group): type it, or tap one already on your list from elsewhere
 * (sensory likes and dislikes included), or with a sense picked, one of that sense's starter ideas.
 */
function ListAdder({ kind, data, sense, cat, group, onAdd, onClose }: {
  kind: ListKind; data: Data; sense: string | null; cat?: string; group?: string; onAdd: (n: string) => void; onClose: () => void
}) {
  const [v, setV] = useState('')
  const mine = listOf(data, kind).filter((x) => (!cat || !inCat(x, cat) || (group && groupIn(x, cat) !== group)) && (!sense || x.sense === sense)).map((x) => x.name)
  const starters = sense ? (SENSES.find((x) => x.id === sense)?.groups.flatMap((g) => g.items) ?? []).filter((n) => !inList(data, 'tools', n) && !inList(data, 'triggers', n)) : []
  const offers = [...new Set([...mine, ...starters])]
  return (
    <div class="list-adder">
      <form class="adder" onSubmit={(ev) => { ev.preventDefault(); if (v.trim()) onAdd(v); setV('') }}>
        <input aria-label={kind === 'tools' ? 'New tool' : 'New trigger'} value={v} onInput={(ev) => setV(ev.currentTarget.value)} autoFocus />
        <button class="primary" type="submit" disabled={!v.trim()}>Add</button>
        <button class="secondary plain" type="button" onClick={onClose}>Done</button>
      </form>
      {offers.length > 0 && <div class="chips">{offers.map((n) => <button key={n} class="chip trigger offer" onClick={() => onAdd(n)}><Plus size={14} />{n}</button>)}</div>}
    </div>
  )
}

/** What holding a tool or trigger opens: rename it, tag a sense or category, or remove it. */
function HoldMenu({ data, kind, item, cat, update, onRemove, onClose }: {
  data: Data; kind: ListKind; item: ListItem; cat?: string; update: (d: Data) => void; onRemove: () => void; onClose: () => void
}) {
  const set = (change: Parameters<typeof editListItem>[3] & object) => update(editListItem(data, kind, item.id, change))
  const cats = activeTrackers(data)
  const catName = cats.find((t) => t.id === cat)?.name
  const groups = cat ? groupsIn(data, kind, cat) : []
  const [g, setG] = useState(cat ? groupIn(item, cat) : '')
  const saveGroup = () => { if (cat && g.trim() !== groupIn(item, cat)) set({ group: { cat, name: g } }) }
  return (
    <div class="sheet-back" onClick={() => { saveGroup(); onClose() }}>
      <div class="sheet" role="dialog" aria-label={item.name} onClick={(ev) => ev.stopPropagation()}>
        <GroupName key={item.name} name={item.name} onRename={(n) => set({ name: n })} />
        {cat && inCat(item, cat) && (
          <div class="sheet-block">
            <span class="sheet-label">Group in {catName}</span>
            <input class="field-select group-input" aria-label={`Group in ${catName}`} list="hold-groups" value={g} placeholder="None"
                onInput={(ev) => setG(ev.currentTarget.value)} onBlur={saveGroup} onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur() }} />
            <datalist id="hold-groups">{groups.map((x) => <option key={x} value={x} />)}</datalist>
            {groups.length > 0 && (
              <div class="chips">
                {groups.map((x) => <button key={x} class="chip trigger" aria-pressed={g === x} onClick={() => { const n = g === x ? '' : x; setG(n); set({ group: { cat, name: n } }) }}>{x}</button>)}
              </div>
            )}
          </div>
        )}
        <div class="sheet-block">
          <span class="sheet-label">Shows in</span>
          <div class="chips">
            {cats.map((t) => (
              <button key={t.id} class="chip trigger" aria-pressed={inCat(item, t.id)}
                onClick={() => set({ cats: inCat(item, t.id) ? (item.cats ?? []).filter((c) => c !== t.id) : [...(item.cats ?? []), t.id] })}>{t.name}</button>
            ))}
          </div>
        </div>
        <label class="sheet-row">Sense
          <select class="field-select" value={item.sense ?? ''} onChange={(ev) => set({ sense: ev.currentTarget.value })}>
            <option value="">None</option>
            {SENSES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        <div class="row">
          <button class="primary" onClick={() => { saveGroup(); onClose() }}>Done</button>
          <button class="secondary plain danger" onClick={onRemove}>Delete</button>
        </div>
      </div>
    </div>
  )
}

/** The top of My Events: today's logs and the category tiles to log a new one, with Edit for the tiles. */
function LogTiles({ data, onPick, onUpdate, go, update, undoable }: {
  data: Data; onPick: (t: Tracker) => void; onUpdate: (e: Entry) => void
  go: (s: Screen) => void; update: (d: Data) => void; undoable: Undoable
}) {
  const [editing, setEditing] = useState(false)
  const today = data.entries.filter((e) => isToday(e.at))
  const nameOf = (e: Entry) => data.trackers.find((t) => t.id === e.trackerId)?.name ?? 'Event'

  const remove = (t: Tracker) => {
    const n = countFor(data, t.id)
    undoable(removeTracker(data, t.id), n ? `${t.name} removed. Its ${plural(n, 'event')} are kept.` : `${t.name} removed`)
  }

  return (
    <>
      {editing ? (
        <div class="editbar" role="status">
          <strong>Editing</strong>
          <button class="primary" onClick={() => setEditing(false)}>Done</button>
        </div>
      ) : (
        <div class="section-head tiles-head">
          <h2>What's happening?</h2>
          <button class="link" onClick={() => setEditing(true)}>Edit</button>
        </div>
      )}

      {!editing && today.length > 0 && (
        <section class="today" aria-label="Today">
          <h2>Today</h2>
          <div class="chips">
            {today.map((e) => (
              <button key={e.id} class="pill" onClick={() => onUpdate(e)}>
                {nameOf(e)} <span class="muted">{fmtTime(e.at)}</span>{e.unfinished && <span class="later">finish later</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {!data.introDone && hasExamples(data) && (
        <div class="intro">
          <p><strong>Migraine</strong>, <strong>Overwhelmed</strong> and <strong>Sensory</strong> are example categories, set up with starter chips.</p>
          <div class="row">
            <button class="primary" onClick={() => update({ ...data, introDone: true })}>Keep them</button>
            <button class="secondary" onClick={() => update(withoutExamples(data))}>Remove them</button>
          </div>
        </div>
      )}

      <div class="grid">
        {activeTrackers(data).map((t) => (
          <div class="tile-wrap" key={t.id}>
            <button class={`tile${editing ? ' editing' : ''}`} onClick={() => (editing ? go({ name: 'trackerWords', id: t.id }) : onPick(t))}>
              <span class="tile-icon"><Icon name={t.icon} size={34} /></span>
              <span class="tile-name">{t.name}</span>
              {editing && <span class="tile-edit">edit words</span>}
            </button>
            {editing && (
              <button class="remove" aria-label={`Remove ${t.name}`} onClick={() => remove(t)}>×</button>
            )}
          </div>
        ))}
        <button class="tile add" onClick={() => go({ name: 'addTracker' })}>
          <span class="tile-icon"><Plus size={28} /></span>
          <span>add</span>
        </button>
      </div>
    </>
  )
}

const countFor = (d: Data, trackerId: string) => d.entries.filter((e) => e.trackerId === trackerId).length

function Adder({ label, text, onAdd }: { label: string; text?: string; onAdd: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState('')
  const submit = (ev: Event) => { ev.preventDefault(); if (v.trim()) onAdd(v.trim()); setV(''); setOpen(false) }
  if (!open) return (
    <button class={`chip plus${text ? ' worded' : ''}`} aria-label={label} onClick={() => setOpen(true)}>
      <Plus size={18} />{text && <span aria-hidden="true">{text}</span>}
    </button>
  )
  return (
    <form class="adder" onSubmit={submit}>
      <input aria-label={label} value={v} onInput={(e) => setV(e.currentTarget.value)} autoFocus />
      <button class="primary" type="submit">Add</button>
      <button class="secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  )
}

/** An optional free-text note under a log section: closed until wanted, open once it has text. */
function SectionNote({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(!!value)
  if (!open) return <button class="link small note-toggle" onClick={() => setOpen(true)}>+ note</button>
  return (
    <textarea class="note" aria-label={label} value={value} rows={2} autoFocus={!value}
      onInput={(ev) => onChange(ev.currentTarget.value)} />
  )
}

/** A row of tap buttons for one choice, in place of a dropdown. */
function Rate<T extends string>({ label, options, value, onPick }: {
  label: string; options: { value: T; label: string }[]; value?: T; onPick: (v: T) => void
}) {
  return (
    <div class="rate" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} class="rate-btn" onClick={() => onPick(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

/** A quiet dropdown for how much something helped. With no value yet it shows a blank choice, so nothing is assumed. */
function HelpSelect({ label, options, value, onPick, field }: {
  label: string; options: { value: Effect; label: string }[]; value?: Effect; onPick: (v: Effect) => void; field?: boolean
}) {
  return (
    <select class={field ? 'field-select help-select' : 'help-select'} aria-label={label} value={value ?? ''}
      onChange={(ev) => { const v = ev.currentTarget.value; if (v) onPick(v as Effect) }}>
      {!value && <option value="" disabled>did it help?</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

/** "2026-12-15T14:05" for a datetime-local box, in local time. */
const localInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fmtWhen = (iso: string) => {
  const d = new Date(iso), y = new Date(); y.setDate(y.getDate() - 1)
  const day = isToday(iso) ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : fmtDate(iso)
  return `${day}, ${fmtTime(iso)}`
}

/** When it started: now, unless picked as earlier with a quick pick or an exact time. */
function StartedAt({ at, onChange }: { at: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false)
  const quick = (): { label: string; at: Date }[] => {
    const now = new Date()
    const hour = new Date(now.getTime() - 3600_000)
    const morning = new Date(now); morning.setHours(8, 0, 0, 0)
    const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
    const lastNight = new Date(yesterday); lastNight.setHours(21, 0, 0, 0)
    return [
      { label: '1 hr ago', at: hour },
      ...(morning < hour ? [{ label: 'This morning', at: morning }] : []),
      { label: 'Last night', at: lastNight },
      { label: 'Yesterday', at: yesterday },
    ]
  }
  return (
    <div class="when">
      <div class="when-row">
        <span>{fmtWhen(at)}</span>
        {!open && <button class="link small" onClick={() => setOpen(true)}>Started earlier</button>}
      </div>
      {open && (
        <div class="chips">
          {quick().map((q) => (
            <button key={q.label} class="chip trigger" onClick={() => onChange(q.at.toISOString())}>{q.label}</button>
          ))}
          <input type="datetime-local" aria-label="Started at" value={localInput(new Date(at))} max={localInput(new Date())}
            onChange={(ev) => { const v = ev.currentTarget.value; if (v) onChange(new Date(v).toISOString()) }} />
        </div>
      )}
    </div>
  )
}

function LogScreen({ data, initial, isNew, update, onSave, onDelete, onBack, onAddTracker }: {
  data: Data; initial: Entry; isNew: boolean; update: (d: Data) => void
  onSave: (e: Entry) => void; onDelete: (id: string) => void; onBack: (e: Entry) => void; onAddTracker: (t: Tracker) => void
}) {
  const [e, setE] = useState(initial)
  const [newCat, setNewCat] = useState<{ name: string; good: boolean } | null>(null)
  const [hint, setHint] = useState(false)
  const addCategory = (ev: Event) => {
    ev.preventDefault()
    if (!newCat?.name.trim()) return
    const t: Tracker = { id: newId(), name: newCat.name.trim(), icon: newCat.good ? 'sun' : 'heart', ...(newCat.good ? { good: true } : {}) }
    onAddTracker(t)
    setE({ ...e, trackerId: t.id })
    setNewCat(null)
  }
  const good = !!data.trackers.find((t) => t.id === e.trackerId)?.good
  const vocab = useMemo(() => vocabulary(data, e.trackerId), [data, e.trackerId])
  const has = (list: string[], n: string) => list.some((x) => same(x, n))

  const own = data.trackers.find((t) => t.id === e.trackerId)?.words
  const starters = STARTERS[e.trackerId]
  const withStarters = (mine: string[], extra: string[] = []) => [...mine, ...extra.filter((x) => !has(mine, x))]
  /** The chips for a section, with anything picked that isn't one of them added on the end. */
  const withPicked = (opts: string[], picked: string[]) => [...opts, ...picked.filter((p) => !has(opts, p))]
  const symptomNames = e.symptoms.map((s) => s.name)
  const triedNames = e.tried.map((s) => s.name)
  /** Home's tools and triggers for this category join the chips, so the same words are used everywhere. */
  const listed = (kind: ListKind) => filterList(listOf(data, kind), e.trackerId).map((x) => x.name)
  const triggerOptions = withPicked(withStarters(own ? own.triggers : withStarters(vocab.triggers, starters?.triggers), listed('triggers')), e.triggers)
  const symptomOptions = withPicked(own ? own.symptoms : withStarters(vocab.symptoms.slice(0, 8), starters?.symptoms), symptomNames)
  const triedOptions = withPicked(withStarters(own ? own.tried : withStarters(vocab.helped, starters?.tried), listed('tools')), triedNames)

  const toggleTrigger = (t: string) =>
    setE({ ...e, triggers: has(e.triggers, t) ? e.triggers.filter((x) => !same(x, t)) : [...e.triggers, t] })
  const toggleSymptom = (n: string) =>
    setE({ ...e, symptoms: has(symptomNames, n) ? e.symptoms.filter((x) => !same(x.name, n)) : [...e.symptoms, { name: n }] })
  const toggleTried = (n: string) =>
    setE({ ...e, tried: has(triedNames, n) ? e.tried.filter((x) => !same(x.name, n)) : [...e.tried, { name: n }] })
  const note = (k: NoteSection, label: string) => (
    <SectionNote label={label} value={e.notes?.[k] ?? ''} onChange={(v) => setE({ ...e, notes: { ...e.notes, [k]: v } })} />
  )
  const lastSeverity = (name: string) => {
    const prev = data.entries.find((x) => x.id !== e.id && x.trackerId === e.trackerId && x.symptoms.some((s) => same(s.name, name)))
    return prev?.symptoms.find((s) => same(s.name, name))?.severity
  }
  const chip = (n: string, on: boolean, toggle: (n: string) => void) => (
    <button key={n} class="chip trigger" aria-pressed={on} onClick={() => toggle(n)}>{on && <Check />}{n}</button>
  )
  const sevOptions = SEVERITIES.map((v) => ({ value: v, label: severityLabel(v, good) }))

  const symptomsSection = (
    <section>
      <div class="section-head">
        <h2>{good ? 'What did it lead to?' : 'Symptoms'}</h2>
        {!good && <button class="info" aria-label="About severity" aria-expanded={hint} onClick={() => setHint(!hint)}>ⓘ</button>}
      </div>
      {hint && <p class="hint info-text">If possible, compare to other times YOU have had THIS symptom</p>}
      <div class="chips">
        {symptomOptions.map((s) => chip(s, has(symptomNames, s), toggleSymptom))}
        <Adder label={good ? 'Add what it led to' : 'Add a symptom'} onAdd={(n) => !has(symptomNames, n) && toggleSymptom(n)} />
      </div>
      {e.symptoms.map((s, i) => {
        const last = lastSeverity(s.name)
        return (
          <div class="rated" key={s.name}>
            <span class="item-name">{s.name}{last && <span class="hint"> last time: {severityLabel(last, good)}</span>}</span>
            <Rate label={good ? `How much ${s.name}` : `How bad was ${s.name}`} options={sevOptions} value={s.severity}
              onPick={(v) => setE({ ...e, symptoms: e.symptoms.map((x, j) => j === i ? { ...x, severity: v as Severity } : x) })} />
          </div>
        )
      })}
      {note('symptoms', good ? 'What it led to note' : 'Symptoms note')}
    </section>
  )
  const triggersSection = (
    <section>
      <h2>{good ? 'Context' : 'What led up to it?'}</h2>
      <div class="chips">
        {triggerOptions.map((t) => chip(t, has(e.triggers, t), toggleTrigger))}
        <Adder label={good ? 'Add context' : 'Add something that led up to it'} onAdd={(t) => !has(e.triggers, t) && toggleTrigger(t)} />
      </div>
      {note('triggers', good ? 'Context note' : 'What led up to it note')}
    </section>
  )
  const triedSection = !good && (
    <section>
      <h2>What did you try?</h2>
      <div class="chips">
        {triedOptions.map((t) => chip(t, has(triedNames, t), toggleTried))}
        <Adder label="Add something you tried" onAdd={(n) => !has(triedNames, n) && toggleTried(n)} />
      </div>
      {e.tried.map((t, i) => {
        const cur = inList(data, 'tools', t.name)
        const known = !!cur && inCat(cur, e.trackerId)
        return (
          <div class="rated tried-row" key={t.name}>
            <span class="item-name">
              {t.name}
              <button class="star" aria-pressed={known} aria-label={known ? `${t.name} is in my tools` : `Add ${t.name} to my tools`}
                onClick={() => update(cur && known ? leaveCat(data, 'tools', cur.id, e.trackerId) : addToList(data, 'tools', t.name, { trackerId: e.trackerId }))}>
                {known ? '★' : '☆'}
              </button>
            </span>
            <HelpSelect label={`Did ${t.name} help`} options={EFFECTS} value={t.effect}
              onPick={(v) => setE({ ...e, tried: e.tried.map((x, j) => j === i ? { ...x, effect: v } : x) })} />
          </div>
        )
      })}
      {note('tried', 'What you tried note')}
    </section>
  )
  const choices = [...activeTrackers(data), ...data.trackers.filter((t) => t.archived && t.id === e.trackerId)]

  return (
    <main class="app log">
      <header class="header">
        <div class="header-row">
          <button class="link" onClick={() => onBack(e)}>‹ Back</button>
        </div>
        <div class="title-select">
          <select aria-label="What's happening" value={e.trackerId} onChange={(ev) => {
            const v = ev.currentTarget.value
            if (v === '__new') { ev.currentTarget.value = e.trackerId; setNewCat({ name: '', good: false }) }
            else setE({ ...e, trackerId: v })
          }}>
            {choices.map((t) => <option value={t.id}>{t.name}</option>)}
            <option value="__new">+ New category…</option>
          </select>
        </div>
        {newCat && (
          <form class="newcat" onSubmit={addCategory}>
            <div class="row">
              <button type="button" class="chip" aria-pressed={!newCat.good} onClick={() => setNewCat({ ...newCat, good: false })}>Symptom</button>
              <button type="button" class="chip" aria-pressed={newCat.good} onClick={() => setNewCat({ ...newCat, good: true })}>Something good</button>
            </div>
            <div class="adder">
              <input aria-label="New category name" value={newCat.name} onInput={(ev) => setNewCat({ ...newCat, name: ev.currentTarget.value })} autoFocus />
              <button class="primary" type="submit" disabled={!newCat.name.trim()}>Add</button>
              <button class="secondary plain" type="button" onClick={() => setNewCat(null)}>Cancel</button>
            </div>
          </form>
        )}
        <StartedAt at={e.at} onChange={(at) => setE({ ...e, at })} />
        {e.unfinished && <span class="later">finish later</span>}
      </header>

      {symptomsSection}
      {triggersSection}
      {triedSection}

      <div class="row bottom">
        <button class="primary" onClick={() => onSave(e)}>Save</button>
        {!isNew && <button class="secondary plain" onClick={() => onDelete(e.id)}>Delete</button>}
      </div>
    </main>
  )
}

/** Monday at midnight of the week a time falls in. */
const weekStart = (iso: string) => {
  const d = new Date(iso); d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekLabel = (start: Date) => {
  const now = weekStart(new Date().toISOString())
  const weeks = Math.round((now.getTime() - start.getTime()) / (7 * 86400_000))
  if (weeks <= 0) return 'This week'
  if (weeks === 1) return 'Last week'
  return `Week of ${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(start.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })}`
}

function Events({ data, only, onEdit, onClear, onBack, onPick, go, update, undoable }: {
  data: Data; only?: { ids: string[]; label: string }; onEdit: (e: Entry) => void; onNotice: (e: Entry) => void
  onClear: () => void; onBack: () => void; onPick: (t: Tracker) => void; go: (s: Screen) => void; update: (d: Data) => void; undoable: Undoable
}) {
  const [cat, setCat] = useState<string | null>(null)
  const base = only ? data.entries.filter((e) => only.ids.includes(e.id)) : data.entries
  const shown = cat ? base.filter((e) => e.trackerId === cat) : base
  const usedCats = data.trackers.filter((t) => base.some((e) => e.trackerId === t.id))
  const weeks: { label: string; items: Entry[] }[] = []
  for (const e of shown) {
    const label = weekLabel(weekStart(e.at))
    const last = weeks[weeks.length - 1]
    if (last?.label === label) last.items.push(e)
    else weeks.push({ label, items: [e] })
  }
  return (
    <main class="app">
      <Header title="Events" onBack={onBack} />
      {!only && <LogTiles data={data} onPick={onPick} onUpdate={onEdit} go={go} update={update} undoable={undoable} />}
      {!only && data.entries.length > 0 && <h2 class="timeline-head">All events</h2>}
      {only && (
        <div class="chips">
          <span class="filter">{only.label}<button class="x" aria-label="Show all events" onClick={onClear}>×</button></span>
        </div>
      )}
      {usedCats.length > 1 && (
        <div class="chips cat-filter" role="group" aria-label="Show one category">
          {usedCats.map((t) => (
            <button key={t.id} class="chip trigger" aria-pressed={cat === t.id} onClick={() => setCat(cat === t.id ? null : t.id)}>{cat === t.id && <Check />}{t.name}</button>
          ))}
        </div>
      )}
      {weeks.map((w) => (
        <Fragment key={w.label}>
          <h3 class="week-head">{w.label}</h3>
          {w.items.map((e) => {
            const t = data.trackers.find((x) => x.id === e.trackerId)
            return (
              <article class="event" key={e.id}>
                <div class="event-head">
                  <span><strong>{t?.name ?? 'Event'}</strong> <button class="link small" onClick={() => onEdit(e)}>edit</button></span>
                  <span class="muted">{fmtDate(e.at)}, {fmtTime(e.at)}</span>
                </div>
                {e.unfinished && <span class="later">finish later</span>}
                {[
                  { k: 'triggers' as const, text: e.triggers.map(lc).join(', ') },
                  { k: 'symptoms' as const, text: e.symptoms.map((s) => `${lc(s.name)}${s.severity ? ` (${severityLabel(s.severity, t?.good)})` : ''}`).join(', ') },
                  { k: 'tried' as const, text: e.tried.map((s) => `${lc(s.name)}${s.effect ? ` ${effectLabel(s.effect)}` : ''}`).join(', ') },
                ].filter((x) => x.text || e.notes?.[x.k]).map((x, i) => (
                  <Fragment key={x.k}>
                    {i > 0 && <Arrow />}
                    {x.text && <p>{x.text}</p>}
                    {e.notes?.[x.k] && <p class="event-note">{e.notes[x.k]}</p>}
                  </Fragment>
                ))}
                {e.note && <p class="event-note">{e.note}</p>}
              </article>
            )
          })}
        </Fragment>
      ))}
    </main>
  )
}

export function SensesScreen({ data, update, onBack, onOpen }: { data: Data; update: (d: Data) => void; onBack: () => void; onOpen: (id: string) => void }) {
  const hide = !!data.hideDislikes
  return (
    <main class="app senses-page">
      <Header title="Senses" onBack={onBack}
        right={<button class="link" aria-pressed={hide} onClick={() => update({ ...data, hideDislikes: !hide })}>{hide ? 'Show dislikes' : 'Hide dislikes'}</button>} />
      {SENSES.map((s) => {
        const marked = (pref: SensePref) => data.senses.filter((x) => x.sense === s.id && x.pref === pref).map((x) => lc(x.name))
        const likes = marked('like'), dislikes = marked('dislike')
        return (
          <article class="event sense" key={s.id}>
            <button class="sense-open" onClick={() => onOpen(s.id)}>
              <span class="sense-name"><span class="sense-icon"><Icon name={s.icon} size={24} /></span><strong>{s.name}</strong></span>
              <span class="chev" aria-hidden="true">›</span>
            </button>
            {likes.length > 0 && <p><span class="tag like">Like</span> {likes.join(', ')}</p>}
            {!hide && dislikes.length > 0 && <p><span class="tag dislike">Dislike</span> {dislikes.join(', ')}</p>}
          </article>
        )
      })}
    </main>
  )
}

export function SenseScreen({ data, id, update, onBack }: { data: Data; id: string; update: (d: Data) => void; onBack: () => void }) {
  const [editing, setEditing] = useState(false)
  const sense = SENSES.find((s) => s.id === id)
  if (!sense) return null
  return (
    <main class="app senses-page">
      <Header title={sense.name} onBack={onBack}
        right={<button class="link" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>} />
      {sense.groups.map((g) => (
        <section key={g.name}>
          {g.name && <h2>{g.name}</h2>}
          {senseGroupItems(data, id, g.name, g.items).map((name) => {
            const pref = prefOf(data, id, g.name, name)
            const mine = !g.items.includes(name)
            const toggle = (p: SensePref) => update(setSensePref(data, id, g.name, name, pref === p ? undefined : p))
            return (
              <div class="item sense-item" key={name}>
                <span class="item-name">{name}</span>
                {!editing && <>
                <button class="pref like" aria-pressed={pref === 'like'} aria-label={`Like ${name}`} onClick={() => toggle('like')}>Like</button>
                <button class="pref dislike" aria-pressed={pref === 'dislike'} aria-label={`Dislike ${name}`} onClick={() => toggle('dislike')}>Dislike</button>
                </>}
                {editing && <button class="x" aria-label={`Remove ${name}`} onClick={() => update(removeSenseItem(data, id, g.name, name, !mine))}>×</button>}
              </div>
            )
          })}
          <div class="chips">
            <Adder label={`Add to ${g.name || sense.name}`} onAdd={(n) => update(addSenseItem(data, id, g.name, n))} />
          </div>
        </section>
      ))}
    </main>
  )
}

export function FavoritesScreen({ data, update, undoable, onBack, onOpen }: {
  data: Data; update: (d: Data) => void; undoable: Undoable; onBack: () => void; onOpen: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const remove = (l: FavoriteList) => undoable(removeFavoriteList(data, l.id), `${l.name} list removed`)
  return (
    <main class="app favorites-page">
      <Header title="Favorites" onBack={onBack}
        right={<button class="link" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>} />
      {data.favorites.map((l) => {
        const groups = (l.groups ?? []).filter((g) => g.items.length)
        return (
          <article class="event fav" key={l.id}>
            <div class="fav-head">
              <button class="sense-open" onClick={() => onOpen(l.id)}>
                <span class="sense-name"><span class="fav-icon"><Icon name={l.icon} size={24} /></span><strong>{l.name}</strong></span>
                {!editing && <span class="chev" aria-hidden="true">›</span>}
              </button>
              {editing && <button class="x" aria-label={`Remove the ${l.name} list`}
                onClick={() => remove(l)}>×</button>}
            </div>
            {l.items.length > 0 && <p>{l.items.join(', ')}</p>}
            {groups.map((g) => <p key={g.id}><span class="fav-sub">{g.name}:</span> {g.items.join(', ')}</p>)}
            {!favoriteCount(l) && <p class="hint">Nothing here yet</p>}
          </article>
        )
      })}
      <div class="chips">
        <Adder label="Add a list" text="list" onAdd={(n) => update(addFavoriteList(data, n))} />
      </div>
    </main>
  )
}

function FavoriteItems({ data, list, group, editing, update }: {
  data: Data; list: FavoriteList; group?: FavoriteGroup; editing: boolean; update: (d: Data) => void
}) {
  const items = group ? group.items : list.items
  const where = group?.name ?? list.name
  return (
    <>
      {items.map((name, i) => (
        <div class="item fav-item" key={name}>
          <span class="item-name">{name}</span>
          {editing && <>
            {(list.groups ?? []).length > 0 && (
              <select class="fav-move" aria-label={`Move ${name} to another subtitle`} value="move"
                onChange={(ev) => update(moveFavoriteTo(data, list.id, name, group?.id, ev.currentTarget.value === 'none' ? undefined : ev.currentTarget.value))}>
                <option value="move" disabled hidden>Move</option>
                {group && <option value="none">No subtitle</option>}
                {(list.groups ?? []).filter((g) => g.id !== group?.id).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            )}
            <button class="x" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => update(moveFavorite(data, list.id, name, -1, group?.id))}>↑</button>
            <button class="x" aria-label={`Move ${name} down`} disabled={i === items.length - 1} onClick={() => update(moveFavorite(data, list.id, name, 1, group?.id))}>↓</button>
            <button class="x" aria-label={`Remove ${name}`} onClick={() => update(removeFavorite(data, list.id, name, group?.id))}>×</button>
          </>}
        </div>
      ))}
      {!editing && <div class="chips">
        <Adder label={`Add to ${where}`} onAdd={(n) => update(addFavorite(data, list.id, n, group?.id))} />
      </div>}
    </>
  )
}

/** A subtitle's name as a text box while editing; the new name is kept when you leave the box or press Enter. */
function GroupName({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [v, setV] = useState(name)
  const commit = () => { if (v.trim() && v.trim() !== name) onRename(v); setV(name) }
  return (
    <input class="fav-rename" aria-label={`Rename ${name}`} value={v} onInput={(ev) => setV(ev.currentTarget.value)}
      onBlur={commit} onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur() }} />
  )
}

export function FavoriteScreen({ data, id, update, undoable, onBack }: { data: Data; id: string; update: (d: Data) => void; undoable: Undoable; onBack: () => void }) {
  const [editing, setEditing] = useState(false)
  const list = data.favorites.find((l) => l.id === id)
  if (!list) return null
  const groups = list.groups ?? []
  const removeGroup = (g: FavoriteGroup) => undoable(removeFavoriteGroup(data, id, g.id), `${g.name} removed`)
  return (
    <main class="app favorites-page">
      <Header title={list.name} onBack={onBack}
        right={(favoriteCount(list) > 0 || groups.length > 0) &&
          <button class="link" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>} />
      {editing && groups.length > 0 && <p class="hint">Tap a subtitle to rename it. Use Move to put an item under another subtitle.</p>}
      {!favoriteCount(list) && !groups.length && <p class="hint">Add the {list.name.toLowerCase()} you love, comfort picks and old favorites alike. Use a subtitle to sort them into groups.</p>}
      {(list.items.length > 0 || !editing) && (
        <section><FavoriteItems data={data} list={list} editing={editing} update={update} /></section>
      )}
      {groups.map((g, i) => (
        <section key={g.id}>
          <div class="fav-group-head">
            {editing
              ? <GroupName key={g.name} name={g.name} onRename={(n) => update(renameFavoriteGroup(data, id, g.id, n))} />
              : <h2>{g.name}</h2>}
            {editing && <>
              <button class="x" aria-label={`Move ${g.name} up`} disabled={i === 0} onClick={() => update(moveFavoriteGroup(data, id, g.id, -1))}>↑</button>
              <button class="x" aria-label={`Move ${g.name} down`} disabled={i === groups.length - 1} onClick={() => update(moveFavoriteGroup(data, id, g.id, 1))}>↓</button>
              <button class="x" aria-label={`Remove ${g.name}`} onClick={() => removeGroup(g)}>×</button>
            </>}
          </div>
          <FavoriteItems data={data} list={list} group={g} editing={editing} update={update} />
        </section>
      ))}
      {!editing && <div class="chips">
        <Adder label={`Add a subtitle to ${list.name}`} text="subtitle" onAdd={(n) => update(addFavoriteGroup(data, id, n))} />
      </div>}
    </main>
  )
}

const Check = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

const Arrow = () => <span class="arrow" aria-hidden="true">↓</span>

const patternText = (p: Pattern, good?: boolean) =>
  p.kind === 'trigger'
    ? `${lc(p.trigger)} → ${lc(p.symptom)}${p.severity ? ` (${severityLabel(p.severity, good)})` : ''}`
    : `${lc(p.tried)}${p.symptom ? ` for ${lc(p.symptom)}` : ''} ${effectPattern(p.effect)}`

function PatternsScreen({ data, update, undoable, onBack, onAdd, onShow, onPlan }: {
  data: Data; update: (d: Data) => void; undoable: Undoable; onBack: () => void; onAdd: (trackerId?: string) => void
  onShow: (ids: string[], label: string) => void; onPlan: (id: string) => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [knowing, setKnowing] = useState<string | null>(null)
  const [more, setMore] = useState<string[]>([])
  const remove = (p: Pattern) => undoable({ ...data, patterns: data.patterns.filter((x) => x.id !== p.id) }, 'Pattern removed')
  const trackerOf = (p: Pattern) => data.trackers.find((t) => t.id === p.trackerId)
  const byCount = (ps: Pattern[]) => ps.map((p) => ({ p, n: evidence(data, p).length })).sort((a, b) => b.n - a.n).map((x) => x.p)
  const shownTrackers = data.trackers.filter((t) =>
    data.patterns.some((p) => p.trackerId === t.id) || (!t.archived && (!t.good || suggestPatterns(data, t.id).length > 0)))
  /** Suggestions from the person's own events, triggers then supports; only kept when they tap Keep. */
  const ideas = (t: Tracker) => {
    const total = eventCount(data, t.id)
    const of = (n: number) => `${n} of ${plural(total, `${t.name} event`)}`
    return ([
      ...suggestPatterns(data, t.id).map((x) => ({
        key: `t|${x.trigger}|${x.symptom}`, text: `${lc(x.trigger)} → ${lc(x.symptom)}`, count: of(x.count), n: x.count,
        keep: () => update(keepSuggestion(data, x)), drop: () => update(dismissSuggestion(data, x)),
      })),
      ...(t.good ? [] : suggestSupports(data, t.id)).map((x) => ({
        key: `s|${x.tried}`, text: `${lc(x.tried)} ${effectPattern(x.effect)}`, count: of(x.count), n: x.count,
        keep: () => update(keepSupport(data, x)), drop: () => update(dismissSupport(data, x)),
      })),
    ]).sort((a, b) => b.n - a.n)
  }
  /** How often a category came up lately: the last two weeks next to the two before. */
  const lately = (id: string) => {
    const now = Date.now(), day = 86400_000
    const n = (from: number, to: number) => data.entries.filter((e) => e.trackerId === id && now - new Date(e.at).getTime() >= from * day && now - new Date(e.at).getTime() < to * day).length
    const recent = n(0, 14), before = n(14, 28)
    return recent || before ? `${recent} in the last 2 weeks, ${before} the 2 weeks before` : ''
  }

  const row = (p: Pattern, isEditing: boolean) => {
    const t = trackerOf(p)
    return (
      <li key={p.id} class="prow">
        <span class="sr-only">{patternText(p, t?.good)}</span>
        {p.kind === 'trigger' ? (
          <span class="prow-text" aria-hidden="true">
            {lc(p.trigger)}
            <svg class="parrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15 M13 6l6 6-6 6" /></svg>
            {lc(p.symptom)}
            {p.severity && <span class="badge">{severityLabel(p.severity, t?.good)}</span>}
          </span>
        ) : (
          <span class="prow-text" aria-hidden="true">
            {lc(p.tried)}{p.symptom && ` for ${lc(p.symptom)}`}
            <span class={`badge ${p.effect === 'worse' || p.effect === 'none' ? 'badge-dark' : 'badge-sage'}`}>{effectPattern(p.effect)}</span>
          </span>
        )}
        <Evidence data={data} p={p} onShow={onShow} />
        {isEditing && <button class="x" aria-label={`Remove ${patternText(p, t?.good)}`} onClick={() => remove(p)}>×</button>}
      </li>
    )
  }

  return (
    <main class="app">
      <Header title="Patterns" onBack={onBack} />
      {shownTrackers.map((t) => {
        const mine = data.patterns.filter((p) => p.trackerId === t.id)
        const suggested = ideas(t)
        const showAll = more.includes(t.id)
        const isEditing = editing === t.id
        const groups = [
          { label: t.good ? 'Leads to' : 'Triggers', items: byCount(mine.filter((p) => p.kind === 'trigger')) },
          { label: 'Supports', items: byCount(mine.filter((p) => p.kind === 'support')) },
        ]
        return (
          <article class="pcard" key={t.id}>
            <div class="pcard-head">
              <span class="tile-icon"><Icon name={t.icon} size={24} /></span>
              <strong>{t.name}</strong>
              {!t.good && <button class="link small" onClick={() => onPlan(t.id)}>tools</button>}
              {mine.length > 0 && <button class="link small" onClick={() => setEditing(isEditing ? null : t.id)}>{isEditing ? 'done' : 'edit'}</button>}
            </div>
            {lately(t.id) && <p class="lately">{lately(t.id)}</p>}
            {groups.filter((g) => g.items.length).map((g) => (
              <div key={g.label}>
                <h3>{g.label}</h3>
                <ul>{g.items.map((p) => row(p, isEditing))}</ul>
              </div>
            ))}
            {suggested.length > 0 && (
              <div>
                <h3>Maybe?</h3>
                <ul>
                  {(showAll ? suggested : suggested.slice(0, 2)).map((x) => (
                    <li key={x.key} class="prow suggest">
                      <span class="prow-text">{x.text}<span class="count">{x.count}</span></span>
                      <button class="pill keep" onClick={x.keep}>Keep</button>
                      <button class="link small" onClick={x.drop}>Not this</button>
                    </li>
                  ))}
                </ul>
                {suggested.length > 2 && (
                  <button class="link small more" onClick={() => setMore(showAll ? more.filter((x) => x !== t.id) : [...more, t.id])}>
                    {showAll ? 'fewer' : `${suggested.length - 2} more`}
                  </button>
                )}
              </div>
            )}
            {!t.good && (knowing === t.id
              ? <KnownHelps data={data} trackerId={t.id} onClose={() => setKnowing(null)}
                  onSave={(name, effect) => { update(setKnownSupport(data, t.id, name, effect)); setKnowing(null) }} />
              : <button class="chip plus worded known" onClick={() => setKnowing(t.id)}><Plus size={18} /><span>I already know this helps</span></button>)}
          </article>
        )
      })}
      <button class="tile add add-wide" onClick={() => onAdd()}>
        <span class="tile-icon"><Plus size={26} /></span>
        <span>add</span>
      </button>
    </main>
  )
}

const HELP_LEVELS = EFFECTS.filter((x) => x.value === 'little' || x.value === 'some' || x.value === 'lot').map((x) => ({ value: x.value, label: x.pattern }))

/** "I already know this helps": pick what helps the category and how much. */
function KnownHelps({ data, trackerId, onSave, onClose }: {
  data: Data; trackerId: string; onSave: (name: string, effect: Effect) => void; onClose: () => void
}) {
  const [extra, setExtra] = useState<string[]>([])
  const [name, setName] = useState('')
  const [effect, setEffect] = useState<Effect>('lot')
  const opts = [...trackerWords(data, trackerId).tried, ...extra]
  return (
    <div class="panel">
      <div class="chips">
        {opts.map((o) => <button key={o} class="chip trigger" aria-pressed={o === name} onClick={() => setName(o)}>{o === name && <Check />}{o}</button>)}
        <Adder label="Add something that helps" onAdd={(n) => { setExtra([...extra, n]); setName(n) }} />
      </div>
      <HelpSelect field label="How much does it help?" options={HELP_LEVELS} value={effect} onPick={setEffect} />
      <div class="row">
        <button class="primary" disabled={!name} onClick={() => onSave(name, effect)}>Save</button>
        <button class="secondary plain" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

function Evidence({ data, p, onShow }: { data: Data; p: Pattern; onShow: (ids: string[], label: string) => void }) {
  const es = evidence(data, p)
  const good = data.trackers.find((t) => t.id === p.trackerId)?.good
  if (es.length === 0) return <span class="count">added by you</span>
  const n = `${es.length} of ${plural(eventCount(data, p.trackerId), 'event')}`
  return (
    <button class="count link" aria-label={`${n} for ${patternText(p, good)}`} onClick={() => onShow(es.map((e) => e.id), patternText(p, good))}>{n}</button>
  )
}

function ChooseTracker({ title, data, only, big, onPick, onBack }: {
  title: string; data: Data; only?: Tracker[]; big?: boolean; onPick: (id: string) => void; onBack: () => void
}) {
  return (
    <main class={`app${big ? ' choose-big' : ''}`}>
      <Header title={title} onBack={onBack} />
      <div class="grid">
        {(only ?? activeTrackers(data)).map((t) => (
          <button class="tile" key={t.id} onClick={() => onPick(t.id)}>
            <span class="tile-icon"><Icon name={t.icon} size={30} /></span>
            <span class="tile-name">{t.name}</span>
          </button>
        ))}
      </div>
    </main>
  )
}

function Pick({ label, options, value, onPick, free }: {
  label: string; options: string[]; value: string; onPick: (v: string) => void; free?: boolean
}) {
  const [extra, setExtra] = useState<string[]>([])
  const all = [...options, ...extra.filter((x) => !options.includes(x))]
  return (
    <section>
      <h2>{label}</h2>
      <div class="chips">
        {all.map((o) => (
          <button key={o} class="chip trigger" aria-pressed={o === value} onClick={() => onPick(o)}>{o === value && <Check />}{o}</button>
        ))}
        {free && <Adder label={`Add to ${label}`} onAdd={(n) => { setExtra([...extra, n]); onPick(n) }} />}
      </div>
    </section>
  )
}

function NoticePattern({ data, entry, title, onSave, onBack, free, good }: {
  data: Data; entry: Entry; title: string; onSave: (p: Pattern) => void; onBack: () => void; free?: boolean; good?: boolean
}) {
  const canTrigger = free || entry.triggers.length > 0
  const canSupport = !good && (free || entry.tried.length > 0)
  const [kind, setKind] = useState<'trigger' | 'support'>(canTrigger || !canSupport ? 'trigger' : 'support')
  const [trigger, setTrigger] = useState(entry.triggers[0] ?? '')
  // From an event, start on its worst symptom and the thing that helped most.
  const rank = (v?: Severity) => (v ? SEVERITIES.indexOf(v) : -1)
  const worst = [...entry.symptoms].sort((a, b) => rank(b.severity) - rank(a.severity))[0]
  const best = free ? entry.tried[0] : [...entry.tried].sort((a, b) => EFFECTS.findIndex((x) => x.value === b.effect) - EFFECTS.findIndex((x) => x.value === a.effect))[0]
  const [symptom, setSymptom] = useState(worst?.name ?? '')
  const [tried, setTried] = useState(best?.name ?? '')
  const [severity, setSeverity] = useState<Severity | undefined>(worst?.severity)
  const [effect, setEffect] = useState<Effect>(best?.effect ?? 'some')

  const pickSymptom = (n: string) => {
    setSymptom(n)
    const s = entry.symptoms.find((x) => x.name === n)
    if (s && !free) setSeverity(s.severity)
  }
  const pickTried = (n: string) => {
    setTried(n)
    const t = entry.tried.find((x) => x.name === n)
    if (t?.effect && !free) setEffect(t.effect)
  }
  const symptoms = entry.symptoms.map((s) => s.name)
  const ready = kind === 'trigger' ? trigger && symptom : tried && symptom
  const p: Pattern = kind === 'trigger'
    ? { id: newId(), trackerId: entry.trackerId, kind, trigger, symptom, ...(severity ? { severity } : {}) }
    : { id: newId(), trackerId: entry.trackerId, kind, symptom, tried, effect }
  const seen = ready ? evidence(data, p).length : 0

  return (
    <main class="app">
      <Header title={title} onBack={onBack} />
      {!good && <div class="row">
        <button class="chip" aria-pressed={kind === 'trigger'} disabled={!canTrigger} onClick={() => setKind('trigger')}>Trigger</button>
        <button class="chip" aria-pressed={kind === 'support'} disabled={!canSupport} onClick={() => setKind('support')}>Support</button>
      </div>}
      {kind === 'trigger' ? (
        <>
          <Pick label={good ? 'Context' : 'What led up to it?'} options={entry.triggers} value={trigger} onPick={setTrigger} free={free} />
          <Pick label={good ? 'What did it lead to?' : 'Symptom'} options={symptoms} value={symptom} onPick={pickSymptom} free={free} />
          <section>
            <h2>{good ? 'How much' : 'Severity'}</h2>
            <Rate label={good ? 'How much' : 'Severity'} options={SEVERITIES.map((v) => ({ value: v, label: severityLabel(v, good) }))}
              value={severity} onPick={(v) => setSeverity(v)} />
          </section>
        </>
      ) : (
        <>
          <Pick label="Symptom" options={symptoms} value={symptom} onPick={pickSymptom} free={free} />
          <Pick label="What did you try?" options={entry.tried.map((t) => t.name)} value={tried} onPick={pickTried} free={free} />
          <section>
            <h2>How much does it help?</h2>
            <HelpSelect field label="How much does it help?" options={EFFECTS.map((v) => ({ value: v.value, label: v.pattern }))} value={effect} onPick={setEffect} />
          </section>
        </>
      )}
      <p class="preview">{ready && patternText(p, good)}</p>
      {ready && <p class="count">seen in {plural(seen, 'event')}</p>}
      <button class="primary" disabled={!ready} onClick={() => onSave(p)}>Save pattern</button>
    </main>
  )
}

/** My Plans: every Help now plan, with or without a category. */
function PlansScreen({ data, onBack, onOpen, onAdd }: {
  data: Data; onBack: () => void; onOpen: (id: string) => void; onAdd: (name: string) => void
}) {
  const plans = data.plans ?? []
  const catName = (p: Plan) => data.trackers.find((t) => t.id === p.trackerId)?.name
  return (
    <main class="app">
      <Header title="Tools" onBack={onBack} />
      {plans.map((p) => (
        <button key={p.id} class="item plan-row" onClick={() => onOpen(p.id)}>
          <span class="item-name"><strong>{p.name}</strong> <span class="count">{plural(p.steps.length, 'tool')}</span></span>
          {catName(p) && catName(p) !== p.name && <span class="pcat">{catName(p)}</span>}
          <span class="chev" aria-hidden="true">›</span>
        </button>
      ))}
      <div class="chips">
        <Adder label="Name the new list of tools" text="list" onAdd={onAdd} />
      </div>
    </main>
  )
}

/** Turns a plan step into a support pattern: the person picks the category (if the plan has none) and how much it helps. */
function StepPattern({ data, plan, step, onSave, onClose }: {
  data: Data; plan: Plan; step: string; onSave: (trackerId: string, effect: Effect) => void; onClose: () => void
}) {
  const [cat, setCat] = useState(plan.trackerId ?? '')
  const [effect, setEffect] = useState<Effect>('lot')
  const cats = activeTrackers(data).filter((t) => !t.good)
  return (
    <div class="panel step-pattern">
      {!plan.trackerId && (
        <div class="chips">
          {cats.map((t) => <button key={t.id} class="chip trigger" aria-pressed={cat === t.id} onClick={() => setCat(t.id)}>{cat === t.id && <Check />}{t.name}</button>)}
        </div>
      )}
      <HelpSelect field label={`How much does ${step} help?`} options={HELP_LEVELS} value={effect} onPick={setEffect} />
      <div class="row">
        <button class="primary" disabled={!cat} onClick={() => onSave(cat, effect)}>Save pattern</button>
        <button class="secondary plain" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

/** A Help now plan: its steps first; for a plan with a category, then what has helped and triggers to avoid. */
function PlanScreen({ data, id, update, undoable, onBack, onRemove }: {
  data: Data; id: string; update: (d: Data) => void; undoable: Undoable; onBack: () => void; onRemove: (p: Plan) => void
}) {
  const [patterning, setPatterning] = useState<string | null>(null)
  const plan = (data.plans ?? []).find((p) => p.id === id)
  if (!plan) return null
  const tid = plan.trackerId
  const steps = plan.steps
  const helps = tid ? helpedCounts(data, tid) : []
  const avoid = tid ? data.patterns.filter((p): p is Extract<Pattern, { kind: 'trigger' }> => p.trackerId === tid && p.kind === 'trigger') : []
  const avoidList = [...new Map(avoid.map((p) => [lc(p.trigger), p.trigger])).values()]
    .map((name) => ({ name, n: data.entries.filter((e) => e.trackerId === tid && e.triggers.some((x) => same(x, name))).length }))
    .sort((a, b) => b.n - a.n)
  const taken = (t: Tracker) => (data.plans ?? []).some((p) => p.id !== id && p.trackerId === t.id)
  /** Categories where this step is already noted as helping. */
  const patternIn = (step: string) => activeTrackers(data).filter((t) => knownSupport(data, t.id, step))
  /** The category's own "What did you try?" words, so tools and logs use the same names. */
  const offered = tid ? trackerWords(data, tid).tried.filter((w) => !steps.some((s) => same(s, w))) : []
  return (
    <main class="app">
      <Header title={plan.name} onBack={onBack} />
      <div class="row plan-meta">
        <GroupName key={plan.name} name={plan.name} onRename={(n) => update(editPlan(data, id, { name: n }))} />
        <select class="field-select" aria-label="Category" value={tid ?? ''} onChange={(ev) => update(editPlan(data, id, { trackerId: ev.currentTarget.value }))}>
          <option value="">No category</option>
          {activeTrackers(data).filter((t) => t.id === tid || !taken(t)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <section>
        <h2>My tools</h2>
        {steps.map((s, i) => {
          const inPatterns = patternIn(s)
          return (
            <Fragment key={s}>
              <div class="item">
                <span class="item-name">{s}</span>
                <button class={`link small step-pat${inPatterns.length ? ' on' : ''}`} aria-label={`Make a pattern from ${s}`} aria-expanded={patterning === s}
                  onClick={() => setPatterning(patterning === s ? null : s)}>{inPatterns.length ? '★ pattern' : '+ pattern'}</button>
                <button class="x" aria-label={`Move ${s} up`} disabled={i === 0} onClick={() => update(movePlanStep(data, id, s, -1))}>↑</button>
                <button class="x" aria-label={`Move ${s} down`} disabled={i === steps.length - 1} onClick={() => update(movePlanStep(data, id, s, 1))}>↓</button>
                <button class="x" aria-label={`Remove ${s}`} onClick={() => undoable(removePlanStep(data, id, s), `${s} removed`)}>×</button>
              </div>
              {patterning === s && (
                <StepPattern data={data} plan={plan} step={s} onClose={() => setPatterning(null)}
                  onSave={(trackerId, effect) => { update(setKnownSupport(data, trackerId, s, effect)); setPatterning(null) }} />
              )}
            </Fragment>
          )
        })}
        <div class="chips">
          {offered.map((w) => (
            <button key={w} class="chip trigger offer" aria-label={`Add ${w}`} onClick={() => update(addPlanStep(data, id, w))}><Plus size={14} />{w}</button>
          ))}
          <Adder label="Add a tool" text="tool" onAdd={(n) => update(addPlanStep(data, id, n))} />
        </div>
      </section>
      {helps.length > 0 && (
        <section>
          <h2>What helps</h2>
          {helps.map((h) => {
            const inPlan = steps.some((s) => same(s, h.name))
            return (
              <div class="item" key={h.name}>
                <span class="item-name">{h.name} <span class="count">{h.count ? `helped ${plural(h.count, 'time')}` : 'added by you'}</span></span>
                {!inPlan && <button class="pill keep" onClick={() => update(addPlanStep(data, id, h.name))}>Add to tools?</button>}
              </div>
            )
          })}
        </section>
      )}
      {avoidList.length > 0 && (
        <section>
          <h2>Triggers to avoid</h2>
          {avoidList.map((a) => (
            <div class="item" key={a.name}>
              <span class="item-name">{a.name} {a.n > 0 && <span class="count">{plural(a.n, 'event')}</span>}</span>
            </div>
          ))}
        </section>
      )}
      {steps.length > 0 && <button class="secondary plain" onClick={() => onRemove(plan)}>Remove list</button>}
    </main>
  )
}

/** Help now: pick what it's about, plans first, then any category without one. */
function HelpNowPick({ data, onBack, onPlan, onPick }: {
  data: Data; onBack: () => void; onPlan: (p: Plan) => void; onPick: (trackerId: string) => void
}) {
  const cats = activeTrackers(data).filter((t) => !t.good)
  const plans = (data.plans ?? []).filter((p) => p.steps.length && (!p.trackerId || cats.some((t) => t.id === p.trackerId)))
  const iconOf = (p: Plan) => data.trackers.find((t) => t.id === p.trackerId)?.icon ?? 'heart'
  const rest = cats.filter((t) => !plans.some((p) => p.trackerId === t.id))
  return (
    <main class="app choose-big">
      <Header title="Help now" onBack={onBack} />
      <div class="grid">
        {plans.map((p) => (
          <button class="tile has-tools" key={p.id} aria-label={`${p.name}, my tools`} onClick={() => onPlan(p)}>
            <span class="tools-mark" aria-hidden="true"><Check /></span>
            <span class="tile-icon"><Icon name={iconOf(p)} size={30} /></span>
            <span class="tile-name">{p.name}</span>
          </button>
        ))}
        {rest.map((t) => (
          <button class="tile" key={t.id} onClick={() => onPick(t.id)}>
            <span class="tile-icon"><Icon name={t.icon} size={30} /></span>
            <span class="tile-name">{t.name}</span>
          </button>
        ))}
      </div>
    </main>
  )
}

/**
 * Help now: big check buttons, no questions. With no tools written, the category's "What did you try?" words stand in.
 * The first tick saves the event, marked to finish later.
 */
function HelpNow({ data, plan, entry, onTick, onDone, onBack, onWrite, onWords }: {
  data: Data; plan?: Plan; entry: Entry; onTick: (e: Entry, step: string) => void; onDone: () => void; onBack: () => void; onWrite: () => void; onWords: () => void
}) {
  const t = data.trackers.find((x) => x.id === entry.trackerId)
  const own = plan?.steps ?? []
  const listed = own.length ? own : entry.trackerId ? helpNowOptions(data, entry.trackerId) : []
  /** Anything already checked stays on screen, even if the list changed since. */
  const steps = [...listed, ...entry.tried.map((x) => x.name).filter((n) => !listed.some((l) => same(l, n)))]
  const done = (s: string) => entry.tried.some((x) => same(x.name, s))
  return (
    <main class="app helpnow-page">
      <Header title={plan?.name ?? t?.name ?? 'Help now'} onBack={onBack} />
      <div class="steps">
        {steps.map((s) => (
          <button key={s} class="step" aria-pressed={done(s)} onClick={() => onTick(entry, s)}>
            <span class="step-box" aria-hidden="true">{done(s) && <Check />}</span>{s}
          </button>
        ))}
      </div>
      <div class="row helpnow-more">
        <button class="secondary" onClick={onWords}><Icon name="speech" size={20} stroke={2} /> Words</button>
        {own.length === 0 && <button class="secondary" onClick={onWrite}>Add tools</button>}
      </div>
      <button class="primary big" onClick={onDone}>Done</button>
    </main>
  )
}

function AddTracker({ onSave, onBack }: { onSave: (t: Tracker) => void; onBack: () => void }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('heart')
  const [good, setGood] = useState(false)
  return (
    <main class="app">
      <Header title="Add" onBack={onBack} />
      <form class="stack" onSubmit={(ev) => { ev.preventDefault(); if (name.trim()) onSave({ id: newId(), name: name.trim(), icon, ...(good ? { good } : {}) }) }}>
        <div class="row">
          <button type="button" class="chip" aria-pressed={!good} onClick={() => setGood(false)}>Symptom</button>
          <button type="button" class="chip" aria-pressed={good} onClick={() => setGood(true)}>Something good</button>
        </div>
        <label class="h2" for="tname">Name</label>
        <input id="tname" value={name} onInput={(e) => setName(e.currentTarget.value)} autoFocus />
        <span class="h2">Icon</span>
        <div class="icons">
          {ICON_NAMES.map((n) => (
            <button type="button" key={n} class="iconbtn" aria-label={n} aria-pressed={icon === n} onClick={() => setIcon(n)}>
              <Icon name={n} />
            </button>
          ))}
        </div>
        <button class="primary" type="submit" disabled={!name.trim()}>Add</button>
      </form>
    </main>
  )
}

/** "Dec 30, 2026" for the day of the newest thing logged (a full time, or only a day). */
const newestDay = (at: string) => fmtDate(new Date(at.length > 10 ? at : `${at}T12:00`).toISOString())
/** "45 things logged, the newest from Dec 30, 2026, and 12 in Things I Love" */
function holds(d: Data) {
  const { n, newest } = whatsLogged(d), loved = lovedCount(d)
  return [n ? `${n} ${n === 1 ? 'thing' : 'things'} logged, the newest from ${newestDay(newest!)}` : 'nothing logged', loved ? `${loved} in Things I Love` : ''].filter(Boolean).join(', and ')
}

export function Backup({ data, onImport, onBack, onSaved, onNotSaved, restored, children }: { data: Data
  /** Puts a backup in place of what's here, keeping that as a copy first. Gives false if the copy couldn't be kept (without says to go on anyway). */
  onImport: (d: Data, without?: boolean) => Promise<boolean>; onBack: () => void; onSaved: () => void
  /** The file didn't turn up: the last backup is the one before again. */
  onNotSaved: () => void
  /** Shown once a backup has been restored. */
  restored?: preact.ComponentChildren; children?: preact.ComponentChildren }) {
  const [err, setErr] = useState('')
  /** The name of the file just saved. */
  const [file, setFile] = useState('')
  const [noCopy, setNoCopy] = useState(false)
  const [ask, setAsk] = useState<File | null>(null)
  const [pw, setPw] = useState('')
  /** The backup that was picked, waiting for Restore. */
  const [ready, setReady] = useState<Data | null>(null)
  const here = whatsLogged(data).newest ?? '', there = (ready && whatsLogged(ready).newest) ?? ''
  // tried out first: one this version trips over is turned down before it takes anything's place
  const pick = (d: Data) => { try { withRedesign(d) } catch { throw new Error(NOT_ONE) } setNoCopy(false); setReady(d) }
  const saveFile = async () => {
    setErr(''); setFile('')
    try { setFile(await exportFile(withBackup(data))); onSaved() } catch { setErr("The backup file couldn't be made, so nothing was saved. Try again.") }
  }
  return (
    <main class="app">
      <Header title="Backup and restore" onBack={onBack} />
      <p class="muted">{data.lastBackup ? `Last backup: ${fmtDate(data.lastBackup)}` : 'Last backup: never'}</p>
      <button class="primary" onClick={saveFile}>Save a backup file</button>
      {file && <div class="intro" role="status">
        <p>Your backup file is called {file}. Look for it in Downloads (on an iPhone or iPad, that's in the Files app).</p>
        <button class="secondary plain" onClick={() => { setFile(''); onNotSaved() }}>It isn't there</button>
      </div>}
      <label class="secondary filebtn">
        Restore from a backup file
        <input type="file" accept="application/json,.json" onChange={async (ev) => {
          const f = ev.currentTarget.files?.[0]
          ev.currentTarget.value = ''
          if (!f) return
          setErr(''); setAsk(null); setReady(null)
          try { pick(await importFile(f)) } catch (e) { if (e instanceof NeedsPassword) setAsk(f); setErr((e as Error).message) }
        }} />
      </label>
      {ask && <form class="lock-form" onSubmit={async (ev) => {
        ev.preventDefault()
        setErr('')
        try { pick(await importFile(ask, pw)); setAsk(null); setPw('') } catch (e) { setErr((e as Error).message) }
      }}>
        <label class="lock-label">Backup's password<input type="password" class="field" value={pw} autoFocus onInput={(e) => setPw(e.currentTarget.value)} /></label>
        <button class="primary">Open backup</button>
      </form>}
      {ready && <div class="intro">
        <p>On this device: {holds(data)}.</p>
        <p>In the backup: {holds(ready)}.</p>
        {here.slice(0, 10) > there.slice(0, 10) && <p><b>The backup is older than what's here.</b></p>}
        <p>{noCopy ? "This device couldn't keep a copy of what's here now. Save a backup file of it first, or restore without a copy." : "Restoring replaces what's here. What's here is kept as a copy on this device first."}</p>
        <div class="row"><button class="primary" onClick={async () => { if (await onImport(ready, noCopy)) { setReady(null); setFile('') } else setNoCopy(true) }}>{noCopy ? 'Restore without a copy' : 'Restore it'}</button><button class="secondary plain" onClick={() => setReady(null)}>Cancel</button></div>
      </div>}
      {!ready && restored}
      <p class="muted">What you log stays on this device and is never sent anywhere. {hasPassword() ? 'Backup files need your password to open.' : 'Anyone who has a backup file can read it, unless you add a password first.'}</p>
      {err && <p role="alert">{err}</p>}
      {children}
    </main>
  )
}

/** A glyph: a Material Symbols name drawn from the icon font, or an emoji the person typed. Nothing when there's none. */
function Glyph({ name, size }: { name: string; size?: number }) {
  if (!name) return null
  const emoji = !isGlyphName(name)
  return <span class={emoji ? 'gl emoji' : 'gl'} aria-hidden="true" style={size ? `font-size:${size}px` : undefined}>{name}</span>
}

const isGlyphName = (s: string) => /^[a-z0-9_]+$/.test(s)

/** The first character someone typed or pasted, kept whole even when it's an emoji built from several code points. */
function firstEmoji(s: string) {
  const t = s.trim()
  if (!t) return ''
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (x: string) => Iterable<{ segment: string }> } }).Segmenter
  if (Seg) for (const { segment } of new Seg(undefined, { granularity: 'grapheme' }).segment(t)) return segment
  return Array.from(t)[0]
}

let allGlyphNames: Promise<string[]> | null = null
const loadGlyphNames = () => (allGlyphNames ??= import('./glyph-names').then((m) => m.default.split(' ')))

/** The starter glyphs, a search through every Material Symbols glyph, and a box for any emoji. */
function GlyphPicker({ glyph, onPick }: { glyph: string; onPick: (g: string) => void }) {
  const [q, setQ] = useState('')
  const [names, setNames] = useState<string[] | null>(null)
  const query = q.trim().toLowerCase().replace(/[\s-]+/g, '_')
  useEffect(() => { if (query) loadGlyphNames().then(setNames) }, [query])
  const found = query && names
    ? [...names.filter((n) => n.startsWith(query)), ...names.filter((n) => !n.startsWith(query) && n.includes(query))].slice(0, 60)
    : null
  const shown = found ?? WORD_GLYPHS
  return (
    <div class="wglyph-pick">
      <div class="row wglyph-inputs">
        <input type="search" aria-label="Search all glyphs" placeholder="Search glyphs" value={q} onInput={(ev) => setQ(ev.currentTarget.value)} />
        <input class="wemoji" aria-label="Emoji" placeholder="Emoji" value={isGlyphName(glyph) ? '' : glyph}
          onInput={(ev) => {
            const e = firstEmoji(ev.currentTarget.value)
            const ok = !!e && !/^[\x00-\x7F]+$/.test(e)
            ev.currentTarget.value = ok ? e : ''
            if (ok || !e) onPick(ok ? e : '')
          }} />
      </div>
      <div class="icons wglyphs">
        {!found && <button type="button" class="iconbtn" aria-pressed={glyph === ''} onClick={() => onPick('')}>None</button>}
        {shown.map((g) => (
          <button type="button" key={g} class="iconbtn" aria-label={g.replace(/_/g, ' ')} aria-pressed={glyph === g} onClick={() => onPick(g)}>
            <Glyph name={g} />
          </button>
        ))}
        {found && !found.length && <span class="muted">No glyphs match.</span>}
        {query && !names && <span class="muted">Loading…</span>}
      </div>
    </div>
  )
}

/** A word as a text box while editing; the new wording is kept when you leave the box or press Enter. */
function WordName({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [v, setV] = useState(name)
  const commit = () => { if (v.trim() && v.trim() !== name) onRename(v); setV(name) }
  return (
    <input class="word-rename" aria-label={`Reword ${name}`} value={v} onInput={(ev) => setV(ev.currentTarget.value)}
      onBlur={commit} onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur() }} />
  )
}

/** The chips one category offers, section by section, to reword, put in order, remove or add to. */
function TrackerWordsScreen({ data, id, update, onBack }: { data: Data; id: string; update: (d: Data) => void; onBack: () => void }) {
  const t = data.trackers.find((x) => x.id === id)
  if (!t) return null
  const words = trackerWords(data, id)
  const sections: [WordSection, string][] = t.good
    ? [['triggers', 'Context'], ['symptoms', 'What did it lead to?']]
    : [['symptoms', 'Symptoms'], ['triggers', 'What led up to it?'], ['tried', 'What did you try?']]
  return (
    <main class="app">
      <Header title={t.name} onBack={onBack} />
      {sections.map(([k, label]) => (
        <section key={k}>
          <h2>{label}</h2>
          {words[k].map((w, i) => (
            <div class="item word-item" key={w}>
              <WordName key={w} name={w} onRename={(n) => update(renameTrackerWord(data, id, k, w, n))} />
              <button class="x" aria-label={`Move ${w} up`} disabled={i === 0} onClick={() => update(moveTrackerWord(data, id, k, w, -1))}>↑</button>
              <button class="x" aria-label={`Move ${w} down`} disabled={i === words[k].length - 1} onClick={() => update(moveTrackerWord(data, id, k, w, 1))}>↓</button>
              <button class="x" aria-label={`Remove ${w}`} onClick={() => update(removeTrackerWord(data, id, k, w))}>×</button>
            </div>
          ))}
          <div class="chips">
            <Adder label={`Add to ${label}`} onAdd={(n) => update(addTrackerWord(data, id, k, n))} />
          </div>
        </section>
      ))}
    </main>
  )
}

const tint = (c: WordCategory, w?: Word) => `--k:${WORD_COLORS[w?.color ?? ''] ?? WORD_COLORS[c.color] ?? WORD_COLORS.blue}`
type Picked = { w: Word; c: WordCategory }
/** A tile's own color and text size, when the word has them. */
const wordStyle = (c: WordCategory, w: Word) =>
  [w.color && tint(c, w), WORD_SIZES[w.size ?? ''] && `--fs:${WORD_SIZES[w.size!]}`].filter(Boolean).join(';') || undefined
const SIZE_NAMES: [string, string][] = [['small', 'Small'], ['', 'Normal'], ['big', 'Big'], ['bigger', 'Bigger']]

export function WordsScreen({ data, update, undoable, onBack }: { data: Data; update: (d: Data) => void; undoable: Undoable; onBack: () => void }) {
  const cats = data.words ?? []
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [big, setBig] = useState(false)
  const [open, setOpen] = useState<{ cat: string; id: string } | null>(null)
  const [template, setTemplate] = useState(WORD_TEMPLATES[0].id)
  const [added, setAdded] = useState<string | null>(null)
  const glyphs = !data.hideGlyphs
  const names = editing || !data.hideWordNames
  const tName = WORD_TEMPLATES.find((t) => t.id === template)?.name ?? ''
  useEffect(() => {
    if (added) document.getElementById(`wcat-${added}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [added])
  const all = cats.flatMap((c) => c.words.map((w) => ({ w, c })))
  const chosen = picked.map((id) => all.find((x) => x.w.id === id)).filter((x): x is Picked => !!x)
  const toggle = (id: string) => { setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]) }
  const showBig = () => {
    setBig(true)
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  const removeCat = (c: WordCategory) => { undoable(removeWordCategory(data, c.id), `${c.name} removed`); setOpen(null); setAdded(null) }
  const startFrom = () => { undoable(applyWordTemplate(data, template), `Started from ${tName}`); setPicked([]); setOpen(null); setAdded(null) }
  const addCat = (name: string) => {
    const d = addWordCategory(data, name)
    const fresh = (d.words ?? []).find((c) => !cats.some((x) => x.id === c.id))
    update(d)
    setAdded(fresh ? fresh.id : null)
  }
  return (
    <main class={`app words-page${data.outlineWords ? ' outlined' : ''}`}>
      <Header title="Word Support" onBack={onBack}
        right={<button class="link" onClick={() => { setEditing(!editing); setOpen(null); setAdded(null) }}>{editing ? 'Done' : 'Edit'}</button>} />

      {!editing && (
        <div class="words-bar">
          <div class="words-picked">
            {chosen.length ? chosen.map(({ w, c }) => (
              <button key={w.id} class="wchip" style={tint(c, w)} aria-label={`Unpick ${w.text}`} onClick={() => toggle(w.id)}>
                {glyphs && <Glyph name={w.glyph} />}<span>{w.text}</span>
              </button>
            )) : <span class="hint">Tap words to pick them, then Show big.</span>}
          </div>
          <div class="row words-actions">
            <button class="primary" disabled={!chosen.length} onClick={showBig}>Show big</button>
            <button class="secondary" disabled={!chosen.length} onClick={() => setPicked([])}>Clear</button>
          </div>
        </div>
      )}
      {editing && <p class="hint">Tap a word to change its wording, glyph, color or spacing, or to move it. Tap a category name to rename it. Changes are saved on this device.</p>}
      {editing && (
        <div class="row">
          <button class="secondary" aria-pressed={!glyphs} onClick={() => update({ ...data, hideGlyphs: glyphs })}>
            {glyphs ? 'Hide all glyphs' : 'Show glyphs'}
          </button>
          <button class="secondary" aria-pressed={!!data.hideWordNames} onClick={() => update({ ...data, hideWordNames: !data.hideWordNames || undefined })}>
            Hide category names
          </button>
          <button class="secondary" aria-pressed={!!data.outlineWords} onClick={() => update({ ...data, outlineWords: !data.outlineWords || undefined })}>
            Outlined tiles
          </button>
        </div>
      )}

      <div class="wcats">
        {cats.map((c, i) => {
          const editingWord = open?.cat === c.id ? c.words.find((w) => w.id === open.id) : undefined
          return (
            <section class={`wcat${added === c.id ? ' just-added' : ''}`} id={`wcat-${c.id}`} key={c.id} style={tint(c)}>
              {added === c.id && <p class="added-note" role="status">Added {c.name}</p>}
              {editing ? <>
                <div class="fav-group-head">
                  <GroupName key={c.name} name={c.name} onRename={(n) => update(renameWordCategory(data, c.id, n))} />
                  <button class="x" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => update(moveWordCategory(data, c.id, -1))}>↑</button>
                  <button class="x" aria-label={`Move ${c.name} down`} disabled={i === cats.length - 1} onClick={() => update(moveWordCategory(data, c.id, 1))}>↓</button>
                  <button class="x" aria-label={`Remove ${c.name}`} onClick={() => removeCat(c)}>×</button>
                </div>
                <div class="wswatches">
                  {Object.entries(WORD_COLORS).map(([name, hex]) => (
                    <button key={name} class="wsw" style={`--k:${hex}`} aria-label={`${name} color for ${c.name}`} aria-pressed={c.color === name}
                      onClick={() => update(recolorWordCategory(data, c.id, name))} />
                  ))}
                </div>
              </> : names && <h2>{c.name}</h2>}
              <div class="wgroups">
                {wordGroups(c.words).map((g) => {
                  const cls = `wtiles${g.every((w) => /^\d+$/.test(w.text)) ? ' nums' : ''}${g[0].even ? ' even' : ''}`
                  return (
                    <div key={g[0].id} class="wgroup">
                      {wordRows(g).map((row) => (
                        <div key={row[0].id} class={cls}>
                          {row.map((w) => {
                            const bare = !glyphs || !w.glyph
                            return (
                              <button key={w.id} class={`wtile${bare ? ' bare' : ''}${w.fill ? ' fill' : ''}`} style={wordStyle(c, w)}
                                aria-pressed={editing ? open?.id === w.id : picked.includes(w.id)}
                                onClick={() => (editing ? setOpen(open?.id === w.id ? null : { cat: c.id, id: w.id }) : toggle(w.id))}>
                                {!bare && <Glyph name={w.glyph} />}<span>{w.text}</span>
                              </button>
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>
              {editing && editingWord && (
                <WordEditor key={editingWord.id} data={data} cat={c} word={editingWord} update={update} onClose={() => setOpen(null)} />
              )}
              {editing && <div class="chips">
                <Adder label={`Add a word to ${c.name}`} text="word" onAdd={(n) => update(addWord(data, c.id, n))} />
              </div>}
            </section>
          )
        })}
      </div>

      {editing && (
        <div class="chips">
          <Adder label="Add a category" text="category" onAdd={addCat} />
        </div>
      )}
      {editing && (
        <div class="row wtemplate" id="wreset">
          <select class="field-select" aria-label="Template" value={template} onChange={(ev) => setTemplate(ev.currentTarget.value)}>
            {WORD_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button class="secondary" onClick={startFrom}>Start from this template</button>
        </div>
      )}

      {big && <BigWords words={chosen} glyphs={glyphs} onClose={() => {
        setBig(false)
        setPicked([])
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      }} />}
    </main>
  )
}

function WordEditor({ data, cat, word, update, onClose }: {
  data: Data; cat: WordCategory; word: Word; update: (d: Data) => void; onClose: () => void
}) {
  const [text, setText] = useState(word.text)
  const [glyph, setGlyph] = useState(word.glyph)
  const [pickGlyph, setPickGlyph] = useState(false)
  const others = (data.words ?? []).filter((c) => c.id !== cat.id)
  const at = cat.words.findIndex((w) => w.id === word.id)
  return (
    <div class="panel wedit">
      <label class="h2" for={`wt-${word.id}`}>Word</label>
      <textarea id={`wt-${word.id}`} class="wtext" rows={text.includes('\n') ? 2 : 1} value={text} onInput={(ev) => setText(ev.currentTarget.value)} />
      <div class="row wglyph-row">
        <span class="h2">Glyph</span>
        {glyph ? <Glyph name={glyph} /> : <span class="muted">None</span>}
        <button type="button" class="link" aria-expanded={pickGlyph} onClick={() => setPickGlyph(!pickGlyph)}>{pickGlyph ? 'Done' : 'Change'}</button>
      </div>
      {pickGlyph && <GlyphPicker glyph={glyph} onPick={setGlyph} />}
      <span class="h2">Color</span>
      <div class="wswatches">
        {Object.entries(WORD_COLORS).map(([name, hex]) => (
          <button key={name} type="button" class="wsw" style={`--k:${hex}`} aria-label={`${name} color for ${word.text}`}
            aria-pressed={(word.color ?? cat.color) === name}
            onClick={() => update(styleWord(data, cat.id, word.id, { color: name === cat.color ? '' : name }))} />
        ))}
        {word.color && <button type="button" class="link" onClick={() => update(styleWord(data, cat.id, word.id, { color: '' }))}>Match {cat.name}</button>}
      </div>
      <span class="h2">Size</span>
      <div class="row wsizes">
        {SIZE_NAMES.map(([k, label]) => (
          <button key={label} type="button" class="secondary" aria-pressed={(word.size ?? '') === k}
            onClick={() => update(styleWord(data, cat.id, word.id, { size: k }))}>{label}</button>
        ))}
      </div>
      <div class="row">
        <button class="secondary" aria-pressed={!!word.group} disabled={at <= 0}
          onClick={() => update(styleWord(data, cat.id, word.id, { group: !word.group }))}>New group</button>
        <button class="secondary" aria-pressed={!!word.space} disabled={at <= 0}
          onClick={() => update(styleWord(data, cat.id, word.id, { space: !word.space }))}>Space above</button>
        <button class="secondary" aria-pressed={!!word.fill}
          onClick={() => update(styleWord(data, cat.id, word.id, { fill: !word.fill }))}>Filled</button>
        {(at === 0 || word.group) && <button class="secondary" aria-pressed={!!word.even}
          onClick={() => update(styleWord(data, cat.id, word.id, { even: !word.even }))}>Even widths</button>}
      </div>
      <div class="row">
        <button class="secondary" disabled={at <= 0} onClick={() => update(moveWord(data, cat.id, word.id, -1))}>↑ Earlier</button>
        <button class="secondary" disabled={at >= cat.words.length - 1} onClick={() => update(moveWord(data, cat.id, word.id, 1))}>↓ Later</button>
      </div>
      {others.length > 0 && (
        <select class="field-select" aria-label={`Move ${word.text} to another category`} value="move"
          onChange={(ev) => { update(moveWordTo(data, cat.id, word.id, ev.currentTarget.value)); onClose() }}>
          <option value="move" disabled hidden>Move to another category…</option>
          {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      <div class="row">
        <button class="primary" onClick={() => { update(editWord(data, cat.id, word.id, text, glyph)); onClose() }}>Save</button>
        <button class="secondary" onClick={() => { update(removeWord(data, cat.id, word.id)); onClose() }}>Remove</button>
        <button class="secondary plain" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

/** The picked words across the whole screen, sized to fill it; a tap anywhere closes it. */
function BigWords({ words, glyphs, onClose }: { words: Picked[]; glyphs: boolean; onClose: () => void }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const o = outer.current, w = inner.current
      if (!o || !w) return
      const cs = getComputedStyle(o)
      // The screen's padding keeps spare room on every side (see .bigwords), so fit to exactly what's inside it.
      const W = o.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const H = o.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      const boxes = Array.from(w.children) as HTMLElement[]
      const texts = Array.from(w.querySelectorAll('.bw > span:not(.gl)')) as HTMLElement[]
      // The largest size at which everything fits, with each word box at most `limit` wide.
      const largest = (limit: string) => {
        boxes.forEach((b) => { b.style.maxWidth = limit })
        let lo = 12, hi = 600
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1
          w.style.fontSize = `${m}px`
          const ok = w.scrollHeight <= H + 1 && w.scrollWidth <= W + 1 &&
            texts.every((t) => t.scrollWidth <= t.clientWidth + 1) && boxes.every((b) => b.scrollWidth <= b.clientWidth + 1)
          if (ok) lo = m
          else hi = m
        }
        return lo
      }
      // Try the boxes full width, then narrower so phrases break onto more lines, and keep whichever is biggest.
      let best = { size: 0, limit: '100%' }
      for (const limit of ['100%', '75%', '50%', '34%']) {
        const size = largest(limit)
        if (size > best.size) best = { size, limit }
      }
      boxes.forEach((b) => { b.style.maxWidth = best.limit })
      w.style.fontSize = `${best.size}px`
    }
    fit()
    document.fonts?.ready.then(fit)
    // Phones report the new size at different moments when turned sideways, so fit again
    // whenever the screen's box changes, and once more after the turn settles.
    const timers: number[] = []
    const refit = () => { fit(); requestAnimationFrame(fit); timers.push(window.setTimeout(fit, 350)) }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(refit) : null
    if (outer.current) ro?.observe(outer.current)
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose() }
    window.addEventListener('resize', refit)
    window.addEventListener('orientationchange', refit)
    window.visualViewport?.addEventListener('resize', refit)
    window.addEventListener('keydown', key)
    return () => {
      ro?.disconnect()
      timers.forEach(clearTimeout)
      window.removeEventListener('resize', refit)
      window.removeEventListener('orientationchange', refit)
      window.visualViewport?.removeEventListener('resize', refit)
      window.removeEventListener('keydown', key)
    }
  }, [words, glyphs, onClose])
  return (
    <div class="bigwords" ref={outer} role="button" tabIndex={0} aria-label="Close big words" onClick={onClose}>
      <div class="bigwords-in" ref={inner}>
        {words.map(({ w, c }) => (
          <span key={w.id} class="bw" style={tint(c, w)}>{glyphs && <Glyph name={w.glyph} />}<span>{w.text}</span></span>
        ))}
      </div>
      <span class="bigwords-hint">Tap anywhere to go back</span>
    </div>
  )
}
