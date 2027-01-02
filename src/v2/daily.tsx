import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import { addItem, addPat, dropLinked, patsOf, norm, setLink, splitList, type AppLink, type Redesign } from './data'
import {
  MEAL_GROUPS, NEED_GROUPS, QUALITY, defaultMeals, defaultRoutines, defaultSleep, today,
  type Meal, type Night, type Quality, type Routine, type RoutineStep, type SenseEntry, senseLabel, type SleepLists,
} from './extras'
import { playSong, shelf, songsOf } from './melodies'
import { loopKeep } from './drops'
import { PackingRows } from './packingPage'
import { ForPats, appThings, type Ctx, type Screen } from './pages'
import { isPlaying, play, playNoise, stop, useSound, type SoundId } from './sound'
import { afterPoorSleep, howSlept, isNap, nightName, saveNight, sleepName, sleepTimes, timeBox, tonight } from './nights'
import { keepTyped, typedIn } from './typed'
import { SECTIONS } from './theme'
import { begin, busy, fmt, leftNow, lightsOut, prepare, reset, skip, startPause, started, timerState, useTimer, type Step } from './timer'
import { ChimeRow, RunNote } from './timerPage'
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

/** For a step whose page or melody has been deleted. */
const goneLine = (l: AppLink) => (l.id?.startsWith('drops:song:') ? 'This melody was deleted.' : 'What this step opened was deleted.')
/** The name of what a step opens ("Breathe", "Birdsong · Calm"), or '' if it's gone. */
const linkName = (ctx: Ctx, l?: AppLink) => (l ? stepThings(ctx).flatMap(([, , ts]) => ts).find((t) => linkKey(t.link) === linkKey(l))?.name ?? '' : '')

/**
 * A step that is a sound or a saved Birdsong melody plays by itself while the step runs, and stops when it ends
 * (unless it was already playing before the step started).
 */
export function routineRun(rt: Routine): Step[] {
  return rt.steps.map((s) => {
    const p = playsFor(s.link)
    return { name: s.name, sec: Math.max(1, s.min * 60), color: SECTIONS.routines.color, onStart: p?.start, onEnd: p?.end }
  })
}
/** Gives a run brought back after the app closed its names and sounds again, without its page having to be opened. */
export function nameRun(r: Redesign) {
  const st = timerState()
  const rt = st.bare && routinesOf(r).find((x) => x.id === st.owner)
  if (rt && rt.steps.length === st.steps.length) prepare(rt.id, routineRun(rt), 1, rt.name)
}

/** What a step plays while it runs, if it opens a sound or a melody. */
export function playsFor(link?: AppLink): { start: () => void; end: () => void } | null {
  if (!link) return null
  let mine = false
  if (link.name === 'sound' && link.id) {
    const id = link.id as SoundId
    return { start: () => { if (!isPlaying(id)) { play(id); mine = true } }, end: () => { if (mine) stop(id); mine = false } }
  }
  const [base, variant, songId] = (link.id ?? '').split(':')
  if (link.name === 'stimFull' && base === 'drops' && variant === 'song') {
    // Whatever Birdsong had before the step comes back after it: playing if it was, or waiting under the bird.
    let back: (() => void) | null = null
    return {
      start: () => {
        const o = shelf.opts ?? {}, song = songsOf(o).find((x) => x.id === songId)
        if (!song) return
        const loop = loopKeep(), { scale, Loop } = o
        back = () => { shelf.save({ ...(shelf.opts ?? {}), scale, Loop }); loop() }
        playSong(song, o, shelf.save)
      },
      end: () => { back?.(); back = null },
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
              <button class="bar-link" aria-label={`Delete ${rt.name}`} onClick={() => set(dropLinked({ ...r, routines: rs.filter((x) => x.id !== rt.id) }, { name: 'routine', id: rt.id }), `${rt.name} deleted`)}>✕</button></div>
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
  const steps = rt ? routineRun(rt) : []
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
      <button class="plain-delete" onClick={() => { set(dropLinked({ ...r, routines: rs.filter((x) => x.id !== rt.id) }, { name: 'routine', id: rt.id }), `${rt.name} deleted`); back() }}>Delete</button>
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
        {going ? <FootBtn onClick={() => { const undo = reset(); prepare(rt.id, steps, 1, rt.name); ctx.offer(`${rt.name} reset`, undo) }}>Reset</FootBtn> : <FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>}
      </>}>
      <div class="routine-time">{mine && st.done ? 'All done' : going ? fmt(leftNow()) : ''}</div>
      {!going && n > 0 && <ChimeRow what="Chime between steps and at the end" />}
      <RunNote mine={mine} />
      {(() => {
        // the step running now can open what it links to (a sound or melody step is already playing)
        const cur = mine && going && !st.done ? rt.steps[st.idx] : undefined
        if (cur?.link && !linkName(ctx, cur.link)) return <p class="timer-note">{goneLine(cur.link)}</p>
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
            {s.link && linkName(ctx, s.link) && <button class="stone-open" style={`left:${pos[k][0] + 43}%;top:${pos[k][1] + 4}px`} aria-label={`Open ${linkName(ctx, s.link) || s.name}`} onClick={() => go(s.link as Screen)}>›</button>}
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
  const deep = useSound().playing.includes('noise')
  const st = useTimer()
  const lights = st.owner === 'lights' && busy()
  /** Lights out was tapped while something else is going. */
  const [sure, setSure] = useState(false)

  // patterns linked to "Slept poorly" or "Went to bed late", with how often they were logged after a poor night lately
  const poorIds = r.items.filter((x) => x.kind === 'trigger' && POOR.includes(norm(x.name)))
  const leads = [...new Map(poorIds.flatMap((x) => patsOf(r, x)).map((p) => [p.id, p])).values()].map((p) => ({
    p, n: afterPoorSleep(r, p.id, poorIds.map((x) => x.id)),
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
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn log onClick={() => {
          // a bedtime put in last night waits here for the rest of it
          const open = nights.find((x) => x.date === today() && x.bed && !x.wake && !x.quality)
          setLogging(open && new Date().getHours() < EVENING ? open : { date: today() })
        }}>Log sleep</FootBtn></>}>
      <Bar section="tools">READY</Bar>
      <div class="ready-tiles">
        <button class="ready-tile" style={`--c:${SECTIONS.routines.color}`} onClick={() => wind ? go({ name: 'routine', id: wind.id }) : go({ name: 'routines' })}>Wind down routine</button>
        <button class={`ready-tile${deep ? ' on' : ''}`} style={`--c:${SECTIONS.stim.color}`} onClick={() => (deep ? stop('noise') : playNoise(92))}>♪ Deep brown</button>
        <button class={`ready-tile${lights ? ' on' : ''}`} style={`--c:${SECTIONS.timer.color}`} onClick={() => {
          if (lights) go({ name: 'timer' })
          else if (busy() && !sure) setSure(true)
          else { lightsOut(); setSure(false) }
        }}>{lights ? 'Lights out is going ›' : 'Lights out timer'}<small>30 min, no sound</small></button>
      </div>
      {sure && busy() && !lights && <p class="timer-note" role="alert">{timerState().label || 'Another timer'} is still going. Tap Lights out again to stop it and start this one.</p>}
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
              <span class="row-name">{p.name}</span><span class="row-small">{n ? `${n} ${n === 1 ? 'time' : 'times'} in 30 days` : ''}</span><span class="row-go" aria-hidden="true">›</span>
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
        <Bar section="events" right={<button class="bar-link" onClick={() => go({ name: 'nights' })}>Print or share ›</button>}>NIGHTS</Bar>
        <Stripes cols={1} blocks={(allNights ? nights : nights.slice(0, 7)).map((n) => [
          <div class="row ev" key={n.id}><button class="ev-main" onClick={() => setLogging(n)}>
            <span class="ev-top"><span class="row-name">{sleepName(n)}</span><span class="row-small">{howSlept(n)}</span></span>
            {(n.bed || n.wake) && <span class="ev-line">{sleepTimes(n)}</span>}
            {n.note && <span class="ev-line sleep-note">{n.note}</span>}
          </button></div>,
        ])} />
        {nights.length > 7 && !allNights && <button class="plain-add" onClick={() => setAllNights(true)}>All {nights.length} sleeps</button>}
      </>}
      {logging && <LogSleep r={r} night={logging} onClose={() => setLogging(null)}
        taken={(d) => nights.filter((x) => x.date === d && x.id !== logging.id)}
        onSave={(n, over) => { set({ ...r, nights: saveNight(nights, n, over) }, 'Saved'); setLogging(null) }}
        onDelete={logging.id ? () => { set({ ...r, nights: nights.filter((x) => x.id !== logging.id) }, `${sleepName(logging as Night)} deleted`); setLogging(null) } : undefined} />}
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

export { nightName, saveNight, timeBox } from './nights'

/** What's in the sleep form, as it's kept when it closes before saving. */
interface SleepForm { date: string; bed: string; wake: string; quality: Quality | ''; note: string }
const formOf = (t?: string): SleepForm | undefined => { try { const f = JSON.parse(t ?? ''); return typeof f?.date === 'string' ? f : undefined } catch { return undefined } }
/** From late afternoon, going to bed means tonight. */
const EVENING = 17

/** One sleep. The times start blank, so nothing is saved that wasn't put in. Closing it keeps what's typed for next time. */
function LogSleep({ r, night, taken, onClose, onSave, onDelete }: { r: Redesign; night: Partial<Night>; /** Other sleeps already logged for a day. */ taken: (date: string) => Night[]; onClose: () => void
  /** over: the other sleep it takes the place of; true keeps them all. */
  onSave: (n: Night, over: string | true) => void; onDelete?: () => void }) {
  const key = `sleep:${night.id ?? 'new'}`
  const start: SleepForm = { date: night.date ?? today(), bed: timeBox(night.bed), wake: timeBox(night.wake), quality: night.quality ?? '', note: night.note ?? '' }
  const [was] = useState(() => formOf(typedIn(r, key)))
  const [form, setForm] = useState(was ?? start)
  const [back, setBack] = useState(!!was)
  /** Waiting for Keep both or Replace. */
  const [asking, setAsking] = useState(false)
  const change = (c: Partial<SleepForm>) => {
    const next = { ...form, ...c }
    setForm(next)
    keepTyped(key, JSON.stringify(next) === JSON.stringify(start) ? null : JSON.stringify(next))
  }
  const { date, bed, wake, quality, note } = form
  const some = bed || wake || quality || note.trim()
  const made: Night = { id: night.id ?? newId(), date, ...(bed ? { bed } : {}), ...(wake ? { wake } : {}), ...(quality ? { quality } : {}), ...(note.trim() ? { note: note.trim() } : {}) }
  const save = (over: string | true) => { keepTyped(key, null); onSave(made, over) }
  const others = taken(date)
  const name = isNap(made) ? sleepName(made) : nightName(date)
  const evening = new Date().getHours() >= EVENING
  if (asking && others.length) return (
    <Panel title={name} onClose={onClose}>
      <p class="sleep-both" role="alert">There's already {others.length === 1 ? 'a sleep' : `${others.length} sleeps`} for this day.</p>
      <button class="btn-solid wide" style="--c:#32827A" onClick={() => save(true)}>{others.length === 1 ? 'Keep both' : 'Keep them all'}</button>
      {others.map((x) => <button key={x.id} class="plain-add sleep-replace" onClick={() => save(x.id)}>Replace {[isNap(x) ? 'the nap' : '', sleepTimes(x).replace(/^[TW]/, (c) => c.toLowerCase()) || howSlept(x).toLowerCase() || 'the one there'].filter(Boolean).join(', ')}</button>)}
      <button class="plain-add sleep-replace" onClick={() => setAsking(false)}>Go back</button>
    </Panel>
  )
  return (
    <Panel title={name} onClose={onClose}>
      {back && <p class="sleep-both" role="status">This is what you put in last time and didn't save. <button type="button" class="link" onClick={() => { setForm(start); setBack(false); keepTyped(key, null) }}>Start over</button></p>}
      <form onSubmit={(e) => {
        e.preventDefault()
        if (!some || !date) return
        // one that stays on its day was there beside the others already
        if (others.length && !(night.id && date === night.date)) setAsking(true); else save(true)
      }}>
        <label class="sleep-field"><span>Woke up on</span><input class="field" type="date" value={date} max={evening ? tonight() : today()} onInput={(e) => { if (e.currentTarget.value) change({ date: e.currentTarget.value }) }} /></label>
        <label class="sleep-field"><span>Went to bed</span><input class="field" type="time" value={bed} onInput={(e) => change({ bed: e.currentTarget.value })} /></label>
        {evening && !night.id && date === today() && bed >= '17:00' && !wake && <button type="button" class="plain-add sleep-replace" onClick={() => change({ date: tonight() })}>That's tonight, not last night</button>}
        <label class="sleep-field"><span>Woke up</span><input class="field" type="time" value={wake} onInput={(e) => change({ wake: e.currentTarget.value })} /></label>
        <select class="field" value={quality} aria-label="How did I sleep?" onChange={(e) => change({ quality: e.currentTarget.value as Quality | '' })}>
          <option value="">How did I sleep?</option>
          {QUALITY.map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
        </select>
        <textarea class="field note" rows={3} value={note} placeholder="Note" aria-label="Note" onInput={(e) => change({ note: e.currentTarget.value })} />
        <button class="btn-solid wide" style="--c:#32827A" disabled={!some}>Save</button>
        {onDelete && <button type="button" class="plain-delete" onClick={() => { keepTyped(key, null); onDelete() }}>Delete</button>}
      </form>
    </Panel>
  )
}
