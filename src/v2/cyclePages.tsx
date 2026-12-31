import { useState } from 'preact/hooks'
import { newEvent } from './data'
import {
  AFTER, BEFORE, FLOWS, around, bleedOn, spotting, cycleInfo, cyclePat, dayNum, dayOf, numDay, runs, setBleed, thingName, today, when,
  type Around, type Flow, type ThingKey,
} from './cycle'
import { openFeel } from './feel'
import { openItem, type Ctx } from './pages'
import { Bar, FootBtn, Hold, Page } from './ui'

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const short = (n: number) => new Date(n * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

export function openThing(ctx: Ctx, key: ThingKey) {
  const id = key.slice(2)
  if (key[0] === 'f') openFeel(ctx, id)
  else if (key[0] === 'p') ctx.go({ name: 'pat', id })
  else ctx.go({ name: 'item', id })
}

/** "Jan 22 to Feb 7", or one day when every gap has been the same. */
const range = (n: { from: number; to: number }) => (n.from === n.to ? short(n.from) : `${short(n.from)} to ${short(n.to)}`)

/** "Last started Dec 3 · day 23 · next around Dec 29 to Jan 2" under the Period page's title. */
export function CycleSub({ ctx }: { ctx: Ctx }) {
  const c = cycleInfo(ctx.r)
  const last = c?.runs[c.runs.length - 1]
  if (!c || !last) return <p class="pg-sub">Mark a day you bleed to start</p>
  return <p class="pg-sub">Last started {short(last.start)} · day {c.today - last.start + 1}{c.next && (c.today <= c.next.to ? ` · next around ${range(c.next)}` : ' · later than usual')}</p>
}

/** Log (for Period), and Bleeding today with how heavy once it's marked. */
export function CycleFoot({ ctx }: { ctx: Ctx }) {
  const { r, set, go } = ctx
  const p = cyclePat(r)
  const day = today()
  const mark = bleedOn(r, day)
  const spot = spotting(mark)
  const on = mark && !spot ? mark : undefined
  return <>
    <FootBtn tight log onClick={() => go({ name: 'log', isNew: true, ev: newEvent(p ? { pat: p.id } : {}) })}>Log</FootBtn>
    <FootBtn tight solid={!mark} onClick={() => set(setBleed(r, day, !on), on ? 'Today unmarked' : undefined)}>{on ? '✓ Bleeding today' : 'Bleeding today'}</FootBtn>
    {!on && <FootBtn tight onClick={() => set(setBleed(r, day, !spot, 'spotting'), spot ? 'Today unmarked' : undefined)}>{spot ? '✓ Spotting' : 'Spotting'}</FootBtn>}
    {on && <select class="foot-flow" aria-label="How heavy" value={on.flow ?? ''} onChange={(e) => set(setBleed(r, day, true, (e.currentTarget.value || undefined) as Flow | undefined))}>
      <option value="">How heavy ▾</option>
      {FLOWS.map((f) => <option key={f} value={f}>{sentence(f)}</option>)}
    </select>}
  </>
}

/** AROUND BLEEDING on the Period page: each thing that keeps coming, when, and how many times. */
export function AroundRows({ ctx }: { ctx: Ctx }) {
  const list = around(ctx.r)
  return <>
    <Bar section="cycle" right={<button class="bar-link" onClick={() => ctx.go({ name: 'cycleChart' })}>Chart ›</button>}>AROUND BLEEDING</Bar>
    <div class="plain">
      {list.map((a) => (
        <div class="row" key={a.key}>
          <Hold text={thingName(ctx.r, a.key)} onTap={() => openThing(ctx, a.key)} class="row-main">
            <span class="row-name">{thingName(ctx.r, a.key)}</span>
            <span class="row-small">{a.often ? <>{when(a.lo, a.hi)}<br />{a.n} of {a.of} times</> : `Came up ${a.n} of ${a.of} times`}</span>
            <span class="row-go" aria-hidden="true">›</span>
          </Hold>
        </div>
      ))}
      {!list.length && <p class="cy-wait">Shows up after bleeding is marked two times while you're logging</p>}
    </div>
  </>
}

/** BLEEDING on the Period page: each time, newest first, with a way to the calendar. */
export function BleedRows({ ctx }: { ctx: Ctx }) {
  const all = runs(ctx.r.bleed)
  const rs = all.slice(-6).reverse()
  const gap = (x: (typeof all)[number]) => { const i = all.indexOf(x); return i ? x.start - all[i - 1].start : 0 }
  return <>
    <Bar section="events" right={<button class="bar-link" onClick={() => ctx.go({ name: 'cycleCal' })}>Calendar ›</button>}>BLEEDING</Bar>
    <div class="plain">
      {rs.map((x) => (
        <div class="row" key={x.start}>
          <button class="row-main hold" onClick={() => ctx.go({ name: 'cycleCal', month: numDay(x.start).slice(0, 7) })}>
            <span class="row-name">{x.end > x.start ? `${short(x.start)} - ${short(x.end)}` : short(x.start)}</span>
            <span class="row-small">{days(x.end - x.start + 1)}{gap(x) > 0 && <><br />{days(gap(x))} after the one before</>}</span>
            <span class="row-go" aria-hidden="true">›</span>
          </button>
        </div>
      ))}
      {!rs.length && <button class="plain-add" onClick={() => ctx.go({ name: 'cycleCal' })}>+ Mark days on the calendar</button>}
    </div>
  </>
}

/** Days around bleeding across the top, things down the side, darker where it came up more of the times. */
export function CycleChart({ ctx }: { ctx: Ctx }) {
  const [last, setLast] = useState(6)
  const list = around(ctx.r, last)
  const cols = Array.from({ length: BEFORE + AFTER + 1 }, (_, i) => i - BEFORE)
  const head = (o: number) => (o === 0 ? '1' : o < 0 ? ((-o - 1) % 3 === 0 ? String(-o) : '') : o % 2 === 0 ? String(o + 1) : '')
  return (
    <Page section="cycle" onBack={ctx.back} footer={<CycleFoot ctx={ctx} />}
      sub={<select class="quiet-select" value={last} aria-label="How many times" onChange={(e) => setLast(Number(e.currentTarget.value))}>
        {[3, 6, 12, 99].map((n) => <option key={n} value={n}>{n === 99 ? 'Every time' : `Last ${n} times`} ▾</option>)}
      </select>}>
      <Bar right={<span class="cy-after">BLEEDING · AFTER</span>}>BEFORE</Bar>
      <div class="cy-grid" style={`grid-template-columns:96px repeat(${cols.length},1fr)`} role="table" aria-label="Days around bleeding">
        <span />
        {cols.map((o) => <span key={o} class={`cy-h${o === 0 ? ' one' : ''}`}>{head(o)}</span>)}
        {list.map((a) => <ChartRow key={a.key} ctx={ctx} a={a} />)}
      </div>
      {!list.length && <p class="cy-wait">Shows up after bleeding is marked two times while you're logging</p>}
    </Page>
  )
}

function ChartRow({ ctx, a }: { ctx: Ctx; a: Around }) {
  const name = thingName(ctx.r, a.key)
  return <>
    <button class={`cy-lab${a.key[0] === 'p' ? ' pat' : ''}`} onClick={() => openThing(ctx, a.key)}>{name}</button>
    {a.heat.map((h, i) => (
      <i key={i} class={`cy-cell${i === BEFORE ? ' one' : ''}`} style={`--h:${h ? Math.round(18 + h * 82) : 7}%`}
        title={`${name}: ${Math.round(h * a.of)} of ${a.of} times`} />
    ))}
  </>
}

/** A month: bleeding days filled in (tap a day to mark or unmark it), when it's likely next, and what usually comes first. */
export function CycleCalendar({ ctx, month }: { ctx: Ctx; month?: string }) {
  const { r, set } = ctx
  const now = today()
  const [ym, setYm] = useState(month ?? now.slice(0, 7))
  const c = cycleInfo(r)
  const p = cyclePat(r)
  const [y, m] = ym.split('-').map(Number)
  const first = dayNum(`${ym}-01`)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const logged = new Set(r.events.map((e) => dayNum(dayOf(e.at))))
  const guess = c?.next && c.next.day > c.today ? c.next : null
  const shift = (d: number) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); setYm(t.toISOString().slice(0, 7)) }
  const title = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const soon = guess ? around(r).filter((a) => a.often).filter((a) => a.lo < 0 || a.hi < 0 || guess.day - c!.today <= BEFORE).slice(0, 6) : []
  const tools = (p?.tools ?? []).map((i) => r.items.find((x) => x.id === i)).filter((x) => !!x)
  return (
    <Page section="cycle" onBack={ctx.back} footer={<CycleFoot ctx={ctx} />}
      sub={<div class="cy-month"><button class="cy-nav" aria-label="Last month" onClick={() => shift(-1)}>‹</button><span>{title}</span>
        <button class="cy-nav" aria-label="Next month" onClick={() => shift(1)}>›</button></div>}>
      <div class="cy-cal">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <b key={i}>{d}</b>)}
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const n = first + i
          const day = numDay(n)
          const b = bleedOn(r, day)
          const spot = spotting(b)
          const light = b && b.flow === 'light'
          const due = guess && n >= guess.day && n < guess.day + guess.length
          const future = n > (c?.today ?? dayNum(now))
          return (
            <button key={day} class={`cy-day${b ? (spot ? ' spot' : light ? ' lt' : ' red') : ''}${due && !b ? ' guess' : ''}${day === now ? ' now' : ''}`} disabled={future}
              aria-label={`${short(n)}${b ? (spot ? ', spotting' : ', bleeding') : ''}${due ? ', likely' : ''}`} aria-pressed={!!b}
              // Each tap goes bleeding, then spotting, then nothing.
              onClick={() => set(!b ? setBleed(r, day, true) : !spot ? setBleed(r, day, true, 'spotting') : setBleed(r, day, false),
                !b ? `${short(n)} bleeding` : !spot ? `${short(n)} spotting` : `${short(n)} unmarked`)}>
              {i + 1}{logged.has(n) && <em aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <div class="cy-key"><span><i class="red" />Bleeding</span><span><i class="spot" />Spotting</span><span>Tap a day to change it</span></div>
      {guess && <>
        <Bar section="cycle">COMING UP</Bar>
        <div class="plain">
          <div class="row"><span class="row-main"><span class="row-name">Bleeding</span>
            <span class="row-small">around {range(guess)}<br />most likely in {days(guess.day - c!.today)}</span></span></div>
          {soon.map((a) => (
            <div class="row" key={a.key}>
              <Hold text={thingName(r, a.key)} onTap={() => openThing(ctx, a.key)} class="row-main">
                <span class="row-name">{thingName(r, a.key)}</span>
                <span class="row-small">{a.hi < 0 ? <>usually {when(a.lo, a.hi)}</> : when(a.lo, a.hi)}</span>
                <span class="row-go" aria-hidden="true">›</span>
              </Hold>
            </div>
          ))}
        </div>
        {tools.length > 0 && <>
          <Bar section="tools">GET READY</Bar>
          <div class="plain">{tools.map((x) => (
            <div class="row" key={x!.id}>
              <Hold text={x!.name} onTap={() => openItem(ctx, x!)} class="row-main">
                <span class="row-name">{x!.name}</span><span class="row-go" aria-hidden="true">›</span>
              </Hold>
            </div>
          ))}</div>
        </>}
      </>}
    </Page>
  )
}
