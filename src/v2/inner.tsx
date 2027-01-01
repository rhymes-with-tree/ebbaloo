import { JournalRows } from './journalPages'
import { Fragment } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import {
  DAY_LETTERS, DAY_NAMES, PRACTICE_GROUPS, VALUE_CARDS, WHEEL, dayOf, thisWeek, weekday, wordCol,
  type Exercise, type FeelingNote, type MyValue, type Practice, type Sort, type Values,
} from './extras'
import { eventsFelt, feelColor, feelKey, feelOf, feelWord, feltLog, newEvent, setFeel, splitList, setValueFeel, dropLinked, type Item, type Redesign } from './data'
import { keepTyped, typedIn, useTyped } from './typed'
import { FeelDot, FeelPanel, openFeel } from './feel'
import { CANT_TELL, MEANING, iFeel, newWord } from './meanings'
import { CycleTag, EventRows, ForPats, PickItems, openItem, type Ctx } from './pages'
import { causeLines, needLine, sayIt } from './say'
import { SECTIONS } from './theme'
import { AddPanel, MANY, Bar, BigWord, FootBtn, Hold, Page, Panel, Stripes, fmtTime, EmptyStart } from './ui'

const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

// ---------- Values ----------

const valuesOf = (c: Ctx): Values => c.r.values ?? { sort: {}, mine: [] }

/** My values: a bar per value with what it looks like and a small step. */
export function ValuesPage({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const v = valuesOf(ctx)
  const [open, setOpen] = useState<string | null>(null)
  const [feeling, setFeeling] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const feelFor = v.mine.find((x) => x.name === feeling)
  const save = (next: Values, undo?: string) => set({ ...r, values: next }, undo)
  const cur = v.mine.find((x) => x.name === open)
  return (
    <Page section="values" title="My values" onBack={back}
      footer={<><FootBtn onClick={() => go({ name: 'valueSort' })}>Sort</FootBtn>{v.mine.length > 0 && <FootBtn onClick={() => go({ name: 'bullseye' })}>Bullseye</FootBtn>}<FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {!v.mine.length && <EmptyStart onClick={() => go({ name: 'valueSort' })}>Sort my values</EmptyStart>}
      {v.mine.map((m) => {
        const rank = (v.five ?? []).indexOf(m.name) + 1
        return (
        <Fragment key={m.name}>
          <Bar onClick={() => setOpen(m.name)} right={<span class="bar-small">Edit</span>}>{rank ? `${rank} · ` : ''}{m.name.toUpperCase()}</Bar>
          <Stripes cols={1} blocks={[
            m.why ? [<div class="row value-line" key="w"><Hold text={m.why} class="row-main"><span class="row-name"><small>Why it matters:</small> {m.why}</span></Hold></div>] : [],
            [<div class="row value-line" key="l"><Hold text={m.looks || m.name} class="row-main"><span class="row-name"><small>Looks like:</small> {m.looks}</span></Hold></div>],
            m.now ? [<div class="row value-line" key="n"><Hold text={m.now} class="row-main"><span class="row-name"><small>Living it now:</small> {m.now}</span></Hold></div>] : [],
            [<div class="row value-line" key="s"><Hold text={m.step || m.name} class="row-main"><span class="row-name"><small>Small step:</small> {m.step}</span></Hold></div>],
            [<div class="value-line value-feels" key="f"><small>Feelings:</small>
              {(m.feelings ?? []).map((k) => <Hold key={k} text={feelWord(k)} class="value-feel" onTap={() => openFeel(ctx, k)}><FeelDot k={k} />{feelWord(k)}</Hold>)}
              <button class="link" aria-label={`Feelings for ${m.name}`} onClick={() => setFeeling(m.name)}>{m.feelings?.length ? 'Change' : '+ Add'}</button></div>],
          ]} />
        </Fragment>
        )
      })}
      {feelFor && <FeelPanel title={`${feelFor.name} · feelings`} r={r} chosen={feelFor.feelings ?? []} onClose={() => setFeeling(null)}
        onToggle={(k, on) => set(setValueFeel(r, feelFor.name, k, on))} />}
      {cur && <ValuePanel key={cur.name} r={r} value={cur} onClose={() => setOpen(null)}
        onSave={(x) => { save({ ...v, mine: v.mine.map((y) => y.name === cur.name ? x : y) }); setOpen(null) }}
        onRemove={() => { save({ ...v, mine: v.mine.filter((y) => y.name !== cur.name), sort: { ...v.sort, [cur.name]: 'some' } }, `${cur.name} removed`); setOpen(null) }} />}
      {adding && <AddPanel placeholder={MANY} title="Add a value" onClose={() => setAdding(false)} onAdd={(typed) => {
        const fresh = splitList(typed).filter((name) => !v.mine.some((x) => x.name.toLowerCase() === name.toLowerCase()))
        if (fresh.length) save({ ...v, mine: [...v.mine, ...fresh.map((name) => ({ name }))], sort: { ...v.sort, ...Object.fromEntries(fresh.map((name) => [name, 'very' as const])) } })
        setAdding(false)
      }} />}
    </Page>
  )
}

function ValuePanel({ r, value, onSave, onRemove, onClose }: { r: Redesign; value: MyValue; onSave: (v: MyValue) => void; onRemove: () => void; onClose: () => void }) {
  const [why, setWhy, whyDone] = useTyped(r, `value:${value.name}:why`, value.why ?? '')
  const [looks, setLooks, looksDone] = useTyped(r, `value:${value.name}:looks`, value.looks ?? '')
  const [now, setNow, nowDone] = useTyped(r, `value:${value.name}:now`, value.now ?? '')
  const [step, setStep, stepDone] = useTyped(r, `value:${value.name}:step`, value.step ?? '')
  const done = () => { whyDone(); looksDone(); nowDone(); stepDone() }
  return (
    <Panel title={value.name} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); done(); onSave({ ...value, why: why.trim() || undefined, looks: looks.trim() || undefined, now: now.trim() || undefined, step: step.trim() || undefined }) }}>
        <div class="panel-label">Why it matters</div>
        <input class="field" value={why} onInput={(e) => setWhy(e.currentTarget.value)} aria-label="Why it matters" />
        <div class="panel-label">Looks like</div>
        <input class="field" value={looks} onInput={(e) => setLooks(e.currentTarget.value)} aria-label="Looks like" />
        <div class="panel-label">How I'm living it now</div>
        <input class="field" value={now} onInput={(e) => setNow(e.currentTarget.value)} aria-label="How I'm living it now" />
        <div class="panel-label">Small step</div>
        <input class="field" value={step} onInput={(e) => setStep(e.currentTarget.value)} aria-label="Small step" />
        <button class="btn-solid wide">Save</button>
        <button type="button" class="plain-delete" onClick={() => { done(); onRemove() }}>Remove</button>
      </form>
    </Panel>
  )
}

type SortStep = 'sort' | 'review' | 'ten' | 'five' | 'why'
const STEP_NO: Record<SortStep, string> = { sort: '1', review: '1', ten: '2', five: '3', why: '4' }
const STEP_NAME: Partial<Record<SortStep, string>> = { sort: 'Sort', review: 'Review' }
const PILES: [Sort, string][] = [['very', 'Very important'], ['some', 'Somewhat'], ['not', 'Not for me']]

/** Every card: the built-in values, then my own (any sorted or kept name that isn't built in). */
export const valueDeck = (v: Values): [string, string][] => {
  const known = new Set(VALUE_CARDS.map(([n]) => n))
  const own = [...new Set([...Object.keys(v.sort), ...v.mine.map((m) => m.name)])].filter((n) => !known.has(n))
  return [...VALUE_CARDS, ...own.map((n): [string, string] => [n, ''])]
}

/** A value with anything written on it (or placed on the bullseye) is kept in My values. */
const hasNotes = (m: MyValue) => !!(m.why || m.looks || m.now || m.step || m.feelings?.length || m.x !== undefined)

/** After step 3: My values is the top five in order, then any other value I'd written on. */
export const mineAfterFive = (v: Values, five: string[]): MyValue[] => [
  ...five.map((n) => v.mine.find((m) => m.name === n) ?? { name: n }),
  ...v.mine.filter((m) => !five.includes(m.name) && hasNotes(m)),
]

/** The card on top of the deck. Swipe right for Very, left for Not for me, up for Somewhat. */
function SwipeCard({ name, meaning, onPick, fly }: { name: string; meaning: string; onPick: (k: Sort) => void; fly: Sort | null }) {
  const [d, setD] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [gone, setGone] = useState<Sort | null>(null)
  const toward = (x: number, y: number): Sort | null => x > 90 ? 'very' : x < -90 ? 'not' : y < -80 ? 'some' : null
  const go = (k: Sort) => { setGone(k); window.setTimeout(() => onPick(k), 180) }
  useEffect(() => { if (fly && !gone) go(fly) }, [fly])
  const out = gone ?? null
  const tx = out === 'very' ? 500 : out === 'not' ? -500 : d?.x ?? 0
  const ty = out === 'some' ? -600 : d?.y ?? 0
  const near = d ? toward(d.x, d.y) : null
  return (
    <div class="swipe-area">
      <div class={`swipe-hint up${near === 'some' ? ' on' : ''}`}>↑ Somewhat</div>
      <div class={`swipe-hint left${near === 'not' ? ' on' : ''}`}>← Not for me</div>
      <div class={`swipe-hint right${near === 'very' ? ' on' : ''}`}>Very →</div>
      <div class={`swipe-card${d ? ' dragging' : ''}`} style={`transform: translate(${tx}px, ${ty}px) rotate(${tx / 18}deg)`}
        onPointerDown={(e) => { if (gone) return; start.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (start.current) setD({ x: e.clientX - start.current.x, y: e.clientY - start.current.y }) }}
        onPointerUp={() => {
          const k = d ? toward(d.x, d.y) : null
          start.current = null
          setD(null)
          if (k) go(k)
        }}
        onPointerCancel={() => { start.current = null; setD(null) }}>
        <Hold text={name} class="value-card"><span>{name}</span>{meaning && <small>{meaning}</small>}</Hold>
      </div>
    </div>
  )
}

/** Four steps: sort every card, pick ten, put five in order, then say why each matters. */
export function ValueSort({ ctx }: { ctx: Ctx }) {
  const { r, set, back, go } = ctx
  const v = valuesOf(ctx)
  const deck = valueDeck(v)
  const left = deck.filter(([n]) => !v.sort[n])
  const pile = (k: Sort) => deck.map(([n]) => n).filter((n) => v.sort[n] === k)
  const very = pile('very')
  // reasons half typed when the app locked: back to where they were being typed
  const [half] = useState(() => { try { return (v.five ?? []).indexOf(Object.keys(JSON.parse(typedIn(r, 'why') ?? '{}'))[0]) } catch { return -1 } })
  const [step, setStep] = useState<SortStep>(half >= 0 ? 'why' : left.length ? 'sort' : 'review')
  const [undo, setUndo] = useState<string[]>([])
  const [fly, setFly] = useState<Sort | null>(null)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Sort[]>(['very'])
  const [ten, setTen] = useState<string[]>(() => {
    const kept = (v.ten ?? []).filter((n) => very.includes(n))
    return kept.length ? kept : very.length <= 10 ? very : []
  })
  const tenNow = ten.filter((n) => very.includes(n))
  const [five, setFiveNow] = useState<string[]>(() => (v.picking ?? v.five ?? []).filter((n) => tenNow.includes(n)))
  const [at, setAt] = useState(Math.max(0, half))
  /** Reasons typed for the value that's showing, by value name. Kept through a lock, like any half-written box. */
  const [drafts, setDraftsNow] = useState<Record<string, Partial<MyValue>>>(() => { try { return JSON.parse(typedIn(r, 'why') ?? '{}') } catch { return {} } })
  const setDrafts = (d: Record<string, Partial<MyValue>>) => { setDraftsNow(d); keepTyped('why', JSON.stringify(d)) }
  const save = (next: Partial<Values>, msg?: string) => set({ ...r, values: { ...v, ...next } }, msg)
  // Each tick and move is saved as it's made, so stopping halfway loses nothing.
  const pickTen = (next: string[]) => { setTen(next); save({ ten: next }) }
  const setFive = (next: string[]) => { setFiveNow(next); save({ picking: next }) }
  const toStep = (s: SortStep) => { setStep(s); window.scrollTo(0, 0) }

  const card = left[0]
  const pick = (k: Sort) => {
    save({ sort: { ...v.sort, [card[0]]: k } })
    setUndo([...undo, card[0]])
    setFly(null)
  }
  const unpick = () => {
    const n = undo[undo.length - 1]
    const { [n]: _, ...sort } = v.sort
    save({ sort })
    setUndo(undo.slice(0, -1))
  }
  const sub = (extra?: string) => <div class="pg-sub">Step {STEP_NO[step]} of 4<br />{extra ?? STEP_NAME[step]}</div>
  const addPanel = adding && <AddPanel placeholder={MANY} title="Add my own value" onClose={() => setAdding(false)} onAdd={(typed) => {
    const names = splitList(typed).map((name) => deck.find(([n]) => n.toLowerCase() === name.toLowerCase())?.[0] ?? name)
    save({ sort: { ...v.sort, ...Object.fromEntries(names.map((n) => [n, 'very' as const])) } })
    setAdding(false)
  }} />

  if (step === 'sort') {
    const sorted = deck.length - left.length
    return (
      <Page section="values" title="Values sort" onBack={back} sub={sub()}
        footer={<><FootBtn onClick={() => setAdding(true)}>Add my own</FootBtn>{card ? <FootBtn onClick={() => toStep('review')}>Review</FootBtn> : <FootBtn solid onClick={() => toStep('ten')}>Next: pick ten</FootBtn>}</>}>
        {card ? <>
          <SwipeCard key={card[0]} name={card[0]} meaning={card[1]} onPick={pick} fly={fly} />
          <div class="swipe-btns">
            <button class="big-btn" onClick={() => setFly('not')}>Not</button>
            <button class="big-btn" onClick={() => setFly('some')}>Somewhat</button>
            <button class="big-btn" onClick={() => setFly('very')}>Very</button>
          </div>
          <div class="value-count">Card {sorted + 1} of {deck.length}<br />{very.length} very important</div>
          {undo.length > 0 && <button class="link value-undo" onClick={unpick}>↶ Undo</button>}
        </> : <>
          <div class="value-card done"><span>All sorted!</span><small>{very.length} very important</small></div>
          <div class="value-btns"><button class="big-btn solid" onClick={() => toStep('ten')}>Next: pick my top ten</button></div>
          <button class="link value-undo" onClick={() => toStep('review')}>Check my piles first</button>
          {undo.length > 0 && <button class="link value-undo" onClick={unpick}>↶ Undo</button>}
        </>}
        {addPanel}
      </Page>
    )
  }

  if (step === 'review') return (
    <Page section="values" title="Values sort" onBack={back} sub={sub()}
      footer={<><FootBtn onClick={() => left.length ? toStep('sort') : back()}>Back</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn><FootBtn solid onClick={() => toStep('ten')}>Next: pick ten</FootBtn></>}>
      {left.length > 0 && <button class="link value-left" onClick={() => toStep('sort')}>{left.length} left to sort · Keep sorting</button>}
      {PILES.map(([k, label]) => {
        const names = pile(k)
        const isOpen = open.includes(k)
        return (
          <Fragment key={k}>
            <Bar open={isOpen} onClick={() => setOpen(isOpen ? open.filter((x) => x !== k) : [...open, k])} right={<span class="bar-small">{names.length} <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span></span>}>{label.toUpperCase()}</Bar>
            {isOpen && <Stripes cols={1} blocks={names.map((n) => [
              <div class="row" key={n}>
                <Hold text={n} class="row-main"><span class="row-name">{n}</span></Hold>
                <span class="row-pick">
                  <select class="quiet-select" value={k} aria-label={`Pile for ${n}`} onChange={(e) => save({ sort: { ...v.sort, [n]: e.currentTarget.value as Sort } })}>
                    {PILES.map(([p, l]) => <option key={p} value={p}>{p === 'very' ? 'Very' : l}</option>)}
                  </select>
                </span>
              </div>,
            ])} />}
          </Fragment>
        )
      })}
      <button class="plain-delete value-restart" onClick={() => {
        save({ sort: {}, ten: undefined, five: undefined, picking: undefined }, 'Sort started over')
        setUndo([]); setTen([]); setFiveNow([]); toStep('sort')
      }}>Start over</button>
      {addPanel}
    </Page>
  )

  if (step === 'ten') {
    const full = tenNow.length >= 10
    return (
      <Page section="values" title="My top ten" onBack={back} sub={sub(`${tenNow.length} of 10 picked`)}
        footer={<><FootBtn onClick={() => toStep('review')}>Back</FootBtn><FootBtn onClick={() => {
          if (!tenNow.length) return
          const next = five.filter((n) => tenNow.includes(n)).length ? five.filter((n) => tenNow.includes(n)) : tenNow.length <= 5 ? tenNow : []
          setFiveNow(next)
          save({ ten: tenNow, picking: next })
          toStep('five')
        }} solid disabled={!tenNow.length}>Next: top five</FootBtn></>}>
        {!very.length ? <div class="value-count">Nothing in Very important yet.</div> : (
          <div class="plain">
            {very.map((n) => {
              const on = tenNow.includes(n)
              return <label class={`row check${!on && full ? ' off' : ''}`} key={n}>
                <input type="checkbox" checked={on} disabled={!on && full} onChange={() => pickTen(on ? tenNow.filter((x) => x !== n) : [...tenNow, n])} />
                <span>{n}</span>
              </label>
            })}
          </div>
        )}
      </Page>
    )
  }

  if (step === 'five') return (
    <Page section="values" title="My top five" onBack={back} sub={sub(five.length < 5 && tenNow.length > five.length ? `Pick ${Math.min(5, tenNow.length) - five.length} more` : 'Drag to order')}
      footer={<><FootBtn onClick={() => toStep('ten')}>Back</FootBtn><FootBtn onClick={() => {
        if (!five.length) return
        save({ five, picking: undefined, mine: mineAfterFive(v, five) }, 'My values updated')
        setAt(0)
        toStep('why')
      }} solid disabled={!five.length}>Next: why</FootBtn></>}>
      <RankList items={five} onChange={setFive} />
      {tenNow.length > five.length && <>
        <Bar>{five.length ? `THE OTHER ${tenNow.length - five.length}` : 'PICK FIVE'}</Bar>
        <div class="plain">
          {tenNow.filter((n) => !five.includes(n)).map((n) => (
            <label class={`row check${five.length >= 5 ? ' off' : ''}`} key={n}>
              <input type="checkbox" checked={false} disabled={five.length >= 5} onChange={() => setFive([...five, n])} />
              <span>{n}</span>
            </label>
          ))}
        </div>
      </>}
    </Page>
  )

  // step === 'why'
  const names = v.five ?? five
  const n = names[at]
  const m = { ...(v.mine.find((x) => x.name === n) ?? { name: n }), ...drafts[n] }
  const edit = (k: 'why' | 'looks' | 'now' | 'step', val: string) => setDrafts({ ...drafts, [n]: { ...drafts[n], [k]: val } })
  const keep = () => {
    const x: MyValue = { ...m, why: m.why?.trim() || undefined, looks: m.looks?.trim() || undefined, now: m.now?.trim() || undefined, step: m.step?.trim() || undefined }
    const { [n]: _, ...left } = drafts
    setDraftsNow(left)
    keepTyped('why', Object.keys(left).length ? JSON.stringify(left) : null)
    save({ mine: v.mine.some((y) => y.name === n) ? v.mine.map((y) => y.name === n ? x : y) : [...v.mine, x] })
  }
  const last = at === names.length - 1
  const field = (k: 'why' | 'looks' | 'now' | 'step', label: string) => <>
    <div class="panel-label">{label}</div>
    <input class="field" value={m[k] ?? ''} onInput={(e) => edit(k, e.currentTarget.value)} aria-label={label} />
  </>
  return (
    <Page section="values" title="My top five" onBack={back} sub={sub(`Value ${at + 1} of ${names.length}`)}
      footer={<><FootBtn onClick={() => { keep(); if (at) setAt(at - 1); else toStep('five') }}>Back</FootBtn>
        <FootBtn solid onClick={() => { keep(); if (last) go({ name: 'values' }); else { setAt(at + 1); window.scrollTo(0, 0) } }}>{last ? 'Done' : 'Next value'}</FootBtn></>}>
      <Bar>{at + 1} · {n.toUpperCase()}</Bar>
      <div class="why-form">
        {field('why', 'Why it matters')}
        {field('looks', 'Looks like')}
        {field('now', "How I'm living it now")}
        {field('step', 'Small step')}
      </div>
    </Page>
  )
}

/** The top five, numbered. Drag a row by its grip to move it; ✕ puts it back with the others. */
function RankList({ items, onChange }: { items: string[]; onChange: (x: string[]) => void }) {
  const list = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const move = (e: PointerEvent) => {
    if (!dragging || !list.current) return
    const rows = [...list.current.children] as HTMLElement[]
    const to = rows.findIndex((el) => { const b = el.getBoundingClientRect(); return e.clientY < b.top + b.height / 2 })
    const from = items.indexOf(dragging)
    const target = to === -1 ? items.length - 1 : to > from ? to - 1 : to
    if (target === from) return
    const next = items.filter((x) => x !== dragging)
    next.splice(target, 0, dragging)
    onChange(next)
  }
  return (
    <div class="plain rank-list" ref={list}>
      {items.map((n, i) => (
        <div class={`row rank-row${i % 2 === 0 ? ' on' : ''}${dragging === n ? ' dragging' : ''}`} key={n}>
          <span class="rank-num">{i + 1}</span>
          <Hold text={n} class="row-main"><span class="row-name">{n}</span></Hold>
          <button class="x" aria-label={`Take ${n} out of the top five`} onClick={() => onChange(items.filter((x) => x !== n))}>✕</button>
          <span class="rank-grip" aria-label={`Drag ${n}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(n) }}
            onPointerMove={move} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}>⋮⋮</span>
        </div>
      ))}
    </div>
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
          // a slip of the finger can be put back
          set({ ...r, values: { ...v, mine: v.mine.map((m) => m.name === drag.name ? { ...m, x: drag.x, y: drag.y } : m) } }, `${drag.name} moved`)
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

// ---------- My Practice ----------

/** The seven days of the week some weeks ago, Monday first. */
const weekAgo = (ago: number, now = new Date()) => thisWeek(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 * ago))
const shortDay = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase()

/** The bar with ‹ › for going back a week at a time, on My Practice and Feelings. */
function WeekNav({ week, ago, setAgo, older }: { week: string[]; ago: number; setAgo: (n: number) => void; older: boolean }) {
  return (
    <Bar right={<span class="week-nav">
      <button class="bar-link" disabled={!older} aria-label="Week before" onClick={() => setAgo(ago + 1)}>‹</button>
      <button class="bar-link" disabled={!ago} aria-label="Week after" onClick={() => setAgo(ago - 1)}>›</button>
    </span>}>{ago ? `${shortDay(week[0])} – ${shortDay(week[6])}` : 'THIS WEEK'}</Bar>
  )
}

const practiceOf = (c: Ctx): Practice => c.r.practice ?? { exs: [], done: {} }

/** A week's days to tap. Today has a ring; days that haven't come yet can't be marked done. */
function DayDots({ p, ex, week, save }: { p: Practice; ex: Exercise; week: string[]; save: (p: Practice) => void }) {
  const today = thisWeek()[weekday()]
  return (
    <span class="day-dots">
      {week.map((day, i) => {
        const on = (p.done[day] ?? []).includes(ex.id)
        const later = day > today && !on
        return <button key={day} class={`day-dot${on ? ' on' : ''}${ex.days.includes(i) ? '' : ' off'}${day === today ? ' today' : ''}`} disabled={later} aria-label={`${DAY_NAMES[i]}${day === today ? ', today' : ''}${on ? ', done' : later ? ', not yet' : ''}`} aria-pressed={on}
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
  const [ago, setAgo] = useState(0)
  const week = weekAgo(ago)
  // Last week can always be opened, to fix a missed mark; before that, as far back as anything was marked.
  const older = ago < 1 || Object.entries(p.done).some(([d, ids]) => d < week[0] && ids.length > 0)
  return (
    <Page section="practice" onBack={back}
      footer={<><FootBtn onClick={() => go({ name: 'practiceToday' })}>Today</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {!p.exs.length && <EmptyStart onClick={() => setAdding(true)}>Add an exercise</EmptyStart>}
      {p.exs.length > 0 && <WeekNav week={week} ago={ago} setAgo={setAgo} older={older} />}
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
                <DayDots p={p} ex={ex} week={week} save={save} />
              </div>,
            ])} />
          </Fragment>
        )
      })}
      {adding && <AddPanel placeholder={MANY} title="Add an exercise" groups={groups} onClose={() => setAdding(false)} onAdd={(typed, group) => {
        const exs: Exercise[] = splitList(typed).map((name) => ({ id: newId(), name, group, how: [], days: [0, 1, 2, 3, 4, 5, 6] }))
        save({ ...p, exs: [...p.exs, ...exs] })
        setAdding(false)
        // one new exercise opens its page to fill in; several stay on the list
        if (exs.length === 1) go({ name: 'exercise', id: exs[0].id })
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
  const [editing, setEditing] = useState(!!ex && ((!ex.how.length && !ex.summary && !ex.notes) || typedIn(r, `ex:${id}`) !== undefined))
  if (!ex) return <Page section="practice" onBack={back} />
  const today = thisWeek()[weekday()]
  const doneToday = (p.done[today] ?? []).includes(ex.id)
  const save = (x: Exercise) => set({ ...r, practice: { ...p, exs: p.exs.map((y) => y.id === id ? x : y) } })
  if (editing) return <ExerciseEdit r={r} ex={ex} onBack={() => { keepTyped(`ex:${id}`, null); back() }} onDone={(x) => { keepTyped(`ex:${id}`, null); save(x); setEditing(false) }}
    onDelete={() => { keepTyped(`ex:${id}`, null); set(dropLinked({ ...r, practice: { ...p, exs: p.exs.filter((y) => y.id !== id) } }, { name: 'exercise', id }), `${ex.name} deleted`); back() }} />
  return (
    <Page section="practice" title={ex.name} onBack={back}
      sub={ex.summary ? <div class="pg-sub">{ex.summary}</div> : undefined}
      footer={<><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>
        <FootBtn onClick={() => set({ ...r, practice: { ...p, done: { ...p.done, [today]: doneToday ? p.done[today].filter((y) => y !== id) : [...(p.done[today] ?? []), id] } } })}>{doneToday ? '✓ Done today' : 'Done today'}</FootBtn></>}>
      {ex.skill && <button class="btn-solid sk-open" onClick={() => ctx.go({ name: 'skill', id: ex.skill! })}>Open {ex.name} ›</button>}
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

function ExerciseEdit({ r, ex, onDone, onDelete, onBack }: { r: Redesign; ex: Exercise; onDone: (x: Exercise) => void; onDelete: () => void; onBack: () => void }) {
  const key = `ex:${ex.id}`
  const [x, setXNow] = useState<Exercise>(() => { try { return { ...ex, ...JSON.parse(typedIn(r, key) ?? '{}').x } } catch { return ex } })
  const [how, setHowNow] = useState<string>(() => { try { return JSON.parse(typedIn(r, key) ?? '{}').how ?? ex.how.join('\n') } catch { return ex.how.join('\n') } })
  const setX = (y: Exercise) => { setXNow(y); keepTyped(key, JSON.stringify({ x: y, how })) }
  const setHow = (h: string) => { setHowNow(h); keepTyped(key, JSON.stringify({ x, how: h })) }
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

/** Circle sizes and places below are in a square this wide, scaled to the screen. */
const BOX = 346

interface Circle { text: string; x: number; y: number; r: number; size: number; color: string; mix?: number; main?: boolean; tap: () => void; label?: string }

/** One round word, dark on a light tint of its color; the core feeling once opened (main) is white on a deep one. Long words get smaller letters so they stay inside; a tap opens it, a hold shows it big. */
function WheelCircle({ text, x, y, r, size, color, mix, main, tap, say }: Circle & { say?: (word: string) => string }) {
  const longest = Math.max(...text.split(' ').map((w) => w.length))
  const fs = Math.min(size, (2 * r - 12) / (longest * 0.59))
  const pc = (v: number) => `${((v / BOX) * 100).toFixed(2)}%`
  return (
    <Hold text={say ? say(text) : text} class="fw-circle" onTap={tap}
      style={`left:${pc(BOX / 2 + x - r)};top:${pc(BOX / 2 + y - r)};width:${pc(2 * r)};height:${pc(2 * r)};font-size:${((fs / BOX) * 100).toFixed(2)}cqw;`
        + `background:color-mix(in srgb, ${color} ${main ? 74 : mix}%, ${main ? '#000' : '#fff'});color:${main ? '#fff' : '#2c211d'}`}>{text}</Hold>
  )
}

/**
 * The Feelings Wheel as circles, every word upright: eight core feelings, then the one tapped in the middle with six
 * words around it, then that word from a little to a lot. Tapping the core feeling goes back a step. Also in Word Help.
 * onWord is what tapping a word at the end does. With onSpin, the middle spins the circles round to the word it
 * returns, and shows what that word means.
 */
/** Where the wheel is open to: which core feeling, and which of its columns. -1 for none. */
export interface WheelPlace { sel?: number; col?: number }

export function Wheel({ onWord, onSpin, say, place }: { /** Kept with the page, so Back from a word finds the wheel where it was. */ place?: WheelPlace; onWord: (core: string, word: string) => void; onSpin?: () => string; /** What press and hold shows big for a word, when it's more than the word. */ say?: (word: string) => string }) {
  const [sel, setSel] = useState(place?.sel ?? -1)
  const [col, setCol] = useState(place?.col ?? -1)
  if (place) { place.sel = sel; place.col = col }
  const [turn, setTurn] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [learned, setLearned] = useState<string | null>(null)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const spin = () => {
    if (!onSpin || spinning) return
    const key = onSpin()
    const i = WHEEL.findIndex((x) => x.core === feelOf(key).core)
    const land = () => { setTurn(0); setSpinning(false); setCol(-1); setSel(i); setLearned(key) }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { land(); return }
    setLearned(null); setSel(-1); setCol(-1); setSpinning(true)
    // Three times round, slowing down, until the word's core feeling is at the top.
    const end = 3 + (WHEEL.length - i) / WHEEL.length, t0 = performance.now(), ms = 2200
    const step = (t: number) => {
      const f = Math.min(1, Math.max(0, t - t0) / ms)
      setTurn(end * (1 - (1 - f) ** 3))
      if (t - t0 < ms + 350) raf.current = requestAnimationFrame(step); else land()
    }
    raf.current = requestAnimationFrame(step)
  }
  const ring = (i: number, n: number, d: number) => {
    const a = (i / n + turn) * 2 * Math.PI - Math.PI / 2
    return { x: d * Math.cos(a), y: d * Math.sin(a) }
  }
  const w = WHEEL[sel]
  // The core feeling and the word keep their keys from step to step, so they glide to their new places.
  const circles: Circle[] = w && learned
    ? [{ text: w.core, x: -122, y: -122, r: 44, size: 22, color: w.color, main: true, tap: () => setLearned(null) }]
    : !w
    ? WHEEL.map((c, i) => ({ text: c.core, ...ring(i, WHEEL.length, 125), r: 46, size: 17.5, color: c.color, mix: 60, tap: () => setSel(i) }))
    : col < 0
      ? [
        { text: w.core, x: 0, y: 0, r: 54, size: 26, color: w.color, main: true, tap: () => setSel(-1) },
        ...w.cols.map((c, i) => ({ text: c[1], ...ring(i, w.cols.length, 114), r: 55, size: 18, color: w.color, mix: 42, tap: () => setCol(i) })),
      ]
      : [
        { text: w.core, x: -112, y: -100, r: 44, size: 22, color: w.color, main: true, tap: () => setCol(-1) },
        ...w.cols[col].map((x, q) => ({
          text: x, ...[{ x: -120, y: 34, r: 48, size: 20 }, { x: -14, y: 14, r: 55, size: 22 }, { x: 107, y: -28, r: 63, size: 27 }][q],
          color: w.color, mix: [22, 45, 70][q], label: ['a little', 'some', 'a lot'][q], tap: () => onWord(w.core, x),
        })),
      ]
  return (
    <div class="wheel" role="group" aria-label="Feelings wheel">
      <div class={`fw-box${spinning ? ' spinning' : ''}`}>
        {!w && (onSpin
          ? <button class="fw-mid fw-spin" disabled={spinning} onClick={spin}>Spin</button>
          : <span class="fw-mid" aria-hidden="true">I feel</span>)}
        {w && learned && <>
          <Hold key={learned} text={feelWord(learned)} class="fw-circle fw-learn" onTap={() => onWord(w.core, feelWord(learned))}
            style={`background:color-mix(in srgb, ${w.color} 45%, #fff);color:#2c211d`}>
            <b>{feelWord(learned)}</b><span>{MEANING[feelWord(learned)]}</span>
          </Hold>
          <button class="fw-again" onClick={spin}>Spin again</button>
        </>}
        {circles.map((c) => <WheelCircle key={c.text} {...c} say={say} />)}
        {circles.map((c) => c.label && (
          <span key={c.label} class="fw-label" style={`left:${((BOX / 2 + c.x) / BOX) * 100}%;top:${((BOX / 2 + c.y + c.r + 4) / BOX) * 100}%`}>{c.label}</span>
        ))}
      </div>
      {/* Knowing "angry" can be as far as it gets, and that's enough. */}
      {w && !learned && !spinning && <button class="just-core" onClick={() => onWord(w.core, w.core)}>Just {w.core}</button>}
    </div>
  )
}

export function FeelingsPage({ ctx, place }: { ctx: Ctx; place?: WheelPlace }) {
  return <Page section="feelings" onBack={ctx.back}><Feelings ctx={ctx} place={place} /></Page>
}

/** Inside the page, so Show big and press-and-hold reach the page's big-word screen. */
function Feelings({ ctx, place }: { ctx: Ctx; place?: WheelPlace }) {
  const { r, set, go } = ctx
  // Feelings added on their own and feelings in events, together.
  const logs = feltLog(r)
  const today = dayOf(new Date().toISOString())
  const todays = logs.filter((x) => dayOf(x.at) === today)
  const [ago, setAgo] = useState(0)
  const week = weekAgo(ago)
  const older = logs.some((x) => dayOf(x.at) < week[0])
  const inWeek = logs.filter((x) => dayOf(x.at) >= week[0] && dayOf(x.at) <= week[6])
  const row = (x: (typeof logs)[number], when: string) => {
    const ev = x.ev && r.events.find((e) => e.id === x.ev)
    return (
      <div class="row" key={x.id}><Hold text={iFeel(x.key)} class="row-main" onTap={ev ? () => go({ name: 'log', isNew: false, ev: structuredClone(ev) }) : x.entry ? () => go({ name: 'entry', id: x.entry! }) : undefined}>
        <span class="fw-dot" style={`background:${feelColor(x.key)}`} /><span class="row-name">{feelWord(x.key)}</span><span class="row-small">{x.entry ? `Journal, ${when}` : when}</span>{(ev || x.entry) && <span class="row-go" aria-hidden="true">›</span>}</Hold>
        {!ev && !x.entry && <button class="x" aria-label={`Remove ${feelWord(x.key)}`} onClick={() => set({ ...r, feelings: (r.feelings ?? []).filter((y) => y.id !== x.id) }, `${feelWord(x.key)} removed`)}>✕</button>}</div>
    )
  }
  return (
    <>
      <Wheel onWord={(core, word) => go({ name: 'feeling', core, word })} onSpin={() => { const { key, spun } = newWord(r); set({ ...r, spun }); return key }} place={place} />
      <button class="plain-add wheel-unsure" onClick={() => set({ ...r, feelings: [{ id: newId(), at: new Date().toISOString(), word: feelWord(CANT_TELL), core: feelOf(CANT_TELL).core }, ...(r.feelings ?? [])] }, "Can't tell yet added to today")}>Can't tell yet</button>
      {todays.length > 0 && <>
        <Bar>TODAY</Bar>
        <Stripes cols={1} blocks={todays.map((x) => [row(x, fmtTime(x.at))])} />
      </>}
      {logs.length > 0 && <>
        <WeekNav week={week} ago={ago} setAgo={setAgo} older={older} />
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

/** On a feeling: which of My values go with it, with a box to add a value. */
function ValuePick({ ctx, k, onClose }: { ctx: Ctx; k: string; onClose: () => void }) {
  const { r, set } = ctx
  const [name, setName] = useState('')
  const v = valuesOf(ctx)
  const add = (e: Event) => {
    e.preventDefault()
    let r2 = r
    for (const n of splitList(name)) {
      const cur = valuesOf({ ...ctx, r: r2 })
      const have = cur.mine.find((x) => x.name.toLowerCase() === n.toLowerCase())
      if (!have) r2 = { ...r2, values: { ...cur, sort: { ...cur.sort, [n]: 'very' as Sort }, mine: [...cur.mine, { name: n }] } }
      r2 = setValueFeel(r2, have?.name ?? n, k, true)
    }
    if (r2 === r) return
    set(r2)
    setName('')
  }
  return (
    <Panel title={`${feelWord(k)} · values`} onClose={onClose}>
      <form class="inline-add" onSubmit={add}>
        <input class="field" value={name} placeholder="New value; another" aria-label="New value" onInput={(e) => setName(e.currentTarget.value)} />
        <button class="btn-solid" disabled={!name.trim()}>Add</button>
      </form>
      <div class="panel-list"><div class="plain">
        {v.mine.map((m) => {
          const on = !!m.feelings?.includes(k)
          return <label class="row check" key={m.name}><input type="checkbox" checked={on} onChange={() => set(setValueFeel(r, m.name, k, !on))} /><span>{m.name}</span></label>
        })}
      </div></div>
    </Panel>
  )
}

/** One feeling word: show it big, log it, where it shows up in the body, the words close to it, and tools that help. */
export function FeelingPage({ ctx, core, word }: { ctx: Ctx; core: string; word: string }) {
  return <Page section="feelings" title={word} onBack={ctx.back} sub={<>{word !== core && feelKey(core, word) !== CANT_TELL && <div class="pg-sub">part of {core}</div>}{MEANING[word] && <div class="pg-sub meaning">{MEANING[word]}</div>}<CycleTag ctx={ctx} thing={`f:${feelKey(core, word)}`} /></>}><FeelingWord ctx={ctx} core={core} word={word} /></Page>
}

function FeelingWord({ ctx, core, word }: { ctx: Ctx; core: string; word: string }) {
  const { r, set, go } = ctx
  const show = useContext(BigWord)
  const key = feelKey(core, word)
  const note = r.feelingNotes?.[key] ?? {}
  const [body, setBody, bodyDone, bodyWas] = useTyped(r, `feel:${key}`, note.body ?? '')
  const [editing, setEditing] = useState(bodyWas)
  const [picking, setPicking] = useState<'bodyItems' | 'from' | 'tools' | null>(null)
  const [valuing, setValuing] = useState(false)
  const values = (r.values?.mine ?? []).filter((m) => m.feelings?.includes(key))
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
        <button class="big-btn" onClick={() => show(iFeel(key))}>Show big</button>
        {canSay && <button class="big-btn" onClick={() => setSaying(true)}>Say more</button>}
        <button class="big-btn" onClick={() => go({ name: 'log', isNew: true, ev: newEvent({ felt: [key] }) })}>Log it</button>
        <button class="big-btn" onClick={() => set({ ...r, feelings: [{ id: newId(), at: new Date().toISOString(), word, core }, ...(r.feelings ?? [])] }, `${word} added to today`)}>Add to today</button>
      </div>
      <Bar section="scan" right={<button class="bar-link" aria-label="Change: in my body" onClick={() => setPicking('bodyItems')}>Change</button>}>IN MY BODY</Bar>
      {(signs.length > 0 || (lines.length > 0 && !editing)) && <Stripes cols={1} blocks={[[
        ...signs.map((x) => itemRow(x, 'from Scan')),
        ...(editing ? [] : lines).map((x, i) => <div class="row" key={i}><Hold text={x} class="row-main" onTap={() => setEditing(true)}><span class="row-name">{x}</span></Hold></div>),
      ]]} />}
      {editing
        ? <>
          <textarea class="field fw-body" rows={4} value={body} autoFocus aria-label="Where I feel it, in my own words" onInput={(e) => setBody(e.currentTarget.value)} />
          <button class="plain-add" onClick={() => { bodyDone(); save({ ...note, body: body.trim() }); setEditing(false) }}>Done</button>
        </>
        : <div class="add-pair">
          {!signs.length && <button class="plain-add" onClick={() => setPicking('bodyItems')}>+ From Scan</button>}
          {!lines.length && <button class="plain-add" onClick={() => setEditing(true)}>+ My own words</button>}
        </div>}
      <Bar section="triggers" right={<button class="bar-link" aria-label="Change: can come from" onClick={() => setPicking('from')}>Change</button>}>CAN COME FROM</Bar>
      {from.length
        ? <Stripes cols={1} blocks={[from.map((x) => itemRow(x, x.sense))]} />
        : <button class="plain-add" onClick={() => setPicking('from')}>+ Add</button>}
      <Bar section="tools" right={<button class="bar-link" aria-label="Change: tools that help" onClick={() => setPicking('tools')}>Change</button>}>TOOLS THAT HELP</Bar>
      {tools.length
        ? <Stripes cols={1} blocks={[tools.map((x) => itemRow(x))]} />
        : <button class="plain-add" onClick={() => setPicking('tools')}>+ Tools</button>}
      <Bar section="values" right={<button class="bar-link" aria-label="Change: values" onClick={() => setValuing(true)}>Change</button>}>VALUES</Bar>
      {values.length
        ? <Stripes cols={1} blocks={[values.map((m) => <div class="row" key={m.name}><Hold text={m.name} class="row-main" onTap={() => go({ name: 'values' })}><span class="row-name">{m.name}</span><span class="row-go" aria-hidden="true">›</span></Hold></div>)]} />
        : <button class="plain-add" onClick={() => setValuing(true)}>+ Value</button>}
      <div style={`--c:${color}`}>
        {close.length > 0 && <>
          <Bar>CLOSE WORDS</Bar>
          <Stripes cols={1} blocks={[close.map((x) => <div class="row" key={x}><Hold text={x} class="row-main" onTap={() => go({ name: 'feeling', core, word: x })}><span class="row-name">{x}</span><span class="row-go" aria-hidden="true">›</span></Hold></div>)]} />
        </>}
      </div>
      {evs.length > 0 && <>
        <Bar section="events">EVENTS</Bar>
        <EventRows ctx={ctx} evs={evs.slice(0, 8)} dated />
      </>}
      <JournalRows ctx={ctx} tag={{ kind: 'feel', id: key }} />
      {valuing && <ValuePick ctx={ctx} k={key} onClose={() => setValuing(false)} />}
      {saying && <SayPanel word={word} from={from} tools={tools} onClose={() => setSaying(false)} />}
      {picking && <PickItems ctx={ctx} kind={picking === 'bodyItems' ? 'scan' : picking === 'from' ? 'trigger' : 'tool'}
        title={`${word} · ${picking === 'bodyItems' ? 'in my body' : picking === 'from' ? 'can come from' : 'tools'}`}
        only={picking === 'bodyItems' ? 'IN MY BODY' : undefined} senses={picking === 'from'} chosen={note[picking] ?? []}
        onToggle={(items, on, r2) => set(items.reduce((acc, it) => setFeel(acc, key, it, on, picking), r2 ?? r))} onClose={() => setPicking(null)} />}
    </>
  )
}
