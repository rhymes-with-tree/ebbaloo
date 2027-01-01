import { Fragment } from 'preact'
import { useState } from 'preact/hooks'
import { newId } from '../model'
import { newEvent, splitList, type Ev } from './data'
import { Honey, STRIPE_SHADES, Tabs, sentence, tint, type Circle } from './circles'
import { SECTIONS } from './theme'
import { AddPanel, MANY, Bar, FootBtn, Hold, Page, Panel, Stripes } from './ui'
import {
  LEVELS, SCALES, activitiesOf, addActivity, affected, affectedDays, costsOf, dayLevels, dayOf, groupsOfLife, harderWith, hows,
  monthsOf, removeActivity, updateActivity, type Activity, type Cost, type Level, type LifeEntry,
} from './life'
import type { Ctx } from './pages'

const thisMonth = () => dayOf(new Date().toISOString()).slice(0, 7)
const monthName = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString(undefined, { month: 'long', ...(m.slice(0, 4) !== thisMonth().slice(0, 4) ? { year: 'numeric' } : {}) })

/** A level's dot: Fine is white with a ring, then darker browns up to Couldn't. */
export const levelClass = (l?: Level) => `lv lv-${l ?? 'none'}`

/** A level's own mark under the day, so it can be told apart without the shade: one dot, two dots, a cross. Fine has a ring and no mark. */
const MARK: Record<Level, string> = { fine: '', harder: '•', help: '••', couldnt: '✕' }
const LevelMark = ({ l }: { l?: Level }) => <em aria-hidden="true">{l ? MARK[l] : '?'}</em>

// ---------- Daily Life list ----------

/** Every activity under its group, with the days this month it got in the way. Footer Edit, Add, Log. */
export function LifeList({ ctx }: { ctx: Ctx }) {
  const { r, set, go, back } = ctx
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const acts = activitiesOf(r)
  const groups = groupsOfLife(r)
  const month = thisMonth()
  return (
    <Page section="life" onBack={back} sub={<p class="pg-sub">What was harder, and how often</p>}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn>
          <FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>Log</FootBtn></>}>
      {groups.map((g) => {
        const xs = acts.filter((a) => a.group === g)
        if (!xs.length) return null
        return (
          <Fragment key={g}>
            <Bar>{g}</Bar>
            {editing
              ? <div class="plain">{xs.map((a) => (
                <div class="row edit" key={a.id}>
                  <input class="edit-name" value={a.name} aria-label="Activity" onChange={(e) => set(updateActivity(r, a.id, (x) => ({ ...x, name: e.currentTarget.value.trim() || a.name })))} />
                  <select class="edit-group" value={a.group} aria-label="Group" onChange={(e) => set(updateActivity(r, a.id, (x) => ({ ...x, group: e.currentTarget.value })))}>
                    {groups.map((x) => <option key={x} value={x}>{sentence(x)}</option>)}
                  </select>
                  <button class="x" aria-label={`Delete ${a.name}`} onClick={() => set(removeActivity(r, a.id), `${a.name} deleted`)}>✕</button>
                </div>
              ))}</div>
              : <Stripes cols={1} blocks={xs.map((a) => {
                const n = affectedDays(r.events, a.id, month)
                return [
                  <div class="row" key={a.id}>
                    <Hold text={a.name} onTap={() => go({ name: 'activity', id: a.id })} class="row-main">
                      <span class="row-name">{a.name}</span>
                      {n > 0 && <span class="row-small">harder {n} {n === 1 ? 'day' : 'days'} this month</span>}
                      <span class="row-go" aria-hidden="true">›</span>
                    </Hold>
                  </div>,
                ]
              })} />}
          </Fragment>
        )
      })}
      {adding && <AddPanel placeholder={MANY} title="Add an activity" groups={groups} onClose={() => setAdding(false)}
        onAdd={(name, group) => { set(splitList(name).reduce((acc, n) => addActivity(acc, n, group)[0], r)); setAdding(false) }} />}
    </Page>
  )
}

// ---------- One activity ----------

/** Month of dots (hardest level each day), how I get it done, what it costs me, and the patterns it gets harder with. */
export function ActivityPage({ ctx, id }: { ctx: Ctx; id: string }) {
  const { r, set, go, back } = ctx
  const a = activitiesOf(r).find((x) => x.id === id)
  const [month, setMonth] = useState(thisMonth)
  const [editing, setEditing] = useState(false)
  const [addingCost, setAddingCost] = useState(false)
  if (!a) return <Page section="life" title="Deleted" onBack={back} />
  const months = monthsOf(r.events, a.id)
  const levels = dayLevels(r.events, a.id)
  const ways = hows(r.events, a.id, month)
  const pats = harderWith(r.events, a.id, month).map((x) => ({ ...x, p: r.pats.find((p) => p.id === x.pat) })).filter((x) => x.p)
  const costs = costsOf(a)
  const setCosts = (next: Cost[]) => set(updateActivity(r, a.id, (x) => ({ ...x, costs: next })))

  // Monday first, so the weeks line up.
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const lead = (first.getDay() + 6) % 7
  const count = new Date(y, m, 0).getDate()
  const today = dayOf(new Date().toISOString())
  return (
    <Page section="life" title={a.name} onBack={back}
      sub={<select class="quiet-select" value={month} aria-label="Month" onChange={(e) => setMonth(e.currentTarget.value)}>
        {months.map((x) => <option key={x} value={x}>{monthName(x)}</option>)}
      </select>}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>
          <FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent({ life: [{ id: a.id }] }) })}>Log {a.name}</FootBtn></>}>
      <div class="life-cal" role="group" aria-label={`${a.name}, ${monthName(month)}`}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span class="life-wd" key={i}>{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`
          const v = levels.get(day)
          const label = `${i + 1}: ${v ? LEVELS.find((l) => l.value === v.level)?.label ?? 'logged' : day > today ? 'not yet' : 'nothing logged'}`
          return v
            ? <button key={day} class={levelClass(v.level)} aria-label={label} onClick={() => go({ name: 'log', isNew: false, ev: structuredClone(v.ev) })}>{i + 1}<LevelMark l={v.level} /></button>
            : <span key={day} class={`lv lv-empty${day === today ? ' today' : ''}`} aria-label={label}>{i + 1}</span>
        })}
      </div>
      <div class="life-legend" aria-hidden="true">{LEVELS.map((l) => <span key={l.value}><i class={levelClass(l.value)}><LevelMark l={l.value} /></i>{l.value === 'help' ? 'Help' : l.label}</span>)}</div>

      <Bar>HOW I GET IT DONE</Bar>
      {ways.length
        ? <Stripes cols={1} blocks={ways.map((w) => [<div class="row" key={w.text}><Hold text={w.text} class="row-main"><span class="row-name">{w.text}</span><span class="row-small">{w.n} {w.n === 1 ? 'time' : 'times'}</span></Hold></div>])} />
        : <div class="plain"><div class="row life-none">Nothing logged in {monthName(month)}</div></div>}

      <Bar right={editing && <button class="bar-link" onClick={() => setAddingCost(true)}>+ Add</button>}>WHAT IT COSTS ME</Bar>
      <Stripes cols={1} blocks={costs.map((c) => [
        <div class="row log-row" key={c.id}>
          {editing
            ? <input class="edit-name" value={c.name} aria-label="Cost" onChange={(e) => setCosts(costs.map((x) => x.id === c.id ? { ...x, name: e.currentTarget.value.trim() || c.name } : x))} />
            : <Hold text={c.name} class="row-main"><span class="row-name">{c.name}</span></Hold>}
          <span class="row-pick">
            <select class={`quiet-select${c.value ? '' : ' unset'}`} value={c.value ?? ''} aria-label={c.name}
              onChange={(e) => setCosts(costs.map((x) => x.id === c.id ? { ...x, value: e.currentTarget.value || undefined } : x))}>
              <option value="">How much?</option>
              {SCALES[c.scale].map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </span>
          {editing && <button class="x" aria-label={`Remove ${c.name}`} onClick={() => setCosts(costs.filter((x) => x.id !== c.id))}>✕</button>}
        </div>,
      ])} />

      {pats.length > 0 && <>
        <Bar section="patterns">GETS HARDER WITH</Bar>
        <Stripes cols={1} blocks={pats.map(({ p, days }) => [
          <div class="row" key={p!.id} style={`--c:${SECTIONS.patterns.color}`}>
            <Hold text={p!.name} onTap={() => go({ name: 'pat', id: p!.id })} class="row-main">
              <span class="row-name">{p!.name}</span><span class="row-small">{days} {days === 1 ? 'day' : 'days'}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>,
        ])} />
      </>}

      <div class="item-end">
        <button class="plain-delete" onClick={() => { set(removeActivity(r, a.id), `${a.name} deleted`); back() }}>Delete</button>
      </div>
      {addingCost && <CostPanel onClose={() => setAddingCost(false)}
        onAdd={(names, scale) => { setCosts([...costs, ...names.map((name) => ({ id: newId(), name, scale }))]); setAddingCost(false) }} />}
    </Page>
  )
}

function CostPanel({ onAdd, onClose }: { onAdd: (names: string[], scale: Cost['scale']) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [scale, setScale] = useState<Cost['scale']>('amount')
  return (
    <Panel title="Add a cost" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd(splitList(name), scale) }}>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder={MANY} autoFocus aria-label="Name" />
        <label class="panel-label sub-pick">Measured in
          <select class="quiet-select inline" value={scale} onChange={(e) => setScale(e.currentTarget.value as Cost['scale'])}>
            <option value="amount">A little, Some, A lot</option>
            <option value="time">Time</option>
          </select>
        </label>
        <button class="btn-solid wide" disabled={!name.trim()}>Add</button>
      </form>
    </Panel>
  )
}

// ---------- In each log ----------

/** The log's Daily life part: one row per activity, its level in a dropdown, and how I managed in small text under it. */
export function LifePart({ ctx, e, setE }: { ctx: Ctx; e: Ev; setE: (f: (cur: Ev) => Ev) => void }) {
  const { r, set } = ctx
  const [picking, setPicking] = useState(false)
  const acts = activitiesOf(r)
  const life = e.life ?? []
  const change = (id: string, f: (x: LifeEntry) => LifeEntry | null) => setE((cur) => ({
    ...cur, life: (cur.life ?? []).flatMap((x) => (x.id === id ? (f(x) ? [f(x)!] : []) : [x])),
  }))
  const toggle = (id: string, on: boolean) => setE((cur) => ({
    ...cur, life: on ? [...(cur.life ?? []), { id }] : (cur.life ?? []).filter((x) => x.id !== id),
  }))
  return (
    <>
      <Bar section="life" right={<button class="bar-link" aria-label="Add: daily life" onClick={() => setPicking(true)}>+ Add</button>}>DAILY LIFE</Bar>
      <div class="plain">
        {life.map((x) => {
          const name = acts.find((a) => a.id === x.id)?.name ?? 'Deleted'
          return (
            <div class="row log-row life-row" key={x.id} style={`--c:${SECTIONS.life.color}`}>
              <div class="row-stack">
                <Hold text={name} class="row-main"><span class="row-name">{name}</span></Hold>
                {affected(x.level) && <input class="life-how" value={x.how ?? ''} placeholder={x.level === 'couldnt' ? 'Instead?' : 'How?'} aria-label={`How I managed: ${name}`}
                  onInput={(ev) => { const v = ev.currentTarget.value; change(x.id, (y) => ({ ...y, how: v || undefined })) }} />}
              </div>
              <span class="row-pick">
                <select class={`quiet-select${x.level ? '' : ' unset'}`} value={x.level ?? ''} aria-label={`How was ${name}?`}
                  onChange={(ev) => { const v = (ev.currentTarget.value || undefined) as Level | undefined; change(x.id, (y) => ({ ...y, level: v })) }}>
                  <option value="">How was it?</option>
                  {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </span>
              <button class="x" aria-label={`Remove ${name}`} onClick={() => toggle(x.id, false)}>✕</button>
            </div>
          )
        })}
      </div>
      {picking && <PickActivities ctx={ctx} chosen={life.map((x) => x.id)} onClose={() => setPicking(false)}
        onToggle={(id, on, r2) => { if (r2) set(r2); toggle(id, on) }} />}
    </>
  )
}

/** Activities as circles, a tab per group, like the log's other pickers. A new one can be added at the bottom. */
function PickActivities({ ctx, chosen, onToggle, onClose }: {
  ctx: Ctx; chosen: string[]; onToggle: (id: string, on: boolean, r2?: typeof ctx.r) => void; onClose: () => void
}) {
  const { r } = ctx
  const groups = groupsOfLife(r).filter((g) => activitiesOf(r).some((a) => a.group === g))
  const color = SECTIONS.life.color
  const [open, setOpen] = useState(groups[0] ?? '')
  const [name, setName] = useState('')
  const tab = groups.includes(open) ? open : groups[0]
  const circle = (a: Activity): Circle => {
    const on = chosen.includes(a.id)
    return { text: a.name, bg: tint(color, STRIPE_SHADES[groups.indexOf(tab) % 3] + 10), on, tap: () => onToggle(a.id, !on) }
  }
  return (
    <Panel title="Daily Life" onClose={onClose}>
      {groups.length > 1 && <Tabs label="Daily Life" open={tab} onOpen={setOpen} tabs={groups.map((g) => ({ id: g, name: sentence(g), color }))} />}
      {tab && <div class="circles-page" style={`--c:${color}`}>
        <Honey label={sentence(tab)} circles={activitiesOf(r).filter((a) => a.group === tab).map(circle)} />
      </div>}
      <form class="inline-add" onSubmit={(ev) => {
        ev.preventDefault()
        if (!name.trim()) return
        let r2 = r
        const ids: string[] = []
        for (const n of splitList(name)) { const [next, a] = addActivity(r2, n, tab ?? groupsOfLife(r)[0]); r2 = next; ids.push(a.id) }
        for (const id of ids) onToggle(id, true, r2)
        setName('')
      }}>
        <input class="field" value={name} onInput={(ev) => setName(ev.currentTarget.value)} placeholder="New activity; another" aria-label="New activity" />
        <button class="btn-solid" disabled={!name.trim()}>Add</button>
      </form>
    </Panel>
  )
}
