import { JournalRows } from './journalPages'
import type { JTag } from './journal'
import { hasPassword } from '../store'
import { lockTheApp } from './lockApp'
import { runPage } from './runPie'
import { closeEnded, ended } from './timer'
import { EndedNote } from './timerPage'
import { setDim, useDim } from './dim'
import { Fragment } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { EFFECTS, SEVERITIES, type Effect, type FavoriteList, type Severity } from '../model'
import {
  EXAMPLE_PATS, addExample, norm, type Example,
  addItem, addPat, byGroup, countThisMonth, didntHelp, dropDraft, editItem, eventsWith, keepDraft, removeEvent, groupsOf, helped, newEvent, patField, patsOf, removeItem, removePat,
  feelNamed, feelNames, feelWord, feelsOf, likelyFeelings, linkNames, mergeItems, mergePats, mergeable, linkTool, senseItem, setFeel, setSense, renamePat, sameLink, setLink, blocks as itemBlocks, subgroupsOf, renameSubgroup, moveSubgroup, shiftSubgroup, shiftItem, symptomsFor, toolsForSymptom, type AppLink, type Ev, type Item, type Kind, type LinkKind, type Pat, type Redesign,
  poorSleepOffer, scanOf, splitList, withScan, type ScanMark,
} from './data'
import { routinesOf } from './daily'
import { SENSE_LABEL, SENSE_NAMES, senseLabel, type SenseEntry, type SenseName, type Sensory } from './extras'
import { BodyPanel } from './bodyPage'
import { ScanCircles } from './scanPage'
import { EVERY, PLACE_NAMES, canAskWhere, isBodyGroup, scanName, type ScanPlace } from './scanBody'
import { ToolCircles } from './toolCircles'
import { Honey, STRIPE_SHADES, Tabs, tint, type Circle } from './circles'
import { FeelDot, FeelFold, FeelPanel, FeelRow, FeltBar, MightFeel, openFeel } from './feel'
import { playable } from './playable'
import { SOUNDS, type SoundId } from './sound'
import { STIMS } from './stims'
import { shelf, songsOf } from './melodies'
import { SoundButton } from './sounds'
import { STONES, notYet, question } from './onboard'
import { ConfirmExample, STONE_PAGE, StepCard, Stones, confirmed, emptyDraft, type Draft } from './firstVisits'
import { KIND_SECTION, SECTIONS, type SectionId } from './theme'
import { ToolTagPanel, tagNames, tagsOf } from './tags'
import { SKILLS } from './skills'
import { LifePart } from './lifePages'
import { UrgentLink, peopleOf, setPeople } from './urgent'
import { lifeForPat, lifeLine } from './life'
import { LONGS, helpedCount, isMedicine, lastDose } from './record'
import { around, cycleInfo, cyclePat, eventWhen, oftenLine } from './cycle'
import { AroundRows, BleedRows, CycleFoot, CycleSub } from './cyclePages'
import { AddPanel, MANY, Bar, EmptyStart, FootBtn, Hold, LateSelect, Page, Panel, Stripes, fmtDay, fmtShort, fmtTime } from './ui'

export type Screen =
  | { name: 'home' }
  | { name: 'list'; kind: Exclude<Kind, 'tool'> }
  | { name: 'item'; id: string }
  | { name: 'patterns' }
  | { name: 'pat'; id: string; fresh?: boolean }
  | { name: 'tools' }
  | { name: 'toolsFor'; pat?: string; feel?: string; edit?: boolean }
  | { name: 'events' }
  | { name: 'log'; ev: Ev; isNew: boolean }
  | { name: 'stim' } | { name: 'stimFull'; id: string } | { name: 'sound'; id: SoundId }
  | { name: 'timer' } | { name: 'routines' } | { name: 'routine'; id: string } | { name: 'meals' } | { name: 'sleep' }
  | { name: 'words' } | { name: 'senses' } | { name: 'sense'; id: string } | { name: 'favorites' } | { name: 'favorite'; id: string; item?: string } | { name: 'backup' }
  | { name: 'values' } | { name: 'valueSort' } | { name: 'bullseye' }
  | { name: 'practice' } | { name: 'practiceToday' } | { name: 'exercise'; id: string } | { name: 'feelings'; sel?: number; col?: number } | { name: 'feeling'; core: string; word: string } | { name: 'body' }
  | { name: 'skills' } | { name: 'skill'; id: string }
  | { name: 'life' } | { name: 'activity'; id: string }
  | { name: 'packing' } | { name: 'pack'; id: string }
  | { name: 'record'; id: string } | { name: 'profile' } | { name: 'nights' }
  | { name: 'cycleChart' } | { name: 'cycleCal'; month?: string }
  | { name: 'journal' } | { name: 'entry'; id: string; pre?: JTag[] }
  | { name: 'soon'; section: SectionId }

export interface Ctx {
  r: Redesign
  /** Saves; with text, shows the Undo bar. */
  set: (r: Redesign, undo?: string) => void
  go: (s: Screen) => void
  back: () => void
  /** Shows the Undo bar for something that isn't saved data (a timer reset, a cleared pick). */
  offer: (text: string, undo: () => void) => void
  /** Lists kept outside the redesign's data that other pages can link to. */
  app: { favs: FavoriteList[]; sensory: Sensory
    /** How many things were logged since the last backup, once it's time for one (0 until then). */
    unsaved?: number
    /** On an iPhone in Safari, where data can be cleared: whether anything's logged yet, and closing the note. */
    homeNote?: { logged: boolean; done: () => void } }
}

/** Opens an item: a tool from elsewhere in the app opens that page, anything else (Sensory's included) its own page. */
export const openItem = (ctx: Ctx, x: Item) => ctx.go(x.link && x.link.name !== 'sense' ? x.link as Screen : { name: 'item', id: x.id })

/** One thing elsewhere in the app that can be a tool. sense is the Sensory entry it comes from. */
export interface AppThing { name: string; link: AppLink; sense?: string }

const PAGES: [SectionId, Screen][] = [
  ['timer', { name: 'timer' }], ['feelings', { name: 'feelings' }], ['words', { name: 'words' }],
  ['values', { name: 'values' }], ['meals', { name: 'meals' }], ['sleep', { name: 'sleep' }],
]

/** Birdsong's saved melodies, as things to open (each plays its melody). */
const melodyThings = (): AppThing[] => songsOf(shelf.opts ?? {}).map((x) => ({ name: `Birdsong · ${x.name}`, link: { name: 'stimFull', id: `drops:song:${x.id}` } }))

/** Everything elsewhere in the app that can be a tool, under the section it lives in. */
export function appThings(ctx: Ctx): [SectionId, string, AppThing[]][] {
  const { r, app } = ctx
  return ([
    ['sensory', 'SENSORY · SEEK', app.sensory.items.filter((x) => x.side === 'seek').map((x) => ({ name: x.name, link: { name: 'sense', id: x.sense }, sense: x.id }))],
    ['skills', 'SKILLS', SKILLS.map((x) => ({ name: x.name, link: { name: 'skill', id: x.id } }))],
    ['practice', 'MY PRACTICE', (r.practice?.exs ?? []).map((x) => ({ name: x.name, link: { name: 'exercise', id: x.id } }))],
    ['stim', 'SOOTHE AND PLAY', [...STIMS.flatMap((x) => [{ name: x.name, link: { name: 'stimFull', id: x.id } }, ...(x.id === 'drops' ? melodyThings() : [])]), ...SOUNDS.map((x) => ({ name: x.name, link: { name: 'sound', id: x.id } }))]],
    ['routines', 'ROUTINES', routinesOf(r).map((x) => ({ name: x.name, link: { name: 'routine', id: x.id } }))],
    // one fold per Favorites list, with each thing in it on its own (a list as a whole isn't a tool)
    ...app.favs.map((l) => ['favorites', `FAVORITES · ${l.name.toUpperCase()}`, [...l.items, ...(l.groups ?? []).flatMap((g) => g.items)]
      .map((x) => ({ name: x, link: { name: 'favorite', id: l.id, item: x } }))]),
    ['patterns', 'OTHER PAGES', PAGES.map(([sec, to]) => ({ name: SECTIONS[sec].name, link: to as AppLink }))],
  ] as [SectionId, string, AppThing[]][]).filter(([, , xs]) => xs.length > 0)
}

/** The tool item for an app thing, if there is one yet. */
function toolFor(ctx: Ctx, t: AppThing): Item | undefined {
  const { r, app } = ctx
  if (t.sense) {
    const e = app.sensory.items.find((x) => x.id === t.sense)
    return r.items.find((x) => x.id === e?.tool && x.kind === 'tool')
  }
  return r.items.find((x) => x.kind === 'tool' && sameLink(x.link, t.link))
}

/** Makes (or finds) the tool for an app thing. A Sensory one is the same tool its Tool tick makes. */
function makeTool(ctx: Ctx, t: AppThing, r = ctx.r): [Redesign, Item] {
  const { app } = ctx
  const have = toolFor({ ...ctx, r }, t)
  if (have) return [r, have]
  if (!t.sense) {
    // Routines start from a starter list until saved: save it so the link keeps pointing at the same one.
    const r1 = t.link.name === 'routine' && !r.routines ? { ...r, routines: routinesOf(r) } : r
    return linkTool(r1, t.name, t.link)
  }
  return senseItem(r, app.sensory, app.sensory.items.find((x) => x.id === t.sense)!)
}

/**
 * The patterns a page elsewhere in the app is a tool for, shown on that page, with Change to tick patterns
 * from there too (the same link as ticking it on the pattern). compact is one line, for the stim options panel.
 */

/** What something is tagged for, by name: patterns, symptoms, feelings (Birdsong shows a scale's beside its name). */
export function forNames(ctx: Ctx, thing: AppThing): string[] {
  return tagNames(ctx.r, tagsOf(ctx.r, toolFor(ctx, thing)))
}

/**
 * The row that tags something for patterns, symptoms or feelings. word adds a box at the top of its panel for a word of
 * your own (Birdsong's mood word for a scale), shown first on the row.
 */
export function ForPats({ ctx, thing, compact, label = 'For', word }: {
  ctx: Ctx; thing: AppThing; compact?: boolean; label?: string
  word?: { value: string; set: (s: string) => void }
}) {
  const { r } = ctx
  const [open, setOpen] = useState(false)
  const item = toolFor(ctx, thing)
  const tags = tagsOf(r, item)
  const top = word && <label class="for-word"><span>Your own word</span>
    <input class="field" value={word.value} onInput={(e) => word.set(e.currentTarget.value)} aria-label="Your own word" />
  </label>
  const panel = open && <ToolTagPanel ctx={ctx} title={`${thing.name} · for`} tool={item} top={top} make={(base) => makeTool(ctx, thing, base)} onClose={() => setOpen(false)} />
  if (compact) return <>
    <div class="sp-row"><span>{label}</span>
      <button class="sp-for" onClick={() => setOpen(true)}>{[...(word?.value.trim() ? [word.value.trim()] : []), ...tagNames(r, tags)].join(', ') || '+ Pattern, symptom or feeling'}</button>
    </div>
    {panel}
  </>
  return <>
    <Bar section="patterns" right={item && tagNames(r, tags).length > 0 && <button class="bar-link" onClick={() => setOpen(true)}>Change</button>}>FOR</Bar>
    {item ? <TagRows ctx={ctx} item={item} onAdd={() => setOpen(true)} /> : <div class="plain"><button class="plain-add" onClick={() => setOpen(true)}>+ Pattern, symptom or feeling</button></div>}
    {panel}
  </>
}

/** What a tool is for, one row each: its patterns, symptoms and feelings. */
function TagRows({ ctx, item, onAdd }: { ctx: Ctx; item: Item; onAdd: () => void }) {
  const { r } = ctx
  const pats = patsOf(r, item), syms = symptomsFor(r, item), feels = feelsOf(r, item)
  return (
    <div class="plain">
      {pats.map((p) => <PatRow key={p.id} p={p} ctx={ctx} />)}
      {syms.map((x) => <ItemRow key={x.id} ctx={ctx} x={x} />)}
      {feels.map((k) => <FeelRow key={k} ctx={ctx} k={k} />)}
      {!pats.length && !syms.length && !feels.length && <button class="plain-add" onClick={onAdd}>+ Pattern, symptom or feeling</button>}
    </div>
  )
}

function ItemRow({ ctx, x }: { ctx: Ctx; x: Item }) {
  return (
    <div class="row">
      <Hold text={x.name} onTap={() => openItem(ctx, x)} class="row-main">
        <span class="row-name">{x.name}</span><span class="row-go" aria-hidden="true">›</span>
      </Hold>
    </div>
  )
}

const sentence = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bi\b/g, 'I')

const KIND_WORD: Record<Kind, string> = { scan: 'Scan', trigger: 'trigger', symptom: 'symptom', tool: 'tool' }
const LINK_WORD: Record<LinkKind, string> = { trigger: 'CAN LEAD TO', symptom: 'PART OF', tool: 'FOR' }

// ---------- Home ----------

type Tile = { id: SectionId; go: Screen; two?: boolean }

/** A tile name on two lines: a short joining word stays with the word after it ("Soothe" / "and Play"). */
const twoLines = (name: string) => name.replace(/ (and|or|&) /g, ' $1\u00a0').split(' ')

export const MOTTO = 'We’ve got this.'

/** The words at the top of Home. Tap to change them. */
function Motto({ r, set }: { r: Redesign; set: Ctx['set'] }) {
  const [edit, setEdit] = useState<string | null>(null)
  const text = r.motto ?? MOTTO
  const done = () => { if (edit !== null) set({ ...r, motto: edit.replace(/\s+$/, '').replace(/^\s*\n/, '') }); setEdit(null) }
  return edit === null
    ? <button class="motto" onClick={() => setEdit(text)} aria-label={`${text || 'Words at the top'}. Tap to change`}>{text}</button>
    : <div class="motto-form">
      <textarea class="motto motto-in" value={edit} rows={Math.max(2, edit.split('\n').length + 1)} autoFocus aria-label="Words at the top"
        onInput={(e) => setEdit(e.currentTarget.value)} onBlur={done} />
      <button class="motto-done" onMouseDown={(e) => e.preventDefault()} onClick={done}>Done</button>
    </div>
}

export function Home({ ctx }: { ctx: Ctx }) {
  const { go, r, set } = ctx
  const [editing, setEditing] = useState(false)
  const [reopen, setReopen] = useState<string | null>(null)
  const dim = useDim()
  const own = r.hidden ?? []
  // Parts a new person hasn't reached yet stay off Home (faded while editing) until their stone comes up.
  const coming = notYet(r.onboard)
  const hidden = [...own, ...coming]
  const flip = (id: SectionId) => set({ ...r, hidden: own.includes(id) ? own.filter((x) => x !== id) : [...own, id] })
  const stone = question(r.onboard) ?? (reopen ? STONES.find((s) => s.id === reopen && r.onboard && !r.onboard.done) ?? null : null)
  const tile = ({ id, go: to, two }: Tile, cls: string) => {
    const off = hidden.includes(id)
    const later = coming.includes(id)
    return (
      <button key={id} class={`tile ${cls}${off ? ' off' : ''}`} style={`--c:${SECTIONS[id].color}`} aria-pressed={editing && !later ? !off : undefined}
        aria-label={editing ? `${SECTIONS[id].name}: ${later ? 'coming on a later visit' : off ? 'hidden, tap to show' : 'shown, tap to hide'}` : undefined}
        onClick={() => (editing ? (later ? undefined : flip(id)) : go(to))}>
        {two ? twoLines(SECTIONS[id].name).map((w, i) => <span key={i}>{w}</span>) : SECTIONS[id].name}
        {id === 'events' && !editing && !!r.drafts?.length && <small class="tile-note">{r.drafts.length} to finish</small>}
        {id === 'routines' && <small class="tile-note">and packing</small>}
        {editing && !later && <span class="tile-mark" aria-hidden="true">{off ? '+' : '✕'}</span>}
      </button>
    )
  }
  // A row keeps only the tiles that are shown (all of them while editing), spread across its width.
  const row = (tiles: [Tile, string][]) => {
    const shown = tiles.filter(([t]) => editing || !hidden.includes(t.id))
    if (!shown.length) return null
    return <div class="row3" style={`grid-template-columns:repeat(${shown.length},1fr)`}>{shown.map(([t, cls]) => t.id === 'events'
      ? <div class="tile-plus" key="events">{tile(t, cls)}
        {!editing && <button class="tile-add" aria-label="Log" onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>+</button>}</div>
      : tile(t, cls))}</div>
  }
  // Home is grouped by when you need it (Stellyn, 2026-12-23): a small gray label, then rows of no more than three.
  const group = (label: string, rows: (preact.JSX.Element | null)[]) => rows.some(Boolean)
    ? <section class="cluster" aria-label={sentence(label)}><h2 class="home-lbl">{label}</h2>{rows}</section> : null
  return (
    <main class={`home${editing ? ' editing' : ''}`} tabIndex={-1} aria-label="Home">
      <div class="home-top"><Motto r={r} set={set} />
        <SoundButton />
      </div>
      {r.onboard && !r.onboard.done && !editing && <Stones ctx={ctx} onOpen={(s) => (s === STONES[r.onboard!.step] ? setReopen(s.id) : go(STONE_PAGE[s.id]))} />}
      {stone && !editing && <StepCard key={stone.id} ctx={{ ...ctx, set: (r2, u) => { setReopen(null); set(r2, u) } }} stone={stone} />}
      <EndedNote name={r.routines?.find((x) => x.id === ended()?.owner)?.name} onOpen={() => { const e = ended(); closeEnded(); if (e) go(runPage(e.owner)) }} />
      {ctx.app.homeNote && !stone && !editing && <section class="ob-card" style="--c:#5E5D62">
        <div class="ob-head"><span>Add Ebbaloo to your Home Screen</span><button class="ob-x" aria-label="Not now" onClick={ctx.app.homeNote.done}>✕</button></div>
        <p class="home-note">Safari can clear what you log after 7 days without a visit. The Home Screen app keeps it. Tap Share, then Add to Home Screen.{ctx.app.homeNote.logged && ' It starts empty there, so save a backup here first and restore it there.'}</p>
      </section>}
      {group('RIGHT NOW', [
        row([[{ id: 'tools', go: { name: 'tools' } }, 'mid'], [{ id: 'skills', go: { name: 'skills' } }, 'mid']]),
        row([[{ id: 'words', go: { name: 'words' }, two: true }, 'mid'], [{ id: 'stim', go: { name: 'stim' }, two: true }, 'mid'], [{ id: 'timer', go: { name: 'timer' }, two: true }, 'mid']]),
        row([[{ id: 'scan', go: { name: 'list', kind: 'scan' } }, 'mid'], [{ id: 'feelings', go: { name: 'feelings' }, two: true }, 'mid'], [{ id: 'meals', go: { name: 'meals' }, two: true }, 'mid']]),
      ])}
      {group('EVERY DAY', [
        row([[{ id: 'routines', go: { name: 'routines' } }, 'small'], [{ id: 'sleep', go: { name: 'sleep' } }, 'small'], [{ id: 'practice', go: { name: 'practice' } }, 'small']]),
      ])}
      {group('KEEP TRACK', [
        row([[{ id: 'triggers', go: { name: 'list', kind: 'trigger' } }, 'small'], [{ id: 'symptoms', go: { name: 'list', kind: 'symptom' } }, 'small'], [{ id: 'life', go: { name: 'life' }, two: true }, 'small']]),
        row([[{ id: 'events', go: { name: 'events' } }, 'small log-tile'], [{ id: 'journal', go: { name: 'journal' } }, 'small']]),
      ])}
      {group('ABOUT ME', [
        row([[{ id: 'patterns', go: { name: 'patterns' }, two: true }, 'small'], [{ id: 'sensory', go: { name: 'senses' } }, 'small']]),
        row([[{ id: 'values', go: { name: 'values' } }, 'small'], [{ id: 'favorites', go: { name: 'favorites' } }, 'small']]),
      ])}
      {/* Until Word Help or Skills is on Home there's no other way to Urgent help. */}
      {!editing && ((r.onboard && !r.onboard.done) || (hidden.includes('words') && hidden.includes('skills')))
        && <div class="lock-urgent"><UrgentLink people={peopleOf(r)} onPeople={(people) => set(setPeople(r, people))} /></div>}
      <div class="home-end">
        {editing
          ? <>{coming.length > 0 && <button class="home-backup" onClick={() => set({ ...r, onboard: { ...r.onboard!, step: STONES.length - 1, done: true } })}>Show all now</button>}
            <button class="home-backup" onClick={() => setEditing(false)}>Done</button></>
          : <><button class="home-backup" onClick={() => setEditing(true)}>Edit</button><button class={`home-backup${ctx.app.unsaved ? ' due' : ''}`} onClick={() => go({ name: 'backup' })}>{ctx.app.unsaved ? `Back up · ${ctx.app.unsaved} new` : 'Backup'}</button><button class="home-backup" aria-pressed={dim} onClick={() => setDim(!dim)}>Dark mode</button>{hasPassword() && <button class="home-backup" onClick={lockTheApp}>Lock</button>}</>}
      </div>
      <img class="home-name" src={`${import.meta.env.BASE_URL}wordmark-top.svg`} alt="ebbaloo" />
    </main>
  )
}

// ---------- Scan, Triggers, Symptoms ----------

/** A list page: groups under bars, subgroups in stripes. Footer Edit, Add, Log; Log turns rows into checkboxes. */
export function ItemList({ ctx, kind }: { ctx: Ctx; kind: Exclude<Kind, 'tool'> }) {
  const { r, set, go, back } = ctx
  const section = KIND_SECTION[kind]
  const [mode, setMode] = useState<'view' | 'log' | 'edit'>('view')
  // Scan's picks say where on the body; the other lists' are only the thing.
  const [picked, setPicked] = useState<ScanMark[]>([])
  const [adding, setAdding] = useState(false)
  const [fresh, setFresh] = useState<Fresh>({})
  const groups = groupsOf(r, kind)
  const flip = (id: string, at?: ScanPlace) => setPicked(picked.some((m) => m.id === id && m.at === at) ? picked.filter((m) => m.id !== id || m.at !== at) : [...picked, { id, ...(at ? { at } : {}) }])

  const row = (x: Item) => {
    if (mode === 'log') {
      const on = picked.some((m) => m.id === x.id)
      return (
        <label class="row check" key={x.id}>
          <input type="checkbox" checked={on} onChange={() => flip(x.id)} />
          <span>{x.name}</span>
        </label>
      )
    }
    return (
      <div class="row" key={x.id}>
        <Hold text={x.name} onTap={() => go({ name: 'item', id: x.id })} class="row-main">
          <span class="row-name">{x.name}</span>
          {kind !== 'scan' && <span class="row-small">{linkNames(r, x) || (x.sub === 'sensory' ? 'from Sensory' : '')}</span>}
          <span class="row-go" aria-hidden="true">›</span>
        </Hold>
      </div>
    )
  }

  const startLog = () => {
    const ids = picked.map((m) => m.id)
    const pre: Partial<Ev> = kind === 'scan' ? withScan({ scan: [] }, picked) : kind === 'trigger' ? { triggers: ids } : { symptoms: ids.map((id) => ({ id })) }
    const linked = [...new Set(ids.flatMap((id) => patsOf(r, r.items.find((x) => x.id === id)!).map((p) => p.id)))]
    go({ name: 'log', isNew: true, ev: newEvent({ ...pre, ...(linked.length === 1 ? { pat: linked[0] } : {}) }) })
  }

  const footer = mode === 'log'
    // Cancel keeps what's ticked, so a stray tap loses nothing; Clear unticks it all.
    ? <><FootBtn quiet onClick={() => setMode('view')}>Cancel</FootBtn>{picked.length > 0 && <FootBtn quiet onClick={() => { const was = picked; setPicked([]); ctx.offer('Picks cleared', () => setPicked(was)) }}>Clear</FootBtn>}<FootBtn log onClick={startLog}>Next</FootBtn></>
    : mode === 'edit'
      ? <FootBtn onClick={() => setMode('view')}>Done</FootBtn>
      : <><FootBtn onClick={() => setMode('edit')}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn><FootBtn log onClick={() => setMode('log')}>{picked.length ? `Log · ${picked.length}` : 'Log'}</FootBtn></>

  return (
    <Page section={section} onBack={back} footer={footer}>
      {kind === 'scan' && mode !== 'edit' && <ScanCircles items={r.items.filter((x) => x.kind === 'scan')} groups={groups} picked={picked} logging={mode === 'log'}
        onTap={(x, at) => mode === 'log' ? flip(x.id, at) : go({ name: 'item', id: x.id })} />}
      {(kind !== 'scan' || mode === 'edit') && groups.map((g) => {
        const items = r.items.filter((x) => x.kind === kind && x.group === g)
        const blocks = itemBlocks(items)
        if (!blocks.length) return null
        return <Fragment key={g}><Bar>{g}</Bar>{mode === 'edit'
          ? <EditGroup ctx={ctx} kind={kind} group={g} items={items} groups={groups} fresh={fresh} setFresh={setFresh} />
          : <Stripes cols={1} blocks={blocks.map((b) => b.items.map(row))}
            labels={blocks.map((b) => b.subgroup && <SubLabel name={b.subgroup} />)} />}</Fragment>
      })}
      {adding && <AddPanel placeholder={MANY} title={`Add to ${SECTIONS[section].name}`} groups={groups} subsOf={(g) => subgroupsOf(r, kind, g)} onClose={() => setAdding(false)}
        onAdd={(name, group, sub) => { set(splitList(name).reduce((acc, n) => addItem(acc, kind, n, group, sub)[0], r)); setAdding(false) }} />}
    </Page>
  )
}

/** A subgroup's name on top of its stripe. */
function SubLabel({ name }: { name: string }) {
  return <Hold text={name} class="sub-name">{name}</Hold>
}

/** Subgroups made in Edit that nothing has been moved into yet, by group. */
type Fresh = Record<string, string[]>

/**
 * One group in Edit mode, set out like Word Help's words inside words: each subgroup is a row of its own
 * (rename, ▾ to move the whole subgroup to another group, ↑ ↓, ✕), with its things under it after ↳.
 * Each thing's ▾ moves it to another group, or inside a subgroup of its group, or back out. "+ Subgroup" at the end makes one.
 */
function EditGroup({ ctx, kind, group, items, groups, fresh, setFresh }: { ctx: Ctx; kind: Kind; group: string; items: Item[]; groups: string[]; fresh: Fresh; setFresh: (f: (old: Fresh) => Fresh) => void }) {
  const { r, set } = ctx
  const [typing, setTyping] = useState('')
  const bs = itemBlocks(items)
  const real = bs.flatMap((b) => (b.subgroup ? [b.subgroup] : []))
  const empty = (fresh[group] ?? []).filter((n) => !real.includes(n))
  const subs = [...real, ...empty]
  const fix = (f: (ns: string[]) => string[]) => setFresh((old) => ({ ...old, [group]: f(old[group] ?? []) }))
  const dropFresh = (n: string) => fix((ns) => ns.filter((x) => x !== n))
  // A new subgroup stops being new once something is in it; after that it lives in the things themselves.
  useEffect(() => { if ((fresh[group] ?? []).some((n) => real.includes(n))) fix((ns) => ns.filter((n) => !real.includes(n))) })
  const add = () => {
    const n = typing.trim()
    if (n && !subs.some((x) => x.toLowerCase() === n.toLowerCase())) fix((ns) => [...ns, n])
    setTyping('')
  }
  const subRow = (n: string, i: number) => {
    const isEmpty = !real.includes(n)
    return (
      <div class="row edit sub-edit" key={`sub:${n}`}>
        <input class="edit-name" value={n} aria-label="Subgroup name" onChange={(e) => {
          const v = e.currentTarget.value.trim()
          if (!v || v === n) return
          if (isEmpty) fix((ns) => ns.map((x) => (x === n ? v : x)))
          else set(renameSubgroup(r, kind, group, n, v))
        }} />
        <LateSelect value={group} label={`Group for ${n}`} disabled={isEmpty} onPick={(v) => set(moveSubgroup(r, kind, group, n, v))}>
          <optgroup label="Group">{groups.map((g) => <option key={g} value={g}>{sentence(g)}</option>)}</optgroup>
        </LateSelect>
        <button class="x" disabled={isEmpty || i === 0} onClick={() => set(shiftSubgroup(r, kind, group, n, -1))} aria-label={`Move ${n} up`}>↑</button>
        <button class="x" disabled={isEmpty || i >= real.length - 1} onClick={() => set(shiftSubgroup(r, kind, group, n, 1))} aria-label={`Move ${n} down`}>↓</button>
        <button class="x" onClick={() => (isEmpty ? dropFresh(n) : set(renameSubgroup(r, kind, group, n, ''), `${n} taken away`))} aria-label={`Take away ${n}`}>✕</button>
      </div>
    )
  }
  const edit = (x: Item, inside: boolean, list: Item[]) => (
    <EditRow key={x.id} item={x} groups={groups} subs={subs} inside={inside} first={list[0] === x} last={list[list.length - 1] === x} ctx={ctx} />
  )
  return (
    <div class="plain">
      {bs.filter((b) => !b.subgroup).map((b) => b.items.map((x) => edit(x, false, b.items)))}
      {bs.filter((b) => b.subgroup).map((b, i) => <Fragment key={b.subgroup}>{subRow(b.subgroup!, i)}{b.items.map((x) => edit(x, true, b.items))}</Fragment>)}
      {empty.map((n) => subRow(n, real.length))}
      <form class="row edit sub-new" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input class="edit-name" value={typing} placeholder="New subgroup" aria-label={`New subgroup in ${sentence(group)}`} onInput={(e) => setTyping(e.currentTarget.value)} />
        <button class="bar-link" disabled={!typing.trim()}>+ Add</button>
      </form>
    </div>
  )
}

// A place in the Group dropdown: a group alone, or group + subgroup.
const SEP = '\u0001'
const placeOf = (x: Item) => (x.subgroup ? `${x.group}${SEP}${x.subgroup}` : x.group)

/** In Edit mode: rename in place; ▾ moves to another group, or inside a subgroup of this group, or back out; ↑ ↓; ✕ to delete (with Undo). */
function EditRow({ item, groups, subs, inside, first, last, ctx }: { item: Item; groups: string[]; subs: string[]; inside: boolean; first: boolean; last: boolean; ctx: Ctx }) {
  const { r, set } = ctx
  const [naming, setNaming] = useState<string | null>(null)
  const [merging, setMerging] = useState(false)
  const done = () => {
    const t = naming?.trim()
    if (t) set(editItem(r, item.id, { group: t.toUpperCase(), subgroup: undefined }))
    setNaming(null)
  }
  if (naming !== null) return (
    <form class="row edit" onSubmit={(e) => { e.preventDefault(); done() }}>
      <input class="edit-name" value={naming} placeholder="New group" aria-label={`New group for ${item.name}`} autoFocus
        onInput={(e) => setNaming(e.currentTarget.value)} onBlur={done} />
      <button class="btn-solid">Move</button>
    </form>
  )
  const here = placeOf(item)
  return (
    <div class={`row edit${inside ? ' in' : ''}`}>
      {inside && <span class="edit-inside" aria-hidden="true">↳</span>}
      <input class="edit-name" value={item.name} aria-label="Name"
        onChange={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== item.name) set(editItem(r, item.id, { name: v })) }} />
      <LateSelect value={here} label={`Group for ${item.name}`} onPick={(v) => {
        if (v === '+') setNaming('')
        else if (v === 'merge') setMerging(true)
        else { const [group, sub] = v.split(SEP); set(editItem(r, item.id, { group, subgroup: sub })) }
      }}>
        <optgroup label="Group">{groups.map((g) => <option key={g} value={g}>{sentence(g)}</option>)}</optgroup>
        {subs.length > 0 && <optgroup label="Inside">{subs.map((x) => <option key={x} value={`${item.group}${SEP}${x}`}>{x}</option>)}</optgroup>}
        <optgroup label="More">
          <option value="+">New group…</option>
          <option value="merge">Merge with…</option>
        </optgroup>
      </LateSelect>
      <button class="x" disabled={first} onClick={() => set(shiftItem(r, item.id, -1))} aria-label={`Move ${item.name} up`}>↑</button>
      <button class="x" disabled={last} onClick={() => set(shiftItem(r, item.id, 1))} aria-label={`Move ${item.name} down`}>↓</button>
      <button class="x" aria-label={`Delete ${item.name}`} onClick={() => set(removeItem(r, item.id), `${item.name} deleted`)}>✕</button>
      {merging && <MergePanel ctx={ctx} item={item} onClose={() => setMerging(false)} />}
    </div>
  )
}

/** Pick the other thing, then the name to keep. Undo puts both back. */
function MergePanel({ ctx, item, onClose }: { ctx: Ctx; item: Item; onClose: () => void }) {
  const { r, set } = ctx
  const order = groupsOf(r, item.kind)
  const groups = byGroup(mergeable(r, item)).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
  return <MergePick thing={item} groups={groups} onClose={onClose} onMerge={(id, name) => set(mergeItems(r, item.id, id, name), `Merged into ${name}`)} />
}

type Named = { id: string; name: string }
function MergePick({ thing, groups, onMerge, onClose }: { thing: Named; groups: [string, Named[]][]; onMerge: (id: string, name: string) => void; onClose: () => void }) {
  const [find, setFind] = useState('')
  const [other, setOther] = useState<Named | null>(null)
  const [name, setName] = useState('')
  if (other) return (
    <Panel title={`${thing.name} + ${other.name}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; onMerge(other.id, name.trim()); onClose() }}>
        <div class="panel-label">Which name?</div>
        <div class="pick-groups">
          {[thing.name, other.name].map((n) => <button type="button" key={n} class={`pick-group${name === n ? ' on' : ''}`} aria-pressed={name === n} onClick={() => setName(n)}>{n}</button>)}
        </div>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} aria-label="Name" />
        <button class="btn-solid wide" disabled={!name.trim()}>Merge</button>
      </form>
    </Panel>
  )
  const shown = groups.map(([g, xs]) => [g, xs.filter((x) => x.name.toLowerCase().includes(find.trim().toLowerCase()))] as const).filter(([, xs]) => xs.length)
  return (
    <Panel title={`Merge ${thing.name} with`} onClose={onClose}>
      <input class="field" type="search" value={find} placeholder="Find" aria-label="Find" onInput={(e) => setFind(e.currentTarget.value)} />
      <div class="panel-list">
        {shown.map(([g, xs]) => (
          <Fragment key={g}>
            <Bar>{g}</Bar>
            <div class="plain">{xs.map((x) => <div class="row" key={x.id}><button class="row-main" onClick={() => { setOther(x); setName(x.name) }}><span class="row-name">{x.name}</span></button></div>)}</div>
          </Fragment>
        ))}
      </div>
    </Panel>
  )
}

// ---------- one item ----------

export function ItemPage({ ctx, id }: { ctx: Ctx; id: string }) {
  const { r, set, go, back } = ctx
  const item = r.items.find((x) => x.id === id)
  const [linking, setLinking] = useState(false)
  const [sensing, setSensing] = useState(false)
  if (!item) return <Page section="patterns" title="Deleted" onBack={back} />
  const section = KIND_SECTION[item.kind]
  const linked = patsOf(r, item)
  const feels = item.kind === 'symptom' ? [] : feelsOf(r, item)
  const syms = item.kind === 'tool' ? symptomsFor(r, item) : []
  const tools = item.kind === 'symptom' ? toolsForSymptom(r, item) : []
  // A symptom that is also a word on the wheel (Anxious) links to that feeling, unless it's about the body (Tired).
  const same = item.kind === 'symptom' && !item.sense ? feelNamed(item.name) : undefined
  const play = item.sub === 'sensory' && item.sense ? playable(item.name, item.sense) : null
  const evs = eventsWith(r, item.id)
  const did = item.kind === 'tool' ? helpedCount(r, item.id) : { n: 0, of: 0 }
  const cyc = item.kind === 'symptom' ? <CycleTag ctx={ctx} thing={`s:${item.id}`} /> : null
  const log = () => {
    const pre: Partial<Ev> = item.kind === 'scan' ? { scan: [item.id] } : item.kind === 'trigger' ? { triggers: [item.id] }
      : item.kind === 'symptom' ? { symptoms: [{ id: item.id }] } : { tools: [{ id: item.id }] }
    go({ name: 'log', isNew: true, ev: newEvent({ ...pre, ...(linked.length === 1 ? { pat: linked[0].id } : {}) }) })
  }
  return (
    <Page section={section} title={item.name} onBack={back} sub={<div class="pg-sub">{sentence(item.group)}
        {item.sense && <> · <button class="sub-link" onClick={() => go({ name: 'sense', id: item.sense! })}>{senseLabel(item.sense)}</button></>}
        {same && <> · <button class="sub-link" onClick={() => openFeel(ctx, same)}>Feeling</button></>}
      {cyc}</div>}
      footer={<FootBtn log onClick={log}>Log</FootBtn>}>
      {play && (
        <div class="plain">
          <div class="row">
            <Hold text={item.name} onTap={() => go('sound' in play ? { name: 'sound', id: play.sound } : { name: 'stimFull', id: play.stim })} class="row-main">
              <span class="row-name">Play {item.name}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>
        </div>
      )}
      {item.link && item.link.name !== 'sense' && (
        <div class="plain">
          <div class="row">
            <Hold text={item.name} onTap={() => openItem(ctx, item)} class="row-main">
              <span class="row-name">Open {item.name}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>
        </div>
      )}
      {item.kind !== 'scan' && <>
        <Bar section="patterns" right={(linked.length > 0 || syms.length > 0 || feels.length > 0) && <button class="bar-link" onClick={() => setLinking(true)}>Change</button>}>{LINK_WORD[item.kind as LinkKind]}</Bar>
        {item.kind === 'tool' ? <TagRows ctx={ctx} item={item} onAdd={() => setLinking(true)} /> : <div class="plain">
          {linked.map((p) => <PatRow key={p.id} p={p} ctx={ctx} />)}
          {feels.map((k) => <FeelRow key={k} ctx={ctx} k={k} />)}
          {!linked.length && !feels.length && <button class="plain-add" onClick={() => setLinking(true)}>{item.kind === 'symptom' ? '+ Pattern' : '+ Pattern or feeling'}</button>}
        </div>}
      </>}
      {tools.length > 0 && <>
        <Bar section="tools">TOOLS</Bar>
        <div class="plain">{tools.map((x) => <ItemRow key={x.id} ctx={ctx} x={x} />)}</div>
      </>}
      {item.kind === 'scan' && <MightFeel ctx={ctx} item={item} />}
      {evs.length > 0 && <>
        <Bar section="events" right={did.of > 0 && <span class="bar-small">Helped {did.n} of {did.of} {did.of === 1 ? 'time' : 'times'}</span>}>EVENTS</Bar>
        <EventRows ctx={ctx} evs={evs.slice(0, 8)} dated />
      </>}
      {item.kind === 'symptom' && <JournalRows ctx={ctx} tag={{ kind: 'sym', id: item.id }} />}
      {item.sense || sensing
        ? <label class="item-sense">Sense
          <select class="quiet-select" value={item.sense ?? ''} autoFocus={sensing && !item.sense}
            onChange={(e) => set(setSense(r, item.id, (e.currentTarget.value || undefined) as SenseName | undefined))}>
            <option value="">None</option>
            {SENSE_NAMES.map((s) => <option key={s} value={s}>{SENSE_LABEL[s]}</option>)}
          </select>
        </label>
        : <button class="plain-add sense-add" onClick={() => setSensing(true)}>+ Sense</button>}
      <div class="item-end">
        <button class="plain-delete" onClick={() => { set(removeItem(r, item.id), `${item.name} deleted`); back() }}>Delete</button>
      </div>
      {linking && (item.kind === 'tool'
        ? <ToolTagPanel ctx={ctx} title={`${item.name} · for`} tool={item} make={(base) => [base, item]} onClose={() => setLinking(false)} />
        : <LinkPats ctx={ctx} item={item} onClose={() => setLinking(false)} />)}
    </Page>
  )
}

function PatRow({ p, ctx }: { p: Pat; ctx: Ctx }) {
  return (
    <div class="row">
      <Hold text={p.name} onTap={() => ctx.go({ name: 'pat', id: p.id })} class="row-main">
        <span class="row-name">{p.name}</span><span class="row-go" aria-hidden="true">›</span>
      </Hold>
    </div>
  )
}

/** Tick the patterns an item belongs to, or start a new one. */
function LinkPats({ ctx, item, onClose }: { ctx: Ctx; item: Item; onClose: () => void }) {
  const { r, set } = ctx
  const [name, setName] = useState('')
  const on = (p: Pat) => p[patField(item.kind as LinkKind)].includes(item.id)
  return (
    <Panel title={`${item.name} · ${LINK_WORD[item.kind as LinkKind].toLowerCase()}`} onClose={onClose}>
      <div class="panel-list">
        {r.pats.map((p) => (
          <label class="row check" key={p.id}>
            <input type="checkbox" checked={on(p)} onChange={() => set(setLink(r, p.id, item, !on(p)))} /><span>{p.name}</span>
          </label>
        ))}
      </div>
      <form class="inline-add" onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        set(splitList(name).reduce((acc, n) => { const have = acc.pats.find((x) => norm(x.name) === norm(n)); const [r2, p] = have ? [acc, have] : addPat(acc, n); return setLink(r2, p.id, item, true) }, r))
        setName('')
      }}>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="New pattern; another" aria-label="New pattern" />
        <button class="btn-solid" disabled={!name.trim()}>Add</button>
      </form>
      {item.kind !== 'symptom' && <FeelFold ctx={ctx} chosen={feelsOf(r, item)} onToggle={(k, on) => set(setFeel(r, k, item, on))} />}
    </Panel>
  )
}

// ---------- Patterns ----------

export function Patterns({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [adding, setAdding] = useState(false)
  /** An example picked from the list, being ticked through before it's added. */
  const [fromList, setFromList] = useState<Example | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  // The same list as the first visit, less what's already tracked.
  const left = EXAMPLE_PATS.filter((ex) => !r.pats.some((p) => norm(p.name) === norm(ex.name)))
  if (fromList) return (
    <ConfirmExample ex={fromList} draft={draft} setDraft={setDraft} onBack={() => { setFromList(null); setAdding(true) }}
      sub={<p class="pg-sub">You can add more later</p>}
      footer={<FootBtn solid onClick={() => {
        const r2 = addExample(r, confirmed(fromList, draft))
        const p = r2.pats.find((x) => norm(x.name) === norm(fromList.name))
        set(r2); setFromList(null)
        if (p) go({ name: 'pat', id: p.id, fresh: true })
      }}>Add {fromList.name}</FootBtn>} />
  )
  const footer = mode === 'edit'
    ? <FootBtn onClick={() => setMode('view')}>Done</FootBtn>
    : <><FootBtn onClick={() => setMode('edit')}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn>
      <FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>Log</FootBtn></>
  return (
    <Page section="patterns" onBack={back} footer={footer}>
      <Stripes cols={1} blocks={r.pats.map((p) => [mode === 'edit'
        ? (
          <div class="row edit" key={p.id}>
            <input class="edit-name" value={p.name} aria-label="Name"
              onChange={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== p.name) set(renamePat(r, p.id, v)) }} />
            <button class="x" aria-label={`Delete ${p.name}`} onClick={() => set(removePat(r, p.id), `${p.name} deleted`)}>✕</button>
          </div>
        ) : (
          <div class="row" key={p.id}>
            <Hold text={p.name} onTap={() => go({ name: 'pat', id: p.id })} class="row-main">
              <span class="row-name">{p.name}</span>
              <span class="row-small">{countThisMonth(r, p.id) ? `${countThisMonth(r, p.id)} this month` : ''}</span>
              <span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>
        )])} />
      {!r.pats.length && <EmptyStart onClick={() => setAdding(true)}>Add a pattern</EmptyStart>}
      {adding && <AddPanel title="Add a pattern" placeholder={left.length ? 'Or type your own' : 'Name'} onClose={() => setAdding(false)}
        top={left.length > 0 && <select class="field pat-from-list" aria-label="Pick from the list" value=""
          onChange={(e) => { const ex = left.find((x) => x.name === e.currentTarget.value); if (ex) { setAdding(false); setFromList(ex); setDraft(emptyDraft()) } }}>
          <option value="">Pick from the list ▾</option>
          {left.map((ex) => <option key={ex.name} value={ex.name}>{ex.name}</option>)}
        </select>}
        onAdd={(name) => {
          const ex = left.find((x) => norm(x.name) === norm(name))
          if (ex) { setAdding(false); setFromList(ex); setDraft(emptyDraft()); return }
          const [r2, p] = addPat(r, name); set(r2); setAdding(false); go({ name: 'pat', id: p.id, fresh: true })
        }} />}
    </Page>
  )
}

export function PatPage({ ctx, id, fresh }: { ctx: Ctx; id: string; fresh?: boolean }) {
  const { r, set, go, back } = ctx
  const p = r.pats.find((x) => x.id === id)
  const [picking, setPicking] = useState<LinkKind | null>(null)
  const [feeling, setFeeling] = useState(false)
  const [merging, setMerging] = useState(false)
  // Events logged as Not sure yet, newest first, that can be moved into this pattern.
  const unsure = r.events.filter((e) => !e.pat)
  const [moving, setMoving] = useState(!!fresh && unsure.length > 0)
  if (!p) return <Page section="patterns" title="Deleted" onBack={back} />
  const list = (kind: LinkKind) => p[patField(kind)].map((i) => r.items.find((x) => x.id === i)).filter((x): x is Item => !!x)
  const evs = r.events.filter((e) => e.pat === p.id)
  const feels = p.feelings ?? []
  const setFeels = (feelings: string[]) => set({ ...r, pats: r.pats.map((x) => (x.id === p.id ? { ...x, feelings } : x)) })
  // Tools tried for this pattern that never helped, from the pattern itself or its logs.
  const nohelp = [...new Set([
    ...(p.nohelp ?? []),
    ...evs.flatMap((e) => e.tools.map((t) => t.id)).filter((id) => {
      const rated = evs.flatMap((e) => e.tools.filter((t) => t.id === id && t.eff).map((t) => t.eff))
      return rated.length > 0 && !rated.some((x) => helped(x))
    }),
  ])].filter((id) => !p.tools.includes(id)).map((i) => r.items.find((x) => x.id === i)).filter((x): x is Item => !!x)
  // What came up in this pattern's events but isn't on it yet, with how many of its events had it. Nothing is added until tapped.
  const seen = (kind: LinkKind) => {
    const have = new Set([...p[patField(kind)], ...(kind === 'tool' ? nohelp.map((x) => x.id) : [])])
    const counts = new Map<string, number>()
    for (const e of evs) {
      const ids = kind === 'trigger' ? e.triggers : kind === 'symptom' ? e.symptoms.map((x) => x.id) : e.tools.filter((t) => helped(t.eff)).map((t) => t.id)
      for (const i of new Set(ids)) if (!have.has(i)) counts.set(i, (counts.get(i) ?? 0) + 1)
    }
    return [...counts].sort((a, b) => b[1] - a[1])
      .map(([i, n]) => ({ x: r.items.find((y) => y.id === i), n })).filter((o): o is { x: Item; n: number } => !!o.x)
  }
  const cyc = p.cycle ? null : <CycleTag ctx={ctx} thing={`p:${p.id}`} />
  const part = (kind: LinkKind, label: string) => (
    <>
      <Bar section={KIND_SECTION[kind]} right={list(kind).length > 0 && <button class="bar-link" onClick={() => setPicking(kind)}>Change</button>}>{label}</Bar>
      <div class="plain">
        {list(kind).map((x) => (
          <div class="row" key={x.id}>
            <Hold text={x.name} onTap={() => openItem(ctx, x)} class="row-main">
              <span class="row-name">{x.name}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>
        ))}
        {seen(kind).map(({ x, n }) => (
          <button class="row seen" key={x.id} aria-label={`Keep ${x.name}: in ${n} of ${evs.length} events`} onClick={() => set(setLink(r, p.id, x, true))}>
            <span class="row-name">+ {x.name}</span><span class="row-small">{n} of {evs.length}</span>
          </button>
        ))}
        {!list(kind).length && <button class="plain-add" onClick={() => setPicking(kind)}>+ Add</button>}
      </div>
    </>
  )
  const panels = <>
    {merging && <MergePick thing={p} groups={[['PATTERNS', r.pats.filter((x) => x.id !== p.id)]]} onClose={() => setMerging(false)}
      onMerge={(other, name) => set(mergePats(r, p.id, other, name), `Merged into ${name}`)} />}
    {moving && <MoveIn ctx={ctx} p={p} evs={unsure} onClose={() => setMoving(false)} />}
    {feeling && <FeelPanel title={`${p.name} · feelings`} r={r} chosen={feels} onClose={() => setFeeling(false)}
      onToggle={(k, on) => setFeels(on ? [...feels, k] : feels.filter((x) => x !== k))} />}
    {picking && <PickItems ctx={ctx} kind={picking} title={`${p.name} · ${picking}s`}
      chosen={p[patField(picking)]}
      onToggle={(items, on, r2) => set(items.reduce((acc, it) => setLink(acc, p.id, it, on), r2 ?? r))} onClose={() => setPicking(null)} />}
  </>
  const end = <>
    <Bar section="events" right={(evs.length > 0 || (p.cycle && !!r.bleed?.length)) && <button class="bar-link" onClick={() => go({ name: 'record', id: p.id })}>Print or share ›</button>}>EVENTS</Bar>
    {evs.length ? <EventRows ctx={ctx} evs={evs.slice(0, 10)} dated /> : <div class="plain" />}
    {unsure.length > 0 && <button class="plain-add" onClick={() => setMoving(true)}>+ Move in from Not sure yet</button>}
    <JournalRows ctx={ctx} tag={{ kind: 'pat', id: p.id }} />
    <div class="item-end">
      {r.pats.length > 1 && <button class="plain-delete" onClick={() => setMerging(true)}>Merge with…</button>}
      <button class="plain-delete" onClick={() => { set(removePat(r, p.id), `${p.name} deleted`); back() }}>Delete</button>
    </div>
  </>
  // The cycle's own page (2026-12-25): what comes around bleeding first, then its symptoms and tools, and the bleeding days.
  if (p.cycle) return (
    <Page section="cycle" title={p.name} onBack={back} sub={<CycleSub ctx={ctx} />} footer={<CycleFoot ctx={ctx} />}>
      <AroundRows ctx={ctx} />
      {part('symptom', 'SYMPTOMS')}
      {part('tool', 'TOOLS')}
      <BleedRows ctx={ctx} />
      {end}
      {panels}
    </Page>
  )
  return (
    <Page section="patterns" title={p.name} onBack={back} sub={cyc}
      footer={<FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent({ pat: p.id }) })}>Log {p.name}</FootBtn>}>
      {part('trigger', 'TRIGGERS')}
      {part('symptom', 'SYMPTOMS')}
      <Bar section="feelings" right={feels.length > 0 && <button class="bar-link" onClick={() => setFeeling(true)}>Change</button>}>FEELINGS</Bar>
      <div class="plain">
        {feels.map((k) => <FeelRow key={k} ctx={ctx} k={k} />)}
        {!feels.length && <button class="plain-add" onClick={() => setFeeling(true)}>+ Add</button>}
      </div>
      {part('tool', 'TOOLS')}
      {nohelp.length > 0 && <>
        <Bar section="tools">DIDN'T HELP</Bar>
        <div class="plain">{nohelp.map((x) => (
          <div class="row" key={x.id}>
            <Hold text={x.name} onTap={() => go({ name: 'item', id: x.id })} class="row-main">
              <span class="row-name">{x.name}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>
        ))}</div>
      </>}
      {lifeForPat(r, p.id).length > 0 && <>
        <Bar section="life">DAILY LIFE</Bar>
        <div class="plain">{lifeForPat(r, p.id).map(({ a, days }) => (
          <div class="row" key={a.id}>
            <Hold text={a.name} onTap={() => go({ name: 'activity', id: a.id })} class="row-main">
              <span class="row-name">{a.name}</span><span class="row-small">harder {days} {days === 1 ? 'day' : 'days'}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>
        ))}</div>
      </>}
      {end}
      {panels}
    </Page>
  )
}

/** "Often 5-7 days before bleeding · 4 of 5 times" on a symptom's, feeling's or pattern's page, when it keeps coming around bleeding. Tap for Period. */
export function CycleTag({ ctx, thing }: { ctx: Ctx; thing: string }) {
  const p = cyclePat(ctx.r)
  const a = p && around(ctx.r).find((x) => x.often && x.key === thing)
  if (!p || !a) return null
  return <div class="cy-tag-wrap"><button class="cy-tag" onClick={() => ctx.go({ name: 'pat', id: p.id })}>{oftenLine(a)}</button></div>
}

/** Tick Not sure yet events to move them into a pattern. Each tick saves; untick puts it back. */
function MoveIn({ ctx, p, evs, onClose }: { ctx: Ctx; p: Pat; evs: Ev[]; onClose: () => void }) {
  const { r, set } = ctx
  const [list] = useState(evs.slice(0, 30))
  const on = (e: Ev) => r.events.find((x) => x.id === e.id)?.pat === p.id
  const flip = (e: Ev) => set({ ...r, events: r.events.map((x) => x.id !== e.id ? x : on(e) ? (({ pat: _, ...rest }) => rest)(x) as Ev : { ...x, pat: p.id }) })
  return (
    <Panel title={`Move into ${p.name}`} onClose={onClose}>
      <div class="panel-list">
        {list.map((e) => (
          <label class="row check move-ev" key={e.id}>
            <input type="checkbox" checked={on(e)} onChange={() => flip(e)} />
            <span class="row-stack"><span>{fmtDay(e.at)}, {fmtTime(e.at)}</span>
              <span class="row-small">{joinNames(r, [...e.symptoms.map((s) => s.id), ...e.triggers]) || e.note || ''}</span></span>
          </label>
        ))}
      </div>
    </Panel>
  )
}

/** A panel to tick items of one kind, grouped like their page, with a box to add a new one. */
export function PickItems({ ctx, kind, title, chosen, first, senses, only, onToggle, onClose }: {
  ctx: Ctx; kind: Kind; /** Also offer what Sensory avoids and seeks. */ senses?: boolean; /** Only this group, if there is one. */ only?: string; title: string; chosen: string[]; first?: { label: string; ids: string[] }
  /** Gets several items at once when several names are typed ("Cats; Dust"). */
  onToggle: (items: Item[], on: boolean, r?: Redesign) => void; onClose: () => void
}) {
  const { r } = ctx
  const [name, setName] = useState('')
  const all = groupsOf(r, kind)
  const groups = only && all.includes(only) ? [only] : all
  const color = SECTIONS[KIND_SECTION[kind]].color
  // Tools from elsewhere in the app are listed under where they live, not in the tool groups.
  const fromApp = (x: Item) => kind === 'tool' && (!!x.link || x.sub === 'sensory')
  const things = kind === 'tool' ? appThings(ctx) : []
  const item = (x: Item, shade: number): Circle => {
    const on = chosen.includes(x.id)
    return { text: x.name, bg: tint(color, shade), on, tap: () => onToggle([x], !on) }
  }
  const sensed = (x: SenseEntry): Circle => {
    const id = x.side === 'avoid' ? x.trigger : x.tool
    const on = !!id && chosen.includes(id)
    return { text: x.name, bg: tint(SECTIONS.sensory.color, 40), on, tap: () => {
      const [r2, it] = senseItem(r, ctx.app.sensory, x)
      if (on) onToggle([it], false); else onToggle([it], true, r2)
    } }
  }
  const thing = (t: AppThing, sec: SectionId): Circle => {
    const have = toolFor(ctx, t)
    const on = !!have && chosen.includes(have.id)
    return { text: t.name, bg: tint(SECTIONS[sec].color, 40), on, tap: () => {
      if (on) { onToggle([have!], false); return }
      const [r2, it] = makeTool(ctx, t)
      onToggle([it], true, r2)
    } }
  }
  // Every group is a tab, the same as Word Help (Stellyn picked circles for the log, 2026-12-23).
  // The pattern's own things come first, then the groups, then Sensory and the rest of the app.
  const firstItems = (first?.ids ?? []).map((i) => r.items.find((x) => x.id === i)).filter((x): x is Item => !!x)
  const tabs: { id: string; name: string; color: string; circles: () => Circle[] }[] = []
  if (firstItems.length) tabs.push({ id: 'first', name: sentence(first!.label), color: SECTIONS.patterns.color, circles: () => firstItems.map((x) => item(x, 40)) })
  for (const g of groups) {
    const xs = r.items.filter((x) => x.kind === kind && x.group === g && !fromApp(x))
    if (xs.length) tabs.push({ id: `g:${g}`, name: sentence(g), color, circles: () => itemBlocks(xs).flatMap((b, i) => b.items.map((x) => item(x, STRIPE_SHADES[i % 3] + 10))) })
  }
  if (senses) for (const side of ['avoid', 'seek'] as const) {
    // Avoided things that are triggers already are in the groups.
    const xs = ctx.app.sensory.items.filter((x) => x.side === side && !(side === 'avoid' && r.items.some((i) => i.id === x.trigger)))
    if (xs.length) tabs.push({ id: `s:${side}`, name: side === 'avoid' ? 'Sensory avoid' : 'Sensory seek', color: SECTIONS.sensory.color, circles: () => xs.map(sensed) })
  }
  // "FAVORITES · Comfort shows" keeps the list's own name as the person wrote it.
  const tabName = (label: string) => {
    const [head, rest] = label.split(' · ')
    const fav = rest && head === 'FAVORITES' ? ctx.app.favs.find((l) => l.name.toUpperCase() === rest) : undefined
    return rest ? `${sentence(head)}: ${fav?.name ?? sentence(rest)}` : sentence(head)
  }
  for (const [sec, label, ts] of things) tabs.push({ id: `a:${label}`, name: tabName(label), color: SECTIONS[sec].color, circles: () => ts.map((t) => thing(t, sec)) })
  const [open, setOpen] = useState(tabs[0]?.id ?? '')
  const tab = tabs.find((t) => t.id === open) ?? tabs[0]
  // A new one goes in the group whose tab was opened, or the one picked under the box. With neither, it asks: a new
  // medicine put in the wrong group would have no dose and be missing from the print page.
  const [group, setGroup] = useState(groups.length > 1 ? '' : groups[0] ?? 'OTHER')
  return (
    <Panel title={title} onClose={onClose}>
      {tabs.length > 1 && <Tabs label={title} open={tab.id} onOpen={(id) => { setOpen(id); if (id.startsWith('g:')) setGroup(id.slice(2)) }} tabs={tabs} />}
      {tab && <div class="circles-page" style={`--c:${tab.color}`}><Honey label={tab.name} circles={tab.circles()} /></div>}
      <form class="inline-add" onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim() || !group) return
        let r2 = r
        const its: Item[] = []
        for (const n of splitList(name)) { const [next, it] = addItem(r2, kind, n, group); r2 = next; its.push(it) }
        onToggle(its, true, r2)
        setName('')
      }}>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder={`New ${KIND_WORD[kind]}; another`} aria-label={`New ${KIND_WORD[kind]}`} />
        <button class="btn-solid" disabled={!name.trim() || !group}>Add</button>
      </form>
      {name.trim() && groups.length > 1 && <>
        <div class="panel-label">Which group?</div>
        <div class="pick-groups">
          {groups.map((g) => <button type="button" key={g} class={`pick-group${group === g ? ' on' : ''}`} aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}
        </div>
      </>}
    </Panel>
  )
}

// ---------- Tools ----------

export function Tools({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const [adding, setAdding] = useState(false)
  const names = (ids: string[]) => ids.map((i) => r.items.find((x) => x.id === i)?.name).filter(Boolean).join(', ')
  const rows = r.pats.map((p) => (
    <div class="row" key={p.id}>
      <Hold text={`For ${p.name}`} onTap={() => go({ name: 'toolsFor', pat: p.id })} class="row-main tall">
        <span class="row-stack"><span class="row-name">For {p.name}</span><span class="row-small">{names(p.tools)}</span></span>
        <span class="row-go" aria-hidden="true">›</span>
      </Hold>
    </div>
  ))
  for (const [k, n] of Object.entries(r.feelingNotes ?? {})) if (n.tools?.length) rows.push(
    <div class="row" key={k}>
      <Hold text={`For ${feelWord(k)}`} onTap={() => go({ name: 'toolsFor', feel: k })} class="row-main tall">
        <span class="row-stack"><span class="row-name for-feel"><FeelDot k={k} />For {feelWord(k)}</span><span class="row-small">{names(n.tools)}</span></span>
        <span class="row-go" aria-hidden="true">›</span>
      </Hold>
    </div>,
  )
  rows.push(
    <div class="row" key="all">
      <Hold text="All tools" onTap={() => go({ name: 'toolsFor' })} class="row-main">
        <span class="row-name">All tools</span><span class="row-go" aria-hidden="true">›</span>
      </Hold>
    </div>,
  )
  return (
    <Page section="tools" onBack={back}
      footer={<><FootBtn onClick={() => go({ name: 'toolsFor', edit: true })}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn><FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>Log</FootBtn></>}>
      <Stripes cols={1} blocks={rows.map((x) => [x])} />
      {adding && <AddPanel placeholder={MANY} title="Add a tool" groups={groupsOf(r, 'tool')} subsOf={(g) => subgroupsOf(r, 'tool', g)} onClose={() => setAdding(false)}
        onAdd={(name, group, sub) => { set(splitList(name).reduce((acc, n) => addItem(acc, 'tool', n, group, sub)[0], r)); setAdding(false) }} />}
    </Page>
  )
}

/** Two to a stripe, so the stripes alternate row by row. */

/** Tools in two striped columns, grouped under bars by what they do. With a pattern: only its tools. */
export function ToolsFor({ ctx, pat, feel, edit }: { ctx: Ctx; pat?: string; feel?: string; edit?: boolean }) {
  const { r, set, go, back } = ctx
  const p = pat ? r.pats.find((x) => x.id === pat) : undefined
  const [mode, setMode] = useState<'view' | 'edit'>(edit && !pat && !feel ? 'edit' : 'view')
  const [fresh, setFresh] = useState<Fresh>({})
  const [adding, setAdding] = useState(false)
  const [picking, setPicking] = useState(false)
  // What the page is for: a pattern, a feeling, or (all tools) nothing in particular.
  const name = p?.name ?? (feel ? feelWord(feel) : undefined)
  const ids = p?.tools ?? (feel ? r.feelingNotes?.[feel]?.tools ?? [] : undefined)
  const tools = ids ? ids.map((i) => r.items.find((x) => x.id === i)).filter((x): x is Item => !!x) : r.items.filter((x) => x.kind === 'tool' && !didntHelp(r, x.id))
  // On All tools, the ones that never helped stay findable, at the end.
  const didnt = ids ? [] : r.items.filter((x) => x.kind === 'tool' && didntHelp(r, x.id))
  const order = groupsOf(r, 'tool')
  const grouped = byGroup(tools).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
  const footer = name
    ? <><FootBtn onClick={() => setPicking(true)}>Change</FootBtn><FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent(p ? { pat: p.id } : { felt: [feel!] }) })}>Log {name}</FootBtn></>
    : mode === 'edit' ? <FootBtn onClick={() => setMode('view')}>Done</FootBtn>
      : <><FootBtn onClick={() => setMode('edit')}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn>
        <FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>Log</FootBtn></>
  return (
    <Page section="tools" title={name ? `For ${name}` : 'All tools'} onBack={back} footer={footer}>
      {name && tools.length > 0 && <ToolCircles name={name} color={p ? SECTIONS.patterns.color : SECTIONS.feelings.color} grouped={grouped} onTool={(x) => openItem(ctx, x)} />}
      {!name && grouped.map(([g, xs]) => (
        <Fragment key={g}>
          <Bar>{g}</Bar>
          {mode === 'edit'
            ? <EditGroup ctx={ctx} kind="tool" group={g} items={xs} groups={order} fresh={fresh} setFresh={setFresh} />
            // One column like Triggers; on All tools, the patterns each tool is for sit small on the right.
            : <Stripes cols={1} blocks={itemBlocks(xs).map((b) => b.items.map((x) => (
                <div class="row" key={x.id}>
                  <Hold text={x.name} onTap={() => openItem(ctx, x)} class="row-main"><span class="row-name">{x.name}</span>
                    {!name && <span class="row-small">{linkNames(r, x)}</span>}</Hold>
                </div>
              )))} labels={itemBlocks(xs).map((b) => b.subgroup && <SubLabel name={b.subgroup} />)} />}
        </Fragment>
      ))}
      {name && !tools.length && <button class="plain-add" onClick={() => setPicking(true)}>+ Tools</button>}
      {didnt.length > 0 && <>
        <Bar>DIDN'T HELP</Bar>
        {mode === 'edit'
          ? <div class="plain">{didnt.map((x) => <EditRow key={x.id} item={x} groups={order} subs={subgroupsOf(r, 'tool', x.group)} inside={false} first last ctx={ctx} />)}</div>
          : <Stripes cols={1} blocks={[didnt.map((x) => (
            <div class="row" key={x.id}><Hold text={x.name} onTap={() => openItem(ctx, x)} class="row-main"><span class="row-name">{x.name}</span><span class="row-small">{sentence(x.group)}</span></Hold></div>))]} />}
      </>}
      {adding && <AddPanel placeholder={MANY} title="Add a tool" groups={order} subsOf={(g) => subgroupsOf(r, 'tool', g)} onClose={() => setAdding(false)}
        onAdd={(name, group, sub) => { set(splitList(name).reduce((acc, n) => addItem(acc, 'tool', n, group, sub)[0], r)); setAdding(false) }} />}
      {picking && ids && <PickItems ctx={ctx} kind="tool" title={`For ${name}`} chosen={ids}
        onToggle={(items, on, r2) => set(items.reduce((acc, it) => p ? setLink(acc, p.id, it, on) : setFeel(acc, feel!, it, on, 'tools'), r2 ?? r))} onClose={() => setPicking(false)} />}
    </Page>
  )
}

// ---------- Event Log ----------

const nameOf = (r: Redesign, id: string) => r.items.find((x) => x.id === id)?.name ?? r.gone?.[id]
const joinNames = (r: Redesign, ids: string[]) => ids.map((i) => nameOf(r, i)).filter(Boolean).join(', ')

/** "Overwhelmed, then Relaxed" */
const feltLine = (e: Ev) => [feelNames(e.felt), e.then?.length ? `then ${feelNames(e.then)}` : ''].filter(Boolean).join(', ')

export function EventRows({ ctx, evs, editing, dated, draft }: { ctx: Ctx; evs: Ev[]; editing?: boolean; /** Shows the day too, where the rows aren't under a day bar. */ dated?: boolean; /** Logs not saved yet. */ draft?: boolean }) {
  const { r, set, go } = ctx
  const cycle = cycleInfo(r)
  return (
    <Stripes cols={1} blocks={evs.map((e) => {
      const pat = e.pat ? r.pats.find((p) => p.id === e.pat)?.name : undefined
      const after = joinNames(r, e.triggers)
      const tools = (ok: (f?: Effect) => boolean) => e.tools.filter((t) => ok(t.eff) && nameOf(r, t.id)).map((t) => `${nameOf(r, t.id)}${t.dose ? ` ${t.dose}` : ''}`).join(', ')
      const help = tools((f) => helped(f)), nothing = tools((f) => f === 'none'), worse = tools((f) => f === 'worse'), tried = tools((f) => !f)
      const scanned = scanOf(e).filter((m) => nameOf(r, m.id)).map((m) => scanName(nameOf(r, m.id)!, m)).join(', ')
      const symptoms = e.symptoms.map((s) => ({ n: nameOf(r, s.id), sev: s.sev })).filter((s) => s.n).map((s) => (s.sev ? `${s.n} (${s.sev})` : s.n)).join(', ')
      const title = `${pat ?? 'Not sure yet'}`
      return [
        <div class="row ev" key={e.id}>
          <Hold text={title} class="ev-main" onTap={() => go({ name: 'log', isNew: !r.events.some((x) => x.id === e.id), ev: structuredClone(e) })}>
            <span class="ev-top"><span class="row-name">{title}</span><span class="row-small">{dated ? `${fmtShort(e.at)}, ` : ''}{fmtTime(e.at)}</span>{!editing && <span class="row-go" aria-hidden="true">›</span>}</span>
            {e.long && <span class="ev-line">Lasted: {e.long.charAt(0).toLowerCase() + e.long.slice(1)}</span>}
            {feltLine(e) && <span class="ev-line">Felt: {feltLine(e)}</span>}
            {symptoms && <span class="ev-line">Symptoms: {symptoms}</span>}
            {scanned && <span class="ev-line">Scan: {scanned}</span>}
            {after && <span class="ev-line">After: {after}</span>}
            {help && <span class="ev-line">Helped: {help}</span>}
            {nothing && <span class="ev-line">No effect: {nothing}</span>}
            {worse && <span class="ev-line">Made it worse: {worse}</span>}
            {tried && <span class="ev-line">Tried: {tried}</span>}
            {lifeLine(r, e) && <span class="ev-line">Daily life: {lifeLine(r, e)}</span>}
            {eventWhen(cycle, e) && <span class="ev-line cy-line">{eventWhen(cycle, e)}</span>}
          </Hold>
          {editing && <button class="x" aria-label="Delete event" onClick={() => set(draft ? dropDraft(r, e.id) : removeEvent(r, e.id), draft ? 'Not saved' : 'Event deleted')}>✕</button>}
        </div>,
      ]
    })} />
  )
}

export function EventLog({ ctx }: { ctx: Ctx }) {
  const { r, go, back } = ctx
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState(false)
  const evs = r.events.filter((e) => !filter || (filter === '-' ? !e.pat : e.pat === filter))
  const days: [string, Ev[]][] = []
  for (const e of evs) {
    const d = fmtDay(e.at)
    const last = days[days.length - 1]
    if (last && last[0] === d) last[1].push(e)
    else days.push([d, [e]])
  }
  return (
    <Page section="events" onBack={back}
      sub={r.pats.length >= 2 && <select class="quiet-select" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} aria-label="Show">
        <option value="">All patterns</option>
        {r.pats.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        <option value="-">Not sure yet</option>
      </select>}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent(filter && filter !== '-' ? { pat: filter } : {}) })}>Log</FootBtn></>}>
      {!!r.drafts?.length && <><Bar>TO FINISH</Bar><EventRows ctx={ctx} evs={r.drafts} editing={editing} dated draft /></>}
      {days.map(([d, es]) => <Fragment key={d}><Bar>{d}</Bar><EventRows ctx={ctx} evs={es} editing={editing} /></Fragment>)}
    </Page>
  )
}

// ---------- Log ----------

const localInput = (iso: string) => {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** Nothing on it yet but the time. */
const isBlank = (e: Ev) => !e.pat && !e.note && !e.scan.length && !e.triggers.length && !e.symptoms.length && !e.tools.length && !e.felt?.length && !e.life?.length

/** One event: which pattern, when, then Scan, Triggers, Symptoms (with severity) and Tools (with how much they helped). */
export function LogScreen({ ctx, start, isNew, onSave, onDelete }: {
  ctx: Ctx; start: Ev; isNew: boolean; onSave: (e: Ev) => void; onDelete: (e: Ev) => void
}) {
  const { r, set, back } = ctx
  // Opening an unfinished log goes on with it; anything changed here is kept as unfinished until Save or Cancel.
  const [base] = useState(() => { const kept = r.drafts?.find((x) => x.id === start.id); return kept ? { ev: kept, json: '' }
    // A new log that opens with something in it (Log Migraines, picks from Scan) is kept from the start, so putting the phone down keeps the time.
    : { ev: start, json: isNew && !isBlank(start) ? '' : JSON.stringify(start) } })
  const [e, setE] = useState(base.ev)
  const changed = JSON.stringify(e) !== base.json
  useEffect(() => {
    const kept = r.drafts?.find((x) => x.id === e.id)
    if (changed ? JSON.stringify(kept) !== JSON.stringify(e) : kept) set(changed ? keepDraft(r, e) : dropDraft(r, e.id))
  }, [e])
  const cancel = () => { if (changed) set(dropDraft(r, e.id), 'Not saved'); back() }
  const [picking, setPicking] = useState<Kind | null>(null)
  const [saving, setSaving] = useState(false)
  const [feeling, setFeeling] = useState<'felt' | 'then' | null>(null)
  const [body, setBody] = useState(false)
  const toggleFeel = (f: 'felt' | 'then', k: string, on: boolean) => setE((cur) => ({ ...cur, [f]: on ? [...(cur[f] ?? []), k] : (cur[f] ?? []).filter((x) => x !== k) }))
  const felt = (f: 'felt' | 'then', label: string) => (
    <FeltBar label={label} keys={e[f] ?? []} onRemove={(k) => toggleFeel(f, k, false)} right={<button class="bar-link" aria-label={`Add: ${label.toLowerCase()}`} onClick={() => setFeeling(f)}>+ Add</button>} />
  )
  const pat = e.pat ? r.pats.find((p) => p.id === e.pat) : undefined
  const name = (id: string) => nameOf(r, id) ?? 'Deleted'
  // After a poor night, Slept poorly is offered, never ticked: it only counts when the person taps it.
  const offer = isNew ? poorSleepOffer(r, e) : undefined
  const ids = (k: Kind) => k === 'scan' ? e.scan : k === 'trigger' ? e.triggers : k === 'symptom' ? e.symptoms.map((s) => s.id) : e.tools.map((t) => t.id)
  const toggle = (k: Kind, id: string, on: boolean) => setE((cur) => {
    if (k === 'scan') return withScan(cur, on ? [...scanOf(cur), { id }] : scanOf(cur).filter((m) => m.id !== id))
    if (k === 'trigger') return { ...cur, triggers: on ? [...cur.triggers, id] : cur.triggers.filter((x) => x !== id) }
    if (k === 'symptom') return { ...cur, symptoms: on ? [...cur.symptoms, { id }] : cur.symptoms.filter((x) => x.id !== id) }
    return { ...cur, tools: on ? [...cur.tools, { id, ...(isMedicine(r.items.find((x) => x.id === id)) && lastDose(r, id) ? { dose: lastDose(r, id) } : {}) }] : cur.tools.filter((x) => x.id !== id) }
  })
  const setSev = (id: string, sev?: Severity) => setE((cur) => ({ ...cur, symptoms: cur.symptoms.map((s) => s.id !== id ? s : sev ? { id, sev } : { id }) }))
  const setEff = (id: string, eff?: Effect) => setE((cur) => ({ ...cur, tools: cur.tools.map((t) => { if (t.id !== id) return t; const { eff: _, ...rest } = t; return eff ? { ...rest, eff } : rest }) }))
  const setDose = (id: string, dose: string) => setE((cur) => ({ ...cur, tools: cur.tools.map((t) => { if (t.id !== id) return t; const { dose: _, ...rest } = t; return dose.trim() ? { ...rest, dose } : rest }) }))
  const add = (k: Kind) => <button class="bar-link" aria-label={`Add: ${SECTIONS[KIND_SECTION[k]].name.toLowerCase()}`} onClick={() => setPicking(k)}>+ Add</button>
  const x = (k: Kind, id: string) => <button class="x" aria-label={`Remove ${name(id)}`} onClick={() => toggle(k, id, false)}>✕</button>

  return (
    <Page section="events" title={pat ? `Log ${pat.name}` : 'Log'} onBack={back}
      footer={<><FootBtn quiet onClick={cancel}>Cancel</FootBtn><FootBtn log onClick={() => onSave({ ...e, ...(e.note?.trim() ? { note: e.note.trim() } : { note: undefined }) })}>Save</FootBtn></>}>
      <div class="log-top">
        <span class="log-pat"><select class="quiet-select" value={e.pat ?? ''} aria-label="Which pattern?" onChange={(ev) => {
          const v = ev.currentTarget.value
          setE(({ pat: _, ...rest }) => (v ? { ...rest, pat: v } : rest) as Ev)
        }}>
          <option value="">Not sure yet</option>
          {r.pats.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></span>
        <input class="quiet-select" type="datetime-local" value={localInput(e.at)} aria-label="When"
          onChange={(ev) => { const v = ev.currentTarget.value; if (v) setE({ ...e, at: new Date(v).toISOString() }) }} />
        <span class="log-pat"><select class={`quiet-select${e.long ? '' : ' unset'}`} value={e.long ?? ''} aria-label="How long it lasted" onChange={(ev) => {
          const v = ev.currentTarget.value
          setE(({ long: _, ...rest }) => (v ? { ...rest, long: v } : rest) as Ev)
        }}>
          <option value="">How long?</option>
          {LONGS.map((v) => <option key={v} value={v}>{v}</option>)}
        </select></span>
      </div>

      {(e.scan.length > 0) && <>
        <Bar section="scan" right={add('scan')}>SCAN</Bar>
        <div class="plain">{scanOf(e).map((m, i, all) => {
          const it = r.items.find((y) => y.id === m.id)
          const where = !!m.at || (!!it && isBodyGroup(it.group) && canAskWhere(it.name))
          const put = (change: Partial<ScanMark>) => setE((cur) => withScan(cur, scanOf(cur).map((y, j) => (j === i ? { ...y, ...change } : y))))
          return (
            <div class="row log-row scan-row" key={`${m.id}:${m.at ?? ''}`}>
              <Hold text={name(m.id)} class="row-main"><span class="row-name">{name(m.id)}</span></Hold>
              {where && <span class="row-pick">
                <select class={`quiet-select${m.at ? '' : ' unset'}`} value={m.at ?? ''} aria-label={`Where: ${name(m.id)}`} onChange={(ev) => {
                  const v = ev.currentTarget.value
                  if (v === '+') { ev.currentTarget.value = m.at ?? ''; setE((cur) => { const ms = scanOf(cur); return withScan(cur, [...ms.slice(0, i + 1), { id: m.id }, ...ms.slice(i + 1)]) }) } else put({ at: (v || undefined) as ScanPlace | undefined })
                }}>
                  <option value="">Where?</option>
                  {EVERY.map((p) => <option key={p} value={p} disabled={all.some((y, j) => j !== i && y.id === m.id && y.at === p)}>{PLACE_NAMES[p]}</option>)}
                  {m.at && !all.some((y) => y.id === m.id && !y.at) && <option value="+">+ Another place</option>}
                </select>
              </span>}
              <span class="row-pick">
                <select class={`quiet-select${m.sev ? '' : ' unset'}`} value={m.sev ?? ''} aria-label={`How bad: ${name(m.id)}${m.at ? `, ${PLACE_NAMES[m.at]}` : ''}`} onChange={(ev) => put({ sev: (ev.currentTarget.value || undefined) as Severity | undefined })}>
                  <option value="">How bad?</option>
                  {SEVERITIES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </span>
              <button class="x" aria-label={`Remove ${scanName(name(m.id), { ...m, sev: undefined })}`} onClick={() => setE((cur) => withScan(cur, scanOf(cur).filter((_, j) => j !== i)))}>✕</button>
            </div>
          )
        })}</div>
      </>}

      {felt('felt', 'I FELT')}

      <Bar section="symptoms" right={<span><button class="bar-link" onClick={() => setBody(true)}>Body</button>{add('symptom')}</span>}>SYMPTOMS</Bar>
      <div class="plain">
        {e.symptoms.map((s) => (
          <div class="row log-row" key={s.id}>
            <Hold text={name(s.id)} class="row-main"><span class="row-name">{name(s.id)}</span></Hold>
            <span class="row-pick">
              <select class={`quiet-select${s.sev ? '' : ' unset'}`} value={s.sev ?? ''} aria-label={`How bad: ${name(s.id)}`} onChange={(ev) => setSev(s.id, (ev.currentTarget.value || undefined) as Severity | undefined)}>
                <option value="">How bad?</option>
                {SEVERITIES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </span>
            {x('symptom', s.id)}
          </div>
        ))}
      </div>

      <Bar section="triggers" right={add('trigger')}>TRIGGERS</Bar>
      <div class="plain">{e.triggers.map((id) => <div class="row log-row" key={id}><Hold text={name(id)} class="row-main"><span class="row-name">{name(id)}</span></Hold>{x('trigger', id)}</div>)}
        {offer && <button class="row seen" aria-label={`Add ${offer.name}`} onClick={() => toggle('trigger', offer.id, true)}><span class="row-name">+ {offer.name}</span><span class="row-small">last night</span></button>}
      </div>

      <Bar section="tools" right={add('tool')}>TOOLS</Bar>
      <div class="plain">
        {e.tools.map((t) => (
          <div class="row log-row" key={t.id}>
            <Hold text={name(t.id)} class="row-main"><span class="row-name">{name(t.id)}</span></Hold>
            {isMedicine(r.items.find((y) => y.id === t.id)) && <input class="dose" value={t.dose ?? ''} placeholder="Dose" aria-label={`Dose of ${name(t.id)}`} onInput={(ev) => setDose(t.id, ev.currentTarget.value)} />}
            <span class="row-pick">
              <select class={`quiet-select${t.eff ? '' : ' unset'}`} value={t.eff ?? ''} aria-label={`How much did ${name(t.id)} help?`} onChange={(ev) => setEff(t.id, (ev.currentTarget.value || undefined) as Effect | undefined)}>
                <option value="">Did it help?</option>
                {EFFECTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </span>
            {x('tool', t.id)}
          </div>
        ))}
      </div>

      {(e.tools.length > 0 || (e.felt?.length ?? 0) > 0 || (e.then?.length ?? 0) > 0) && felt('then', 'THEN I FELT')}

      <LifePart ctx={ctx} e={e} setE={setE} />

      <Bar section="events">NOTE</Bar>
      <textarea class="field note" rows={3} value={e.note ?? ''} aria-label="Note" onInput={(ev) => setE({ ...e, note: ev.currentTarget.value })} />

      {(e.symptoms.length + e.triggers.length + e.tools.length + (e.felt?.length ?? 0) > 0) && <button class="plain-add save-pat" onClick={() => setSaving(true)}>Save as a pattern</button>}
      {!isNew && <button class="plain-delete" onClick={() => onDelete(e)}>Delete</button>}

      {saving && <AddPanel title="Save as a pattern" onClose={() => setSaving(false)} onAdd={(nm) => {
        // A pattern keeps what happened (symptoms, triggers, tools) without the date; one with the same name gets them added.
        const have = r.pats.find((p) => p.name.trim().toLowerCase() === nm.trim().toLowerCase())
        const [r2, p0] = have ? [r, have] : addPat(r, nm)
        const join = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))]
        const bad = e.tools.filter((t) => t.eff && !helped(t.eff)).map((t) => t.id)
        const p1 = {
          ...p0, triggers: join(p0.triggers, e.triggers), symptoms: join(p0.symptoms, e.symptoms.map((s) => s.id)),
          ...(e.felt?.length ? { feelings: join(p0.feelings ?? [], e.felt) } : {}),
          tools: join(p0.tools, e.tools.map((t) => t.id).filter((id) => !bad.includes(id))),
          ...(bad.length ? { nohelp: join(p0.nohelp ?? [], bad.filter((id) => !p0.tools.includes(id))) } : {}),
        }
        set({ ...r2, pats: r2.pats.map((p) => p.id === p1.id ? p1 : p) }, `Saved as ${p1.name}`)
        setE({ ...e, pat: p1.id })
        setSaving(false)
      }} />}

      {feeling && <FeelPanel unsure title={feeling === 'felt' ? 'I felt' : 'Then I felt'} r={r} chosen={e[feeling] ?? []} onClose={() => setFeeling(null)}
        first={feeling === 'felt' ? [...(pat ? [{ label: `FOR ${pat.name.toUpperCase()}`, keys: pat.feelings ?? [] }] : []), { label: 'I MIGHT FEEL', keys: likelyFeelings(r, e) }] : []}
        onToggle={(k, on) => toggleFeel(feeling, k, on)} />}

      {body && <BodyPanel ctx={ctx} e={e} onChange={setE} onClose={() => setBody(false)} />}

      {picking && <PickItems ctx={{ ...ctx, set }} kind={picking} title={SECTIONS[KIND_SECTION[picking]].name} chosen={ids(picking)}
        first={pat && picking !== 'scan' ? { label: `FOR ${pat.name.toUpperCase()}`, ids: pat[patField(picking as LinkKind)] } : undefined}
        onToggle={(items, on, r2) => { if (r2) set(r2); for (const it of items) toggle(picking, it.id, on) }} onClose={() => setPicking(null)} />}
    </Page>
  )
}

export function Soon({ section, back }: { section: SectionId; back: () => void }) {
  return <Page section={section} onBack={back}><div class="soon">Coming in the next batch.</div></Page>
}
