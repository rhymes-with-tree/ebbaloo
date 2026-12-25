import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import { addItem, addPat, patsOf, norm, setLink, splitList, type AppLink, type Redesign } from './data'
import {
  MEAL_GROUPS, NEED_GROUPS, QUALITY, defaultMeals, defaultRoutines, defaultSleep, defaultTimer, today,
  type Meal, type Night, type Quality, type Routine, type RoutineStep, type SenseEntry, senseLabel, type SleepLists,
} from './extras'
import { playSong, shelf, songsOf } from './melodies'
import { ForPats, appThings, type Ctx, type Screen } from './pages'
import { isPlaying, play, playDeepBrown, stop, type SoundId } from './sound'
import { SECTIONS } from './theme'
import { fmt, leftNow, prepare, reset, startPause, useTimer } from './timer'
import { AddPanel, Bar, FootBtn, Hold, Page, Panel, Stripes } from './ui'

const sentence = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bi\b/g, 'I')

// ---------- Routines ----------

/** One set of starter routines, so their ids stay the same between pages until they're saved. */
const STARTER_ROUTINES = defaultRoutines()
export const routinesOf = (r: Redesign) => r.routines ?? STARTER_ROUTINES
const doneToday = (r: Redesign) => (r.routineDone?.day === today() ? r.routineDone.ids : [])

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
        <input class="edit-name" value={name} placeholder="+ Step" aria-label={`New step in ${rt.name}`} onInput={(e) => setName(e.currentTarget.value)} />
        {name.trim() && <button class="btn-solid small">Add</button>}
      </form>
    </div>
  )
}

/** Routine bars with their steps striped underneath; tap a step and it fades until tomorrow. Tap a bar for its stepping stones. */
export function Routines({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const rs = routinesOf(r)
  const done = doneToday(r)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const save = (next: Routine[], undo?: string) => set({ ...r, routines: next }, undo)
  const tap = (id: string) => set({ ...r, routines: rs, routineDone: { day: today(), ids: done.includes(id) ? done.filter((x) => x !== id) : [...done, id] } })
  const footer = editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
    : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>
  return (
    <Page section="routines" onBack={back} footer={footer}>
      {rs.map((rt) => (
        <Fragment key={rt.id}>
          {editing
            ? <div class="bar"><input class="bar-input" value={rt.name.toUpperCase()} aria-label="Routine name"
                onChange={(e) => save(rs.map((x) => x.id === rt.id ? { ...x, name: sentence(e.currentTarget.value.trim() || rt.name) } : x))} />
                <button class="bar-link" aria-label={`Delete ${rt.name}`} onClick={() => save(rs.filter((x) => x.id !== rt.id), `${rt.name} deleted`)}>✕</button></div>
            : <Bar onClick={() => go({ name: 'routine', id: rt.id })} right={<span class="bar-link">Open ›</span>}>{rt.name.toUpperCase()}</Bar>}
          {editing
            ? <StepsEditor ctx={ctx} rt={rt} onChange={(steps, undo) => save(rs.map((x) => (x.id === rt.id ? { ...x, steps } : x)), undo)} />
            : <Stripes cols={1} blocks={rt.steps.map((s) => [
              <div class={`row${done.includes(s.id) ? ' faded' : ''}`} key={s.id}>
                <Hold text={s.name} class="row-main" onTap={() => tap(s.id)}><span class="row-name">{s.name}</span><span class="row-small">{s.link && linkName(ctx, s.link) ? `${linkName(ctx, s.link)} · ` : ''}{s.min} min</span></Hold>
                {s.link && <button class="row-open" aria-label={`Open ${s.name}`} onClick={() => go(s.link as Screen)}>›</button>}
              </div>,
            ])} />}
        </Fragment>
      ))}
      {!editing && <div class="pack-link"><Bar onClick={() => go({ name: 'packing' })} right={<span class="bar-link">Open ›</span>}>PACKING LISTS</Bar></div>}
      {adding && <AddPanel title="Add a step" groups={rs.map((x) => x.name.toUpperCase())} onClose={() => setAdding(false)}
        onAdd={(name, group) => {
          const have = rs.find((x) => x.name.toUpperCase() === group)
          const steps = splitList(name).map((n) => ({ id: newId(), name: n, min: 2 }))
          save(have ? rs.map((x) => x.id === have.id ? { ...x, steps: [...x.steps, ...steps] } : x) : [...rs, { id: newId(), name: sentence(group), steps }])
          setAdding(false)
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
  useEffect(() => { if (rt) prepare(rt.id, steps) }, [JSON.stringify(steps)])
  const [editing, setEditing] = useState(false)
  if (!rt) return <Page section="routines" title="Deleted" onBack={back} />
  const mine = st.owner === rt.id
  const going = mine && (st.running || st.idx > 0 || st.left < steps[0]?.sec || st.done)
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
  const n = rt.steps.length, gap = 74, h = Math.max(1, n) * gap
  const pos = rt.steps.map((_, k) => [STONES[k % STONES.length], 6 + k * gap] as const)
  return (
    <Page section="routines" title={rt.name} onBack={back}
      footer={<>
        <FootBtn log onClick={startPause}>{mine && st.running ? 'Pause' : going && !st.done ? 'Resume' : 'Start timed'}</FootBtn>
        {going ? <FootBtn onClick={reset}>Reset</FootBtn> : <FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>}
      </>}>
      <div class="routine-time">{mine && st.done ? 'All done' : going ? fmt(leftNow()) : ''}</div>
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
          const isDone = (mine && (st.done || k < st.idx)) || done.includes(s.id)
          const cur = mine && going && !st.done && k === st.idx
          return <button key={s.id} class={`stone${isDone ? ' done' : ''}${cur ? ' cur' : ''}`} style={`left:${pos[k][0]}%;top:${pos[k][1]}px`} onClick={() => tap(s.id)}>{s.name}</button>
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
      {adding && <AddPanel title="Add a meal" groups={groups} onClose={() => setAdding(false)}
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
  const [logging, setLogging] = useState(false)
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
  const last = nights[0]
  return (
    <Page section="sleep" onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn log onClick={() => setLogging(true)}>Log sleep</FootBtn></>}>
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
      <Bar section="events">LAST NIGHT</Bar>
      <div class="plain">
        {last ? <div class="row"><span class="row-name">{[last.bed && last.wake ? `${last.bed} to ${last.wake}` : last.bed ?? last.wake, QUALITY.find((q) => q.value === last.quality)?.label].filter(Boolean).join(' · ')}</span></div>
          : null}
        {last?.note && <div class="row sleep-note">{last.note}</div>}
      </div>
      {logging && <LogSleep onClose={() => setLogging(false)} onSave={(n) => { set({ ...r, nights: [n, ...nights.filter((x) => x.date !== n.date)] }, 'Saved'); setLogging(false) }} />}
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
        <input class="edit-name" value={text} placeholder="Add" aria-label="Add" onInput={(e) => setText(e.currentTarget.value)} />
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
        <input class="edit-name" value={text} placeholder="Add" aria-label="Add" onInput={(e) => setText(e.currentTarget.value)} />
        <button class="x" aria-label="Add" disabled={!text.trim()}>+</button>
      </form>
      {left.length > 0 && <select class="quiet-select from-seek" value="" aria-label="Add from Sensory" onChange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) onChange([...items, v]) }}>
        <option value="">From Sensory…</option>
        {left.map((x) => <option key={x.id} value={x.name}>{x.name}</option>)}
      </select>}
    </div>
  )
}

function LogSleep({ onClose, onSave }: { onClose: () => void; onSave: (n: Night) => void }) {
  const [bed, setBed] = useState('23:00')
  const [wake, setWake] = useState('07:00')
  const [quality, setQuality] = useState<Quality | ''>('')
  const [note, setNote] = useState('')
  const show = (t: string) => new Date(`2000-01-01T${t}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return (
    <Panel title="Last night" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave({ id: newId(), date: today(), bed: show(bed), wake: show(wake), ...(quality ? { quality } : {}), ...(note.trim() ? { note: note.trim() } : {}) }) }}>
        <label class="sleep-field"><span>Went to bed</span><input class="field" type="time" value={bed} onInput={(e) => setBed(e.currentTarget.value)} /></label>
        <label class="sleep-field"><span>Woke up</span><input class="field" type="time" value={wake} onInput={(e) => setWake(e.currentTarget.value)} /></label>
        <select class="field" value={quality} aria-label="How did I sleep?" onChange={(e) => setQuality(e.currentTarget.value as Quality | '')}>
          <option value="">How did I sleep?</option>
          {QUALITY.map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
        </select>
        <textarea class="field note" rows={3} value={note} placeholder="Note" aria-label="Note" onInput={(e) => setNote(e.currentTarget.value)} />
        <button class="btn-solid wide" style="--c:#58938C">Save</button>
      </form>
    </Panel>
  )
}
