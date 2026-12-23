import { Fragment } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import {
  DAY_LETTERS, DAY_NAMES, PRACTICE_GROUPS, VALUE_CARDS, WHEEL, dayOf, thisWeek, weekday, wordCol,
  type Exercise, type FeelingNote, type MyValue, type Practice, type Sort, type Values,
} from './extras'
import { eventsFelt, feelColor, feelKey, feelWord, feltLog, newEvent, setFeel, type Item } from './data'
import { EventRows, ForPats, PickItems, openItem, type Ctx } from './pages'
import { causeLines, needLine, sayIt } from './say'
import { SECTIONS } from './theme'
import { AddPanel, Bar, BigWord, FootBtn, Hold, Page, Panel, Stripes, fmtTime } from './ui'

const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

// ---------- Values ----------

const valuesOf = (c: Ctx): Values => c.r.values ?? { sort: {}, mine: [] }

/** My values: a bar per value with what it looks like and a small step. */
export function ValuesPage({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const v = valuesOf(ctx)
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const save = (next: Values, undo?: string) => set({ ...r, values: next }, undo)
  const cur = v.mine.find((x) => x.name === open)
  return (
    <Page section="values" title="My values" onBack={back}
      footer={<><FootBtn onClick={() => go({ name: 'valueSort' })}>Sort</FootBtn>{v.mine.length > 0 && <FootBtn onClick={() => go({ name: 'bullseye' })}>Bullseye</FootBtn>}<FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {v.mine.map((m) => (
        <Fragment key={m.name}>
          <Bar onClick={() => setOpen(m.name)} right={<span class="bar-small">Edit</span>}>{m.name.toUpperCase()}</Bar>
          <Stripes cols={1} blocks={[
            [<div class="row value-line" key="l"><Hold text={m.looks || m.name} class="row-main"><span class="row-name"><small>Looks like:</small> {m.looks}</span></Hold></div>],
            [<div class="row value-line" key="s"><Hold text={m.step || m.name} class="row-main"><span class="row-name"><small>Small step:</small> {m.step}</span></Hold></div>],
          ]} />
        </Fragment>
      ))}
      {cur && <ValuePanel value={cur} onClose={() => setOpen(null)}
        onSave={(x) => { save({ ...v, mine: v.mine.map((y) => y.name === cur.name ? x : y) }); setOpen(null) }}
        onRemove={() => { save({ ...v, mine: v.mine.filter((y) => y.name !== cur.name), sort: { ...v.sort, [cur.name]: 'some' } }, `${cur.name} removed`); setOpen(null) }} />}
      {adding && <AddPanel title="Add a value" onClose={() => setAdding(false)} onAdd={(name) => {
        if (!v.mine.some((x) => x.name.toLowerCase() === name.toLowerCase())) save({ ...v, mine: [...v.mine, { name }], sort: { ...v.sort, [name]: 'very' } })
        setAdding(false)
      }} />}
    </Page>
  )
}

function ValuePanel({ value, onSave, onRemove, onClose }: { value: MyValue; onSave: (v: MyValue) => void; onRemove: () => void; onClose: () => void }) {
  const [looks, setLooks] = useState(value.looks ?? '')
  const [step, setStep] = useState(value.step ?? '')
  return (
    <Panel title={value.name} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave({ ...value, looks: looks.trim() || undefined, step: step.trim() || undefined }) }}>
        <div class="panel-label">Looks like</div>
        <input class="field" value={looks} onInput={(e) => setLooks(e.currentTarget.value)} aria-label="Looks like" />
        <div class="panel-label">Small step</div>
        <input class="field" value={step} onInput={(e) => setStep(e.currentTarget.value)} aria-label="Small step" />
        <button class="btn-solid wide">Save</button>
        <button type="button" class="plain-delete" onClick={onRemove}>Remove</button>
      </form>
    </Panel>
  )
}

/** One card at a time: Very important, Somewhat, Not for me. Very important ones join My values. */
export function ValueSort({ ctx }: { ctx: Ctx }) {
  const { r, set, back } = ctx
  const v = valuesOf(ctx)
  const [again, setAgain] = useState(false)
  const cards = VALUE_CARDS.filter(([n]) => again || !v.sort[n])
  const [i, setI] = useState(0)
  const card = cards[i]
  const pick = (k: Sort) => {
    const [n] = card
    const has = v.mine.some((x) => x.name === n)
    const mine = k === 'very' ? (has ? v.mine : [...v.mine, { name: n }]) : v.mine.filter((x) => x.name !== n || x.looks || x.step)
    set({ ...r, values: { sort: { ...v.sort, [n]: k }, mine } })
    setI(i + 1)
  }
  const very = v.mine.length
  return (
    <Page section="values" title="Values sort" onBack={back}
      footer={card ? <FootBtn quiet onClick={back}>Done</FootBtn> : <FootBtn onClick={back}>My values</FootBtn>}>
      {card ? <>
        <Hold text={card[0]} class="value-card"><span>{card[0]}</span><small>{card[1]}</small></Hold>
        <div class="value-btns">
          <button class="big-btn" onClick={() => pick('very')}>Very important</button>
          <button class="big-btn" onClick={() => pick('some')}>Somewhat</button>
          <button class="big-btn" onClick={() => pick('not')}>Not for me</button>
        </div>
        <div class="value-count">{i + 1} of {cards.length}</div>
      </> : <>
        <div class="value-card done"><span>Done!</span><small>{very} very important</small></div>
        <div class="value-btns"><button class="big-btn" onClick={() => { setAgain(true); setI(0) }}>Sort again</button></div>
      </>}
    </Page>
  )
}

/** Value dots on a target: the closer to the center, the more fully I'm living it. */
export function Bullseye({ ctx }: { ctx: Ctx }) {
  const { r, set, back } = ctx
  const v = valuesOf(ctx)
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ name: string; x: number; y: number } | null>(null)
  const posOf = (m: MyValue, i: number) => {
    if (drag?.name === m.name) return drag
    if (m.x !== undefined && m.y !== undefined) return { x: m.x, y: m.y }
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, v.mine.length)
    return { x: 0.8 * Math.cos(a), y: 0.8 * Math.sin(a) }
  }
  const toXY = (e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * 2 - 1, y = ((e.clientY - b.top) / b.height) * 2 - 1
    const d = Math.hypot(x, y)
    return d > 0.95 ? { x: (x / d) * 0.95, y: (y / d) * 0.95 } : { x, y }
  }
  return (
    <Page section="values" title="Bullseye" onBack={back}>
      <svg ref={svg} class="bullseye" viewBox="-100 -100 200 200"
        onPointerMove={(e) => { if (drag) setDrag({ name: drag.name, ...toXY(e) }) }}
        onPointerUp={() => {
          if (!drag) return
          set({ ...r, values: { ...v, mine: v.mine.map((m) => m.name === drag.name ? { ...m, x: drag.x, y: drag.y } : m) } })
          setDrag(null)
        }}>
        {[95, 68, 42, 16].map((rad, i) => <circle key={rad} r={rad} class={`be-ring be${i}`} />)}
        {v.mine.map((m, i) => {
          const p = posOf(m, i)
          return (
            <g key={m.name} transform={`translate(${p.x * 100},${p.y * 100})`} class="be-dot"
              onPointerDown={(e) => { (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId); setDrag({ name: m.name, ...p }) }}>
              <circle r="14" fill="transparent" />
              <circle r="7" class="be-dot-fill" />
              <text y="-11" text-anchor="middle">{m.name}</text>
            </g>
          )
        })}
      </svg>
      <div class="value-count">Center = living it fully</div>
    </Page>
  )
}

// ---------- Practice Exercises ----------

const practiceOf = (c: Ctx): Practice => c.r.practice ?? { exs: [], done: {} }

function DayDots({ p, ex, save }: { p: Practice; ex: Exercise; save: (p: Practice) => void }) {
  const week = thisWeek()
  return (
    <span class="day-dots">
      {week.map((day, i) => {
        const on = (p.done[day] ?? []).includes(ex.id)
        return <button key={day} class={`day-dot${on ? ' on' : ''}${ex.days.includes(i) ? '' : ' off'}`} aria-label={`${DAY_NAMES[i]}${on ? ', done' : ''}`} aria-pressed={on}
          onClick={() => save({ ...p, done: { ...p.done, [day]: on ? p.done[day].filter((x) => x !== ex.id) : [...(p.done[day] ?? []), ex.id] } })}>{DAY_LETTERS[i]}</button>
      })}
    </span>
  )
}

/** Exercises grouped by where they came from, each with this week's days to tap. */
export function PracticePage({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const p = practiceOf(ctx)
  const [adding, setAdding] = useState(false)
  const save = (next: Practice, undo?: string) => set({ ...r, practice: next }, undo)
  const groups = [...PRACTICE_GROUPS, ...new Set(p.exs.map((x) => x.group).filter((g) => !PRACTICE_GROUPS.includes(g)))]
  return (
    <Page section="practice" onBack={back}
      footer={<><FootBtn onClick={() => go({ name: 'practiceToday' })}>Today</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {groups.map((g) => {
        const xs = p.exs.filter((x) => x.group === g)
        if (!xs.length) return null
        return (
          <Fragment key={g}>
            <Bar>{g}</Bar>
            <Stripes cols={1} blocks={xs.map((ex) => [
              <div class="ex-row" key={ex.id}>
                <Hold text={ex.name} class="row-main" onTap={() => go({ name: 'exercise', id: ex.id })}>
                  <span class="row-stack"><span class="row-name">{ex.name}</span>{ex.summary && <span class="row-small">{ex.summary}</span>}</span>
                  <span class="row-go" aria-hidden="true">›</span>
                </Hold>
                <DayDots p={p} ex={ex} save={save} />
              </div>,
            ])} />
          </Fragment>
        )
      })}
      {adding && <AddPanel title="Add an exercise" groups={groups} onClose={() => setAdding(false)} onAdd={(name, group) => {
        const ex: Exercise = { id: newId(), name, group, how: [], days: [0, 1, 2, 3, 4, 5, 6] }
        save({ ...p, exs: [...p.exs, ex] })
        setAdding(false)
        go({ name: 'exercise', id: ex.id })
      }} />}
    </Page>
  )
}

/** What's due today, tap to mark done; then what's later this week. */
export function PracticeToday({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const p = practiceOf(ctx)
  const today = thisWeek()[weekday()], wd = weekday()
  const due = p.exs.filter((x) => x.days.includes(wd))
  const done = p.done[today] ?? []
  const later = p.exs.flatMap((x) => {
    const d = x.days.find((n) => n > wd)
    return d === undefined || x.days.includes(wd) ? [] : [{ x, d }]
  }).sort((a, b) => a.d - b.d)
  const flip = (id: string) => set({ ...r, practice: { ...p, done: { ...p.done, [today]: done.includes(id) ? done.filter((y) => y !== id) : [...done, id] } } })
  return (
    <Page section="practice" title="Today" onBack={back}
      sub={<div class="pg-sub">{due.filter((x) => done.includes(x.id)).length} of {due.length} done</div>}>
      <div class="today-list">
        {due.map((x) => (
          <button key={x.id} class={`today-item${done.includes(x.id) ? ' on' : ''}`} aria-pressed={done.includes(x.id)} onClick={() => flip(x.id)}>
            <span class="today-box" aria-hidden="true" /><span class="row-name">{x.name}</span><span class="row-small">{sentence(x.group)}</span>
          </button>
        ))}
      </div>
      {later.length > 0 && <>
        <Bar>LATER THIS WEEK</Bar>
        <Stripes cols={1} blocks={later.map(({ x, d }) => [
          <div class="row" key={x.id}><Hold text={x.name} class="row-main" onTap={() => go({ name: 'exercise', id: x.id })}>
            <span class="row-name">{x.name}</span><span class="row-small">{DAY_NAMES[d]}</span></Hold></div>,
        ])} />
      </>}
    </Page>
  )
}

/** One exercise: how to do it, a rep counter and notes. */
export function ExercisePage({ ctx, id }: { ctx: Ctx; id: string }) {
  const { r, set, back } = ctx
  const p = practiceOf(ctx)
  const ex = p.exs.find((x) => x.id === id)
  const [reps, setReps] = useState(0)
  const [editing, setEditing] = useState(!!ex && !ex.how.length && !ex.summary && !ex.notes)
  if (!ex) return <Page section="practice" onBack={back} />
  const today = thisWeek()[weekday()]
  const doneToday = (p.done[today] ?? []).includes(ex.id)
  const save = (x: Exercise) => set({ ...r, practice: { ...p, exs: p.exs.map((y) => y.id === id ? x : y) } })
  if (editing) return <ExerciseEdit ex={ex} onBack={back} onDone={(x) => { save(x); setEditing(false) }}
    onDelete={() => { set({ ...r, practice: { ...p, exs: p.exs.filter((y) => y.id !== id) } }, `${ex.name} deleted`); back() }} />
  return (
    <Page section="practice" title={ex.name} onBack={back}
      sub={ex.summary ? <div class="pg-sub">{ex.summary}</div> : undefined}
      footer={<><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>
        <FootBtn onClick={() => set({ ...r, practice: { ...p, done: { ...p.done, [today]: doneToday ? p.done[today].filter((y) => y !== id) : [...(p.done[today] ?? []), id] } } })}>{doneToday ? '✓ Done today' : 'Done today'}</FootBtn></>}>
      {ex.how.length > 0 && <>
        <Bar>HOW</Bar>
        <Stripes cols={1} blocks={ex.how.map((h, i) => [<div class="row" key={i}><Hold text={h} class="row-main"><span class="row-name">{i + 1}. {h}</span></Hold></div>])} />
      </>}
      <Bar>REPS</Bar>
      <div class="reps"><b>{reps}{ex.reps ? ` / ${ex.reps}` : ''}</b>
        <div class="reps-btns">
          <button class="foot-btn" onClick={() => setReps(Math.max(0, reps - 1))} aria-label="One less">−</button>
          <button class="foot-btn solid" onClick={() => { setReps(reps + 1); navigator.vibrate?.(15) }}>+1</button>
        </div>
      </div>
      {ex.notes && <>
        <Bar>NOTES</Bar>
        <div class="plain notes">{ex.notes}</div>
      </>}
      <ForPats ctx={ctx} thing={{ name: ex.name, link: { name: 'exercise', id: ex.id } }} />
    </Page>
  )
}

function ExerciseEdit({ ex, onDone, onDelete, onBack }: { ex: Exercise; onDone: (x: Exercise) => void; onDelete: () => void; onBack: () => void }) {
  const [x, setX] = useState(ex)
  const [how, setHow] = useState(ex.how.join('\n'))
  const finish = () => onDone({ ...x, name: x.name.trim() || ex.name, summary: x.summary?.trim() || undefined, notes: x.notes?.trim() || undefined, how: how.split('\n').map((s) => s.trim()).filter(Boolean) })
  return (
    <Page section="practice" title={x.name || ex.name} onBack={onBack} footer={<FootBtn onClick={finish}>Done</FootBtn>}>
      <div class="form">
        <label class="panel-label">Name<input class="field" value={x.name} onInput={(e) => setX({ ...x, name: e.currentTarget.value })} /></label>
        <label class="panel-label">How often<input class="field" value={x.summary ?? ''} placeholder="2 sets of 10" onInput={(e) => setX({ ...x, summary: e.currentTarget.value })} /></label>
        <div class="panel-label">Which days?</div>
        <div class="day-dots big">{DAY_LETTERS.map((l, i) => (
          <button key={i} class={`day-dot${x.days.includes(i) ? ' on' : ''}`} aria-label={DAY_NAMES[i]} aria-pressed={x.days.includes(i)}
            onClick={() => setX({ ...x, days: x.days.includes(i) ? x.days.filter((d) => d !== i) : [...x.days, i].sort() })}>{l}</button>))}</div>
        <label class="panel-label">How, one step per line<textarea class="field" rows={4} value={how} onInput={(e) => setHow(e.currentTarget.value)} /></label>
        <label class="panel-label">Reps<input class="num-in" type="number" min={0} value={x.reps ?? ''} onInput={(e) => setX({ ...x, reps: Number(e.currentTarget.value) || undefined })} /></label>
        <label class="panel-label">Notes<textarea class="field" rows={3} value={x.notes ?? ''} onInput={(e) => setX({ ...x, notes: e.currentTarget.value })} /></label>
        <button class="plain-delete" onClick={onDelete}>Delete</button>
      </div>
    </Page>
  )
}

// ---------- Feelings Wheel ----------

const N = WHEEL.length
function arc(r1: number, r2: number, a1: number, a2: number) {
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`
  const L = a2 - a1 > Math.PI ? 1 : 0
  return `M${p(r2, a1)}A${r2},${r2} 0 ${L} 1 ${p(r2, a2)}L${p(r1, a2)}A${r1},${r1} 0 ${L} 0 ${p(r1, a1)}Z`
}

export function FeelingsPage({ ctx }: { ctx: Ctx }) {
  return <Page section="feelings" onBack={ctx.back}><Feelings ctx={ctx} /></Page>
}

/**
 * Eight core feelings; tapping one grows its slice into the whole circle, with its words from a little to a lot around it.
 * Also in Word Help. onWord is what tapping a word does; holding any slice always shows it big.
 */
export function Wheel({ onWord }: { onWord: (core: string, word: string) => void }) {
  const show = useContext(BigWord)
  const [sel, setSel] = useState(-1)
  const [k, setK] = useState(0)
  const raf = useRef(0)
  // Press and hold any slice to show its word big, as everywhere else; a hold doesn't also count as a tap.
  const holdT = useRef<number | undefined>(undefined)
  const held = useRef(false)
  const [holding, setHolding] = useState<string | null>(null)
  const hold = (text: string, tap: () => void) => ({
    onPointerDown: () => {
      held.current = false
      setHolding(text)
      holdT.current = window.setTimeout(() => { held.current = true; setHolding(null); navigator.vibrate?.(30); show(text) }, 500)
    },
    onPointerUp: () => { clearTimeout(holdT.current); setHolding(null) },
    onPointerLeave: () => { clearTimeout(holdT.current); setHolding(null) },
    onPointerCancel: () => { clearTimeout(holdT.current); setHolding(null) },
    onContextMenu: (e: Event) => e.preventDefault(),
    onClick: () => { if (!held.current) tap() },
  })
  const anim = (to: number, then?: () => void) => {
    cancelAnimationFrame(raf.current)
    const from = k, t0 = performance.now()
    const step = (t: number) => {
      const f = Math.min(1, (t - t0) / 450), v = from + (to - from) * f
      setK(v)
      if (f < 1) raf.current = requestAnimationFrame(step); else then?.()
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const open = (i: number) => { if (sel >= 0) return; setSel(i); anim(1) }
  const close = () => anim(0, () => setSel(-1))

  const e = k * k * (3 - 2 * k), st = (2 * Math.PI) / N
  const parts: preact.JSX.Element[] = []
  WHEEL.forEach((w, i) => {
    let a1 = i * st - Math.PI / 2, a2 = a1 + st
    const m = (a1 + a2) / 2
    if (sel >= 0 && i !== sel) { a1 = m - (st / 2) * (1 - e); a2 = m + (st / 2) * (1 - e); if (a2 - a1 < 0.01) return }
    if (i === sel) { a1 += (m - Math.PI - a1) * e; a2 += (m + Math.PI - a2) * e }
    const ri = i === sel ? 140 - 90 * e : 140
    const full = i === sel && e > 0.995
    parts.push(full
      ? <circle key={w.core} r={ri} fill={w.color} class={`fw-core${holding === w.core ? ' held' : ''}`} {...hold(w.core, close)} />
      : <path key={w.core} d={arc(0, ri, a1, a2)} fill={w.color} stroke={i === sel ? 'none' : '#fff'} stroke-width="3" class={`fw-core${holding === w.core ? ' held' : ''}`} {...hold(w.core, () => i === sel ? close() : open(i))} />)
    if (i !== sel && a2 - a1 > 0.5) {
      // Core names run along the slice, outward, so long ones fit.
      let deg = (m * 180) / Math.PI
      if (deg > 90 && deg < 270) deg += 180
      parts.push(<text key={w.core + 't'} x={92 * Math.cos(m)} y={92 * Math.sin(m)} class="fw-text" fill="#fff" transform={`rotate(${deg} ${92 * Math.cos(m)} ${92 * Math.sin(m)})`}>{w.core}</text>)
    }
    if (i === sel) {
      // Three rings, a little (inside) to a lot (outside); words run around the rings.
      const s = (a2 - a1) / w.cols.length
      const rings = [ri, ri + (146 - ri) / 3, ri + (2 * (146 - ri)) / 3, 146]
      w.cols.forEach((col, j) => {
        const b1 = a1 + j * s, b2 = b1 + s, mid = (b1 + b2) / 2
        col.forEach((x, q) => {
          const r1 = rings[q], r2 = rings[q + 1], rm = (r1 + r2) / 2
          parts.push(<path key={x} d={arc(r1, r2, b1, b2)} fill={w.color} opacity={[0.35, 0.65, 1][q]} stroke="#fff" stroke-width="1.5"
            class={`fw-core${holding === x ? ' held' : ''}`} {...hold(x, () => onWord(w.core, x))} />)
          if (e > 0.6) {
            const len = rm * (b2 - b1) - 6
            const fs = Math.min(11, len / (x.length * 0.56))
            let deg = (mid * 180) / Math.PI + 90
            if (deg > 90 && deg < 270) deg += 180
            parts.push(<text key={x + 't'} x={rm * Math.cos(mid)} y={rm * Math.sin(mid)} class="fw-text word" style={`font-size:${fs.toFixed(1)}px`}
              fill={q === 0 ? '#2c211d' : '#fff'} transform={`rotate(${deg} ${rm * Math.cos(mid)} ${rm * Math.sin(mid)})`}>{x}</text>)
          }
        })
      })
      parts.push(<text key="center" x="0" y="0" class="fw-text center" fill="#fff">{w.core}</text>)
    }
  })

  return (
    <>
      <svg class="wheel" viewBox="-150 -150 300 300" role="img" aria-label="Feelings wheel">{parts}</svg>
      {sel < 0 && <div class="fw-btns">{WHEEL.map((w, i) => <button key={w.core} class="sr-only" onClick={() => open(i)}>{w.core}</button>)}</div>}
      {sel >= 0 && <div class="fw-btns">{WHEEL[sel].cols.flat().map((x) => <button key={x} class="sr-only" onClick={() => onWord(WHEEL[sel].core, x)}>{x}</button>)}<button class="sr-only" onClick={close}>Back to all feelings</button></div>}
      {sel >= 0 && e > 0.9 && <div class="fw-scale"><span>a little</span><span>some</span><span>a lot</span></div>}
    </>
  )
}

/** Inside the page, so Show big and press-and-hold reach the page's big-word screen. */
function Feelings({ ctx }: { ctx: Ctx }) {
  const { r, set, go } = ctx
  // Feelings added on their own and feelings in events, together.
  const logs = feltLog(r)
  const today = dayOf(new Date().toISOString())
  const todays = logs.filter((x) => dayOf(x.at) === today)
  const [ago, setAgo] = useState(0)
  const now = new Date()
  const week = thisWeek(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 * ago))
  const older = logs.some((x) => dayOf(x.at) < week[0])
  const inWeek = logs.filter((x) => dayOf(x.at) >= week[0] && dayOf(x.at) <= week[6])
  const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase()
  const row = (x: (typeof logs)[number], when: string) => {
    const ev = x.ev && r.events.find((e) => e.id === x.ev)
    return (
      <div class="row" key={x.id}><Hold text={`I feel ${feelWord(x.key).toLowerCase()}`} class="row-main" onTap={ev ? () => go({ name: 'log', isNew: false, ev: structuredClone(ev) }) : undefined}>
        <span class="fw-dot" style={`background:${feelColor(x.key)}`} /><span class="row-name">{feelWord(x.key)}</span><span class="row-small">{when}</span>{ev && <span class="row-go" aria-hidden="true">›</span>}</Hold>
        {!ev && <button class="x" aria-label={`Remove ${feelWord(x.key)}`} onClick={() => set({ ...r, feelings: (r.feelings ?? []).filter((y) => y.id !== x.id) }, `${feelWord(x.key)} removed`)}>✕</button>}</div>
    )
  }
  return (
    <>
      <Wheel onWord={(core, word) => go({ name: 'feeling', core, word })} />
      {todays.length > 0 && <>
        <Bar>TODAY</Bar>
        <Stripes cols={1} blocks={todays.map((x) => [row(x, fmtTime(x.at))])} />
      </>}
      {logs.length > 0 && <>
        <Bar right={<span class="week-nav">
          <button class="bar-link" disabled={!older} aria-label="Week before" onClick={() => setAgo(ago + 1)}>‹</button>
          <button class="bar-link" disabled={!ago} aria-label="Week after" onClick={() => setAgo(ago - 1)}>›</button>
        </span>}>{ago ? `${short(week[0])} – ${short(week[6])}` : 'THIS WEEK'}</Bar>
        <div class="fw-week">{week.map((d, i) => (
          <div key={d} class="fw-day"><b>{DAY_LETTERS[i]}</b>
            {inWeek.filter((x) => dayOf(x.at) === d).slice(0, 6).map((x) => <span key={x.id} class="fw-dot" style={`background:${feelColor(x.key)}`} title={feelWord(x.key)} />)}
          </div>))}
        </div>
        {ago > 0 && <Stripes cols={1} blocks={week.map((d, i) => inWeek.filter((x) => dayOf(x.at) === d).map((x) => row(x, DAY_NAMES[i])))} />}
      </>}
    </>
  )
}

/** Builds the whole sentence: the feeling, then a tap adds what's causing it and what's needed. It can be reworded before showing. */
function SayPanel({ word, from, tools, onClose }: { word: string; from: Item[]; tools: Item[]; onClose: () => void }) {
  const show = useContext(BigWord)
  const [lines, setLines] = useState<string[]>([])
  const [own, setOwn] = useState<string | null>(null)
  const causes = [...new Set(from.filter((x) => x.kind === 'trigger').flatMap((x) => causeLines(x.name, x.sense)))]
  const needs = tools.map((x) => needLine(x.name))
  // Causes come before needs, whatever order they're tapped in.
  const text = own ?? sayIt(word, [...causes, ...needs].filter((x) => lines.includes(x)))
  const pick = (x: string) => (
    <label class="row check" key={x}>
      <input type="checkbox" checked={lines.includes(x)} onChange={() => { setOwn(null); setLines(lines.includes(x) ? lines.filter((y) => y !== x) : [...lines, x]) }} /><span>{x}</span>
    </label>
  )
  return (
    <Panel title="Say more" onClose={onClose}>
      <textarea class="field type-box" rows={5} value={text} aria-label="What to show" onInput={(e) => setOwn(e.currentTarget.value)} />
      <button class="btn-solid wide" disabled={!text.trim()} onClick={() => { show(text.trim()); onClose() }}>Show big</button>
      <div class="panel-list">
        {causes.length > 0 && <><Bar section="triggers">CAUSES</Bar><div class="plain">{causes.map(pick)}</div></>}
        {needs.length > 0 && <><Bar section="tools">I NEED</Bar><div class="plain">{needs.map(pick)}</div></>}
      </div>
    </Panel>
  )
}

/** One feeling word: show it big, log it, where it shows up in the body, the words close to it, and tools that help. */
export function FeelingPage({ ctx, core, word }: { ctx: Ctx; core: string; word: string }) {
  return <Page section="feelings" title={word} onBack={ctx.back} sub={word !== core && <div class="pg-sub">part of {core}</div>}><FeelingWord ctx={ctx} core={core} word={word} /></Page>
}

function FeelingWord({ ctx, core, word }: { ctx: Ctx; core: string; word: string }) {
  const { r, set, go } = ctx
  const show = useContext(BigWord)
  const key = feelKey(core, word)
  const note = r.feelingNotes?.[key] ?? {}
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(note.body ?? '')
  const [picking, setPicking] = useState<'bodyItems' | 'from' | 'tools' | null>(null)
  const [saying, setSaying] = useState(false)
  const save = (n: FeelingNote) => set({ ...r, feelingNotes: { ...r.feelingNotes, [key]: n } })
  const color = WHEEL.find((w) => w.core === core)?.color ?? SECTIONS.feelings.color
  const close = (wordCol(core, word) ?? []).filter((x) => x !== word)
  const itemsOf = (ids: string[] = []) => ids.map((id) => r.items.find((x) => x.id === id)).filter((x): x is Item => !!x)
  const tools = itemsOf(note.tools), from = itemsOf(note.from), signs = itemsOf(note.bodyItems)
  const canSay = tools.length > 0 || from.some((x) => x.kind === 'trigger')
  const evs = eventsFelt(r, key)
  const itemRow = (x: Item, small = '') => (
    <div class="row" key={x.id}><Hold text={x.name} class="row-main" onTap={() => openItem(ctx, x)}><span class="row-name">{x.name}</span><span class="row-small">{small}</span><span class="row-go" aria-hidden="true">›</span></Hold></div>
  )
  const lines = (note.body ?? '').split('\n').filter((x) => x.trim())
  return (
    <>
      <div class={`fw-actions${canSay ? ' four' : ''}`}>
        <button class="big-btn" onClick={() => show(`I feel ${word.toLowerCase()}`)}>Show big</button>
        {canSay && <button class="big-btn" onClick={() => setSaying(true)}>Say more</button>}
        <button class="big-btn" onClick={() => go({ name: 'log', isNew: true, ev: newEvent({ felt: [key] }) })}>Log it</button>
        <button class="big-btn" onClick={() => set({ ...r, feelings: [{ id: newId(), at: new Date().toISOString(), word, core }, ...(r.feelings ?? [])] }, `${word} added to today`)}>Add to today</button>
      </div>
      <Bar section="scan" right={<button class="bar-link" onClick={() => setPicking('bodyItems')}>Change</button>}>IN MY BODY</Bar>
      {(signs.length > 0 || (lines.length > 0 && !editing)) && <Stripes cols={1} blocks={[[
        ...signs.map((x) => itemRow(x, 'from Scan')),
        ...(editing ? [] : lines).map((x, i) => <div class="row" key={i}><Hold text={x} class="row-main" onTap={() => setEditing(true)}><span class="row-name">{x}</span></Hold></div>),
      ]]} />}
      {editing
        ? <>
          <textarea class="field fw-body" rows={4} value={body} autoFocus aria-label="Where I feel it, in my own words" onInput={(e) => setBody(e.currentTarget.value)} />
          <button class="plain-add" onClick={() => { save({ ...note, body: body.trim() }); setEditing(false) }}>Done</button>
        </>
        : <div class="add-pair">
          {!signs.length && <button class="plain-add" onClick={() => setPicking('bodyItems')}>+ From Scan</button>}
          {!lines.length && <button class="plain-add" onClick={() => setEditing(true)}>+ My own words</button>}
        </div>}
      <Bar section="triggers" right={<button class="bar-link" onClick={() => setPicking('from')}>Change</button>}>CAN COME FROM</Bar>
      {from.length
        ? <Stripes cols={1} blocks={[from.map((x) => itemRow(x, x.sense))]} />
        : <button class="plain-add" onClick={() => setPicking('from')}>+ Add</button>}
      <Bar section="tools" right={<button class="bar-link" onClick={() => setPicking('tools')}>Change</button>}>TOOLS THAT HELP</Bar>
      {tools.length
        ? <Stripes cols={1} blocks={[tools.map((x) => itemRow(x))]} />
        : <button class="plain-add" onClick={() => setPicking('tools')}>+ Tools</button>}
      <div style={`--c:${color}`}>
        {close.length > 0 && <>
          <Bar>CLOSE WORDS</Bar>
          <Stripes cols={1} blocks={[close.map((x) => <div class="row" key={x}><Hold text={x} class="row-main" onTap={() => go({ name: 'feeling', core, word: x })}><span class="row-name">{x}</span><span class="row-go" aria-hidden="true">›</span></Hold></div>)]} />
        </>}
      </div>
      {evs.length > 0 && <>
        <Bar section="events">EVENTS</Bar>
        <EventRows ctx={ctx} evs={evs.slice(0, 8)} />
      </>}
      {saying && <SayPanel word={word} from={from} tools={tools} onClose={() => setSaying(false)} />}
      {picking && <PickItems ctx={ctx} kind={picking === 'bodyItems' ? 'scan' : picking === 'from' ? 'trigger' : 'tool'}
        title={`${word} · ${picking === 'bodyItems' ? 'in my body' : picking === 'from' ? 'can come from' : 'tools'}`}
        only={picking === 'bodyItems' ? 'IN MY BODY' : undefined} senses={picking === 'from'} chosen={note[picking] ?? []}
        onToggle={(item, on, r2) => set(setFeel(r2 ?? r, key, item, on, picking))} onClose={() => setPicking(null)} />}
    </>
  )
}
