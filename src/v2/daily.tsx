import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import { addItem, addPat, patsOf, norm, setLink, splitList, type AppLink, type Redesign } from './data'
import {
  MEAL_GROUPS, NEED_GROUPS, QUALITY, defaultMeals, defaultRoutines, defaultSleep, defaultTimer, today,
  type Meal, type Night, type Quality, type Routine, type RoutineStep, type SenseEntry, senseLabel, type SleepLists,
} from './extras'
import { playSong, shelf, songsOf } from './melodies'
import { PackingRows } from './packingPage'
import { ForPats, appThings, type Ctx, type Screen } from './pages'
import { isPlaying, play, playDeepBrown, stop, type SoundId } from './sound'
import { SECTIONS } from './theme'
import { begin, fmt, leftNow, prepare, reset, skip, startPause, started, useTimer } from './timer'
import { RunNote } from './timerPage'
import { AddPanel, MANY, Bar, FootBtn, Hold, Page, Panel, Stripes } from './ui'

const sentence = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bi\b/g, 'I')

// ---------- Routines ----------

/** One set of starter routines, so their ids stay the same between pages until they're saved. */
const STARTER_ROUTINES = defaultRoutines()
export const routinesOf = (r: Redesign) => r.routines ?? STARTER_ROUTINES
const doneToday = (r: Redesign) => (r.routineDone?.day === today() ? r.routineDone.ids : [])

/** Saves a routine's steps (by place) as done today, when their time ends in a timed run. */
export function stepsDone(r: Redesign, routine: string, places: number[]): Redesign {
  const rs = routinesOf(r)
  const ids = rs.find((x) => x.id === routine)?.steps.filter((_, i) => places.includes(i)).map((s) => s.id) ?? []
  const done = doneToday(r)
  const more = ids.filter((id) => !done.includes(id))
  return more.length ? { ...r, routines: rs, routineDone: { day: today(), ids: [...done, ...more] } } : r
}

const linkKey = (l?: AppLink) => (l ? `${l.name}|${l.id ?? ''}` : '')
/** What a step can open: anything a tool can be, except Sensory entries and other routines. */
const stepThings = (ctx: Ctx) => appThings(ctx).filter(([sec]) => sec !== 'sensory' && sec !== 'routines')

/** The name of what a step opens ("Breathe", "Birdsong · Calm"), or '' if it's gone. */
const linkName = (ctx: Ctx, l?: AppLink) => (l ? stepThings(ctx).flatMap(([, , ts]) => ts).find((t) => linkKey(t.link) === linkKey(l))?.name ?? '' : '')

/**
 * A step that is a sound or a saved Birdsong melody plays by itself while the step runs, and stops when it ends
 * (unless it was already playing before the step started).
 */
export function playsFor(link?: AppLink): { start: () => void; end: () => void } | null {
  if (!link) return null
  let mine = false
  if (link.name === 'sound' && link.id) {
    const id = link.id as SoundId
    return { start: () => { if (!isPlaying(id)) { play(id); mine = true } }, end: () => { if (mine) stop(id); mine = false } }
  }
  const [base, variant, songId] = (link.id ?? '').split(':')
  if (link.name === 'stimFull' && base === 'drops' && variant === 'song') {
    return {
      start: () => {
        const o = shelf.opts ?? {}, song = songsOf(o).find((x) => x.id === songId)
        if (song) { playSong(song, o, shelf.save); mine = true }
      },
      end: () => { if (mine) stop('birdsong'); mine = false },
    }
  }
  return null
}

/** The small dropdown on a step's edit row: what the step opens, if anything. */
function StepLink({ ctx, link, onPick }: { ctx: Ctx; link?: AppLink; onPick: (l?: AppLink, name?: string) => void }) {
  const groups = stepThings(ctx)
  const all = groups.flatMap(([, , ts]) => ts)
  const key = linkKey(link)
  return (
    <select class="edit-group step-link" value={key} aria-label="Opens" onChange={(e) => {
      const t = all.find((x) => linkKey(x.link) === e.currentTarget.value)
      onPick(t?.link, t?.name)
    }}>
      <option value="">Opens…</option>
      {link && !all.some((x) => linkKey(x.link) === key) && <option value={key}>Gone</option>}
      {groups.map(([sec, label, ts]) => (
        <optgroup key={sec} label={sentence(label)}>
          {ts.map((t) => <option key={linkKey(t.link)} value={linkKey(t.link)}>{t.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

/**
 * A routine's steps, ready to change: drag a row by its grip to move it, rename it, pick what it opens, set its minutes,
 * ✕ to take it out, and "+ Step" to add one at the end. Used by the Routines page's Edit and a routine's own Edit.
 */
function StepsEditor({ ctx, rt, onChange }: { ctx: Ctx; rt: Routine; onChange: (steps: RoutineStep[], undo?: string) => void }) {
  const list = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [name, setName] = useState('')
  const edit = (id: string, change: Partial<RoutineStep>) => onChange(rt.steps.map((y) => (y.id === id ? { ...y, ...change } : y)))
  const move = (e: PointerEvent) => {
    if (!dragging || !list.current) return
    const rows = [...list.current.children] as HTMLElement[]
    const to = rows.findIndex((el) => { const b = el.getBoundingClientRect(); return e.clientY < b.top + b.height / 2 })
    const from = rt.steps.findIndex((x) => x.id === dragging)
    const target = to === -1 ? rt.steps.length - 1 : to > from ? to - 1 : to
    if (target === from) return
    const next = rt.steps.filter((x) => x.id !== dragging)
    next.splice(target, 0, rt.steps[from])
    onChange(next)
  }
  const add = (e: Event) => {
    e.preventDefault()
    if (!name.trim()) return
    onChange([...rt.steps, ...splitList(name).map((n) => ({ id: newId(), name: n, min: 2 }))])
    setName('')
  }
  return (
    <div class="steps-edit">
      <div class="plain" ref={list}>
        {rt.steps.map((s) => (
          <div class={`row edit step-edit${dragging === s.id ? ' dragging' : ''}`} key={s.id}>
            <span class="rank-grip" aria-label={`Drag ${s.name}`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(s.id) }}
              onPointerMove={move} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}>⋮⋮</span>
            <input class="edit-name" value={s.name} aria-label="Step" onChange={(e) => edit(s.id, { name: e.currentTarget.value.trim() || s.name })} />
            <StepLink ctx={ctx} link={s.link} onPick={(link) => edit(s.id, { link })} />
            <label class="step-min"><input class="num-in tiny" type="number" inputMode="numeric" min={0} value={s.min} aria-label="Minutes"
              onChange={(e) => edit(s.id, { min: Math.max(0, Number(e.currentTarget.value) || 0) })} /> min</label>
            <button class="x" aria-label={`Delete ${s.name}`} onClick={() => onChange(rt.steps.filter((y) => y.id !== s.id), `${s.name} deleted`)}>✕</button>
          </div>
        ))}
      </div>
      <form class="step-add" onSubmit={add}>
        <input class="edit-name" value={name} placeholder="+ Step; another" aria-label={`New step in ${rt.name}`} onInput={(e) => setName(e.currentTarget.value)} />
        {name.trim() && <button class="btn-solid small">Add</button>}
      </form>
    </div>
  )
}

/**
 * Just the routines' names, so a long routine doesn't fill the page (Stellyn, 2026-12-25). Tap one to see its steps,
 * tick them off, edit them or start it timed. Edit here renames or deletes whole routines; Add starts a new one.
 */
export function Routines({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const rs = routinesOf(r)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const save = (next: Routine[], undo?: string) => set({ ...r, routines: next }, undo)
  const footer = editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
    : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>
  return (
    <Page section="routines" onBack={back} footer={footer}>
      <div class="routine-bars">
        {rs.map((rt) => editing
          ? <div class="bar" key={rt.id}><input class="bar-input" value={rt.name.toUpperCase()} aria-label="Routine name"
              onChange={(e) => save(rs.map((x) => x.id === rt.id ? { ...x, name: sentence(e.currentTarget.value.trim() || rt.name) } : x))} />
              <button class="bar-link" aria-label={`Delete ${rt.name}`} onClick={() => save(rs.filter((x) => x.id !== rt.id), `${rt.name} deleted`)}>✕</button></div>
          : <Bar key={rt.id} onClick={() => go({ name: 'routine', id: rt.id })} right={<span class="bar-link">{rt.steps.length} {rt.steps.length === 1 ? 'step' : 'steps'} ›</span>}>{rt.name.toUpperCase()}</Bar>)}
      </div>
      {!editing && <PackingRows ctx={ctx} />}
      {adding && <AddPanel title="Add a routine" placeholder="Routine name" onClose={() => setAdding(false)}
        onAdd={(name) => {
          const rt = { id: newId(), name: sentence(name), steps: [] }
          save([...rs, rt])
          setAdding(false)
          go({ name: 'routine', id: rt.id })
        }} />}
    </Page>
  )
}

/** Where each stone sits across the page (percent from the left), zigzagging down. */
const STONES = [6, 52, 8, 50, 10, 52, 12]

/** Stepping stones on a dotted path. Start timed runs each step on the shared timer: the current stone is ringed, done stones fill in. */
export function RoutinePage({ ctx, id }: { ctx: Ctx; id: string }) {
  const { r, set, go, back } = ctx
  const rt = routinesOf(r).find((x) => x.id === id)
  const st = useTimer(true)
  const steps = (rt?.steps ?? []).map((s) => {
    const p = playsFor(s.link)
    return { name: s.name, sec: Math.max(1, s.min * 60), color: SECTIONS.routines.color, onStart: p?.start, onEnd: p?.end }
  })
  useEffect(() => { if (rt) prepare(rt.id, steps, 1, rt.name) }, [JSON.stringify(steps)])
  const [editing, setEditing] = useState(false)
  if (!rt) return <Page section="routines" title="Deleted" onBack={back} />
  const mine = st.owner === rt.id
  const going = mine && started()
  const done = doneToday(r)
  const rs = routinesOf(r)
  const save = (next: Routine, undo?: string) => set({ ...r, routines: rs.map((x) => (x.id === rt.id ? next : x)) }, undo)
  const tap = (sid: string) => set({ ...r, routines: rs, routineDone: { day: today(), ids: done.includes(sid) ? done.filter((x) => x !== sid) : [...done, sid] } })
  if (editing) return (
    <Page section="routines" onBack={() => setEditing(false)} footer={<FootBtn onClick={() => setEditing(false)}>Done</FootBtn>}>
      <div class="bar"><input class="bar-input" value={rt.name.toUpperCase()} aria-label="Routine name"
        onChange={(e) => save({ ...rt, name: sentence(e.currentTarget.value.trim() || rt.name) })} /></div>
      <StepsEditor ctx={ctx} rt={rt} onChange={(steps, undo) => save({ ...rt, steps }, undo)} />
      <button class="plain-delete" onClick={() => { set({ ...r, routines: rs.filter((x) => x.id !== rt.id) }, `${rt.name} deleted`); back() }}>Delete</button>
    </Page>
  )
  // stones run top to bottom, first step at the top; longer routines get more height
  const n = rt.steps.length, gap = 74, h = n * gap
  const pos = rt.steps.map((_, k) => [STONES[k % STONES.length], 6 + k * gap] as const)
  return (
    <Page section="routines" title={rt.name} onBack={back}
      footer={<>
        {n > 0 && <FootBtn log onClick={() => (going && !st.done ? startPause() : begin(rt.id, steps, 1, rt.name))}>{mine && st.running ? 'Pause' : going && !st.done ? 'Resume' : 'Start timed'}</FootBtn>}
        {going && !st.done && <FootBtn onClick={skip}>Next</FootBtn>}
        {going ? <FootBtn onClick={() => { reset(); prepare(rt.id, steps, 1, rt.name) }}>Reset</FootBtn> : <FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>}
      </>}>
      <div class="routine-time">{mine && st.done ? 'All done' : going ? fmt(leftNow()) : ''}</div>
      <RunNote mine={mine} />
      {(() => {
        // the step running now can open what it links to (a sound or melody step is already playing)
        const cur = mine && going && !st.done ? rt.steps[st.idx] : undefined
        return cur?.link && <button class="btn-solid routine-open" onClick={() => go(cur.link as Screen)}>Open {linkName(ctx, cur.link) || cur.name} ›</button>
      })()}
      <div class="stones" style={`height:${h}px`}>
        <svg class="stones-path" width="100%" height={h} aria-hidden="true">
          {pos.slice(1).map(([x, y], k) => <line key={k} x1={`${pos[k][0] + 21}%`} y1={pos[k][1] + 22} x2={`${x + 21}%`} y2={y + 22} />)}
        </svg>
        {rt.steps.map((s, k) => {
          const isDone = done.includes(s.id)
          const cur = mine && going && !st.done && k === st.idx
          return <Fragment key={s.id}>
            <button class={`stone${isDone ? ' done' : ''}${cur ? ' cur' : ''}`} style={`left:${pos[k][0]}%;top:${pos[k][1]}px`} onClick={() => tap(s.id)}>{s.name}</button>
            {/* a step that opens something (Breathe, Rain, a melody) gets a small › beside its stone */}
            {s.link && <button class="stone-open" style={`left:${pos[k][0] + 43}%;top:${pos[k][1] + 4}px`} aria-label={`Open ${linkName(ctx, s.link) || s.name}`} onClick={() => go(s.link as Screen)}>›</button>}
          </Fragment>
        })}
      </div>
      {!n && <button class="plain-add" onClick={() => setEditing(true)}>+ Step</button>}
      <ForPats ctx={ctx} thing={{ name: rt.name, link: { name: 'routine', id: rt.id } }} />
    </Page>
  )
}

// ---------- Quick Meals ----------

export function Meals({ ctx }: { ctx: Ctx }) {
  const { r, set, back } = ctx
  const ms = r.meals ?? defaultMeals()
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const save = (next: Meal[], undo?: string) => set({ ...r, meals: next }, undo)
  const groups = [...MEAL_GROUPS, ...new Set(ms.map((m) => m.group).filter((g) => !MEAL_GROUPS.includes(g)))]
  return (
    <Page section="meals" onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn> : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {groups.map((g) => {
        const xs = ms.filter((m) => m.group === g)
        if (!xs.length) return null
        return (
          <Fragment key={g}>
            <Bar>{g}</Bar>
            {editing
              ? <div class="plain">{xs.map((m) => (
                <div class="row edit" key={m.id}>
                  <input class="edit-name" value={m.name} aria-label="Meal" onChange={(e) => save(ms.map((x) => x.id === m.id ? { ...x, name: e.currentTarget.value.trim() || m.name } : x))} />
                  <input class="num-in small" type="number" min={0} value={m.min} aria-label="Minutes" onChange={(e) => save(ms.map((x) => x.id === m.id ? { ...x, min: Math.max(0, Number(e.currentTarget.value) || 0) } : x))} />
                  <select class="edit-group" value={m.group} aria-label="Group" onChange={(e) => save(ms.map((x) => x.id === m.id ? { ...x, group: e.currentTarget.value } : x))}>
                    {groups.map((x) => <option key={x} value={x}>{sentence(x)}</option>)}
                  </select>
                  <button class="x" aria-label={`Delete ${m.name}`} onClick={() => save(ms.filter((x) => x.id !== m.id), `${m.name} deleted`)}>✕</button>
                </div>
              ))}</div>
              : <Stripes cols={1} blocks={xs.map((m) => [
                <div class="row" key={m.id}><Hold text={m.name} class="row-main"><span class="row-name">{m.name}</span><span class="row-small">{m.min} min</span></Hold></div>,
              ])} />}
          </Fragment>
        )
      })}
      {adding && <AddPanel placeholder={MANY} title="Add a meal" groups={groups} onClose={() => setAdding(false)}
        onAdd={(name, group) => { save([...ms, ...splitList(name).map((n) => ({ id: newId(), name: n, group, min: 5 }))]); setAdding(false) }} />}
    </Page>
  )
}

// ---------- Sleep ----------

const POOR = ['slept poorly', 'went to bed late']

/** Ready tools, what poor or late sleep leads to, cues, signs, needs and last night. */
export function Sleep({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const lists = r.sleep ?? defaultSleep()
  const nights = r.nights ?? []
  const [editing, setEditing] = useState(false)
  /** The night being logged or changed: a new one, or one from the list. */
  const [logging, setLogging] = useState<Partial<Night> | null>(null)
  const [allNights, setAllNights] = useState(false)
  const saveLists = (next: SleepLists) => set({ ...r, sleep: next })
  const wind = routinesOf(r).find((x) => norm(x.name) === 'wind down')
  const deep = isPlaying('noise')

  // patterns linked to "Slept poorly" or "Went to bed late", with how often they were logged after it this month
  const poorIds = r.items.filter((x) => x.kind === 'trigger' && POOR.includes(norm(x.name)))
  const from = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
  const leads = [...new Map(poorIds.flatMap((x) => patsOf(r, x)).map((p) => [p.id, p])).values()].map((p) => ({
    p, n: r.events.filter((e) => e.pat === p.id && e.at >= from && e.triggers.some((t) => poorIds.some((x) => x.id === t))).length,
  }))

  const list = (key: 'cues' | 'signs', label: string, section: 'triggers' | 'symptoms') => (
    <>
      <Bar section={section}>{label}</Bar>
      <ListEdit items={lists[key]} editing={editing} onChange={(xs) => saveLists({ ...lists, [key]: xs })} />
    </>
  )
  const seek = ctx.app.sensory.items.filter((x) => x.side === 'seek')
  return (
    <Page section="sleep" onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn log onClick={() => setLogging({ date: today() })}>Log sleep</FootBtn></>}>
      <Bar section="tools">READY</Bar>
      <div class="ready-tiles">
        <button class="ready-tile" style={`--c:${SECTIONS.routines.color}`} onClick={() => wind ? go({ name: 'routine', id: wind.id }) : go({ name: 'routines' })}>Wind down routine</button>
        <button class={`ready-tile${deep ? ' on' : ''}`} style={`--c:${SECTIONS.stim.color}`} onClick={() => (deep ? stop('noise') : playDeepBrown())}>♪ Deep brown</button>
        <button class="ready-tile" style={`--c:${SECTIONS.timer.color}`} onClick={() => { set({ ...r, timer: { ...(r.timer ?? defaultTimer()), min: 30, sec: 0 } }); go({ name: 'timer' }) }}>Lights out timer</button>
      </div>
      {(leads.length > 0 || editing) && <>
        <Bar section="patterns">POOR OR LATE SLEEP LEADS TO</Bar>
        {editing
          ? <LeadsEdit pats={leads.map(({ p }) => p)} others={r.pats.filter((p) => !leads.some((l) => l.p.id === p.id))}
              onAdd={(names) => {
                // link each pattern (new or existing) to "Slept poorly", making that trigger if it was deleted
                set(names.reduce((acc, name) => {
                  const have = acc.pats.find((p) => norm(p.name) === norm(name))
                  const [next, pat] = have ? [acc, have] : addPat(acc, name)
                  const poor = next.items.find((x) => x.kind === 'trigger' && norm(x.name) === 'slept poorly')
                  const [withPoor, item] = poor ? [next, poor] : addItem(next, 'trigger', 'Slept poorly', "HOW I'VE BEEN")
                  return setLink(withPoor, pat.id, item, true)
                }, r))
              }}
              onRemove={(p) => set(poorIds.reduce((acc, x) => setLink(acc, p.id, x, false), r), `${p.name} taken off`)} />
          : <Stripes cols={1} blocks={leads.map(({ p, n }) => [
            <div class="row" key={p.id}><Hold text={p.name} class="row-main" onTap={() => go({ name: 'pat', id: p.id })}>
              <span class="row-name">{p.name}</span><span class="row-small">{n ? `${n} ${n === 1 ? 'time' : 'times'} this month` : ''}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold></div>,
          ])} />}
      </>}
      {list('cues', 'CUES', 'triggers')}
      {list('signs', 'SIGNS', 'symptoms')}
      <Bar>NEEDS</Bar>
      {NEED_GROUPS.map((g) => (
        <div class="need" key={g}>
          <div class="need-label">{sentence(g)}</div>
          <ListEdit items={lists.needs[g] ?? []} editing={editing} seek={seek} onOpen={(sense) => go({ name: 'sense', id: sense })} onChange={(xs) => saveLists({ ...lists, needs: { ...lists.needs, [g]: xs } })} />
        </div>
      ))}
      {nights.length > 0 && <>
        <Bar section="events">NIGHTS</Bar>
        <Stripes cols={1} blocks={(allNights ? nights : nights.slice(0, 7)).map((n) => [
          <div class="row ev" key={n.id}><button class="ev-main" onClick={() => setLogging(n)}>
            <span class="ev-top"><span class="row-name">{nightName(n.date)}</span><span class="row-small">{QUALITY.find((q) => q.value === n.quality)?.label}</span></span>
            {(n.bed || n.wake) && <span class="ev-line">{n.bed && n.wake ? `${n.bed} to ${n.wake}` : n.bed ? `To bed ${n.bed}` : `Woke up ${n.wake}`}</span>}
            {n.note && <span class="ev-line sleep-note">{n.note}</span>}
          </button></div>,
        ])} />
        {nights.length > 7 && !allNights && <button class="plain-add" onClick={() => setAllNights(true)}>All {nights.length} nights</button>}
      </>}
      {logging && <LogSleep night={logging} onClose={() => setLogging(null)}
        taken={(d) => nights.find((x) => x.date === d && x.id !== logging.id)}
        onSave={(n, both) => { set({ ...r, nights: saveNight(nights, n, both) }, 'Saved'); setLogging(null) }}
        onDelete={logging.id ? () => { set({ ...r, nights: nights.filter((x) => x.id !== logging.id) }, `${nightName(logging.date!)} deleted`); setLogging(null) } : undefined} />}
    </Page>
  )
}

/**
 * Edit mode for "Poor or late sleep leads to": ✕ unlinks a pattern from the poor-sleep triggers (the pattern stays);
 * Add links a pattern by name, making it if it's new, or picks one from the patterns not on the list yet.
 */
function LeadsEdit({ pats, others, onAdd, onRemove }: { pats: Redesign['pats']; others: Redesign['pats']; onAdd: (names: string[]) => void; onRemove: (p: Redesign['pats'][number]) => void }) {
  const [text, setText] = useState('')
  return (
    <div class="plain">
      {pats.map((p) => (
        <div class="row edit" key={p.id}>
          <span class="row-name" style="flex:1">{p.name}</span>
          <button class="x" aria-label={`Take ${p.name} off`} onClick={() => onRemove(p)}>✕</button>
        </div>
      ))}
      <form class="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(splitList(text)); setText('') } }}>
        <input class="edit-name" value={text} placeholder="Add; another" aria-label="Add" onInput={(e) => setText(e.currentTarget.value)} />
        <button class="x" aria-label="Add" disabled={!text.trim()}>+</button>
      </form>
      {others.length > 0 && <select class="quiet-select from-seek" value="" aria-label="Add from Patterns" onChange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) onAdd([v]) }}>
        <option value="">From Patterns…</option>
        {others.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
      </select>}
    </div>
  )
}

/** A plain list of words. With seek, things Sensory seeks can be picked into it, and those rows open their sense. */
function ListEdit({ items, editing, onChange, seek = [], onOpen }: { items: string[]; editing: boolean; onChange: (xs: string[]) => void; seek?: SenseEntry[]; onOpen?: (sense: string) => void }) {
  const [text, setText] = useState('')
  if (!editing) return <Stripes cols={1} blocks={[items.map((x) => {
    const from = seek.find((y) => norm(y.name) === norm(x))
    return <div class="row" key={x}><Hold text={x} class="row-main" onTap={from && onOpen ? () => onOpen(from.sense) : undefined}><span class="row-name">{x}</span>
      {from && <><span class="row-small">{senseLabel(from.sense)}</span><span class="row-go" aria-hidden="true">›</span></>}</Hold></div>
  })]} />
  const left = seek.filter((x) => !items.some((y) => norm(y) === norm(x.name)))
  return (
    <div class="plain">
      {items.map((x, i) => (
        <div class="row edit" key={i}>
          <input class="edit-name" value={x} aria-label="Name" onChange={(e) => onChange(items.map((y, j) => (j === i ? e.currentTarget.value.trim() || y : y)))} />
          <button class="x" aria-label={`Delete ${x}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <form class="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onChange([...items, ...splitList(text).filter((t) => !items.some((y) => norm(y) === norm(t)))]); setText('') } }}>
        <input class="edit-name" value={text} placeholder="Add; another" aria-label="Add" onInput={(e) => setText(e.currentTarget.value)} />
        <button class="x" aria-label="Add" disabled={!text.trim()}>+</button>
      </form>
      {left.length > 0 && <select class="quiet-select from-seek" value="" aria-label="Add from Sensory" onChange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) onChange([...items, v]) }}>
        <option value="">From Sensory…</option>
        {left.map((x) => <option key={x.id} value={x.name}>{x.name}</option>)}
      </select>}
    </div>
  )
}

/** "Last night", or the two days a night sits between: "Dec 29 to 30". A night is kept under the day of waking up. */
export function nightName(date: string, now = today()): string {
  if (date === now) return 'Last night'
  const to = new Date(`${date}T12:00`), from = new Date(to.getTime() - 864e5)
  const f = (d: Date, month: boolean) => d.toLocaleDateString(undefined, { ...(month ? { month: 'short' } : {}), day: 'numeric' })
  const year = date.slice(0, 4) === now.slice(0, 4) ? '' : `, ${date.slice(0, 4)}`
  return `${f(from, true)} to ${f(to, from.getMonth() !== to.getMonth())}${year}`
}

/** Nights, newest first. It takes the place of anything on the same day, unless both are kept (a night and a nap). */
export const saveNight = (nights: Night[], n: Night, both = false): Night[] =>
  [n, ...nights.filter((x) => (both || x.date !== n.date) && x.id !== n.id)].sort((a, b) => b.date.localeCompare(a.date))

/** A saved time ("11:00 PM", or "23:00" where clocks run to 24) as a time box needs it. */
export function timeBox(t?: string): string {
  const m = t?.match(/^(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s?m)?/i)
  if (!m) return ''
  const h = m[3] ? (Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0) : Number(m[1])
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

/** "11:00 PM to 6:30 AM", or how it went. */
const sleepLine = (n: Night) => (n.bed && n.wake ? `${n.bed} to ${n.wake}` : n.bed ? `to bed ${n.bed}` : n.wake ? `woke up ${n.wake}` : QUALITY.find((q) => q.value === n.quality)?.label.toLowerCase() ?? '')

/** One night. The times start blank, so nothing is saved that wasn't put in. */
function LogSleep({ night, taken, onClose, onSave, onDelete }: { night: Partial<Night>; /** Another sleep already logged for a day. */ taken: (date: string) => Night | undefined; onClose: () => void; onSave: (n: Night, both?: boolean) => void; onDelete?: () => void }) {
  /** Waiting for Keep both or Replace. */
  const [asking, setAsking] = useState(false)
  const [date, setDate] = useState(night.date ?? today())
  const [bed, setBed] = useState(timeBox(night.bed))
  const [wake, setWake] = useState(timeBox(night.wake))
  const [quality, setQuality] = useState<Quality | ''>(night.quality ?? '')
  const [note, setNote] = useState(night.note ?? '')
  const show = (t: string) => new Date(`2000-01-01T${t}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const some = bed || wake || quality || note.trim()
  const save = (both?: boolean) =>
    onSave({ id: night.id ?? newId(), date, ...(bed ? { bed: show(bed) } : {}), ...(wake ? { wake: show(wake) } : {}), ...(quality ? { quality } : {}), ...(note.trim() ? { note: note.trim() } : {}) }, both)
  const other = taken(date)
  if (asking && other) return (
    <Panel title={nightName(date)} onClose={onClose}>
      <p class="sleep-both" role="alert">There's already a sleep for this day{sleepLine(other) ? `: ${sleepLine(other)}` : ''}.</p>
      <button class="btn-solid wide" style="--c:#32827A" onClick={() => save(true)}>Keep both</button>
      <button class="plain-add sleep-replace" onClick={() => save()}>Replace the one there</button>
      <button class="plain-add sleep-replace" onClick={() => setAsking(false)}>Go back</button>
    </Panel>
  )
  return (
    <Panel title={nightName(date)} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        if (!some || !date) return
        if (other) setAsking(true); else save()
      }}>
        <label class="sleep-field"><span>Woke up on</span><input class="field" type="date" value={date} max={today()} onInput={(e) => { if (e.currentTarget.value) setDate(e.currentTarget.value) }} /></label>
        <label class="sleep-field"><span>Went to bed</span><input class="field" type="time" value={bed} onInput={(e) => setBed(e.currentTarget.value)} /></label>
        <label class="sleep-field"><span>Woke up</span><input class="field" type="time" value={wake} onInput={(e) => setWake(e.currentTarget.value)} /></label>
        <select class="field" value={quality} aria-label="How did I sleep?" onChange={(e) => setQuality(e.currentTarget.value as Quality | '')}>
          <option value="">How did I sleep?</option>
          {QUALITY.map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
        </select>
        <textarea class="field note" rows={3} value={note} placeholder="Note" aria-label="Note" onInput={(e) => setNote(e.currentTarget.value)} />
        <button class="btn-solid wide" style="--c:#32827A" disabled={!some}>Save</button>
        {onDelete && <button type="button" class="plain-delete" onClick={onDelete}>Delete</button>}
      </form>
    </Panel>
  )
}
