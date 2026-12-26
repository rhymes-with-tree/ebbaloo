import { useState } from 'preact/hooks'
import { splitList, type Item } from './data'
import {
  AMOUNTS, SUPPORTS, STARTER_GROUPS, addTools, copyList, counts, groupFor, groupName, groupsIn, renameGroup, howMany, nameOf, packsOf, starterList, toolsLeft, unpackAll,
  type Amount, type PackItem, type PackList,
} from './packing'
import type { Ctx } from './pages'
import { SECTIONS } from './theme'
import { AddPanel, Bar, FootBtn, Hold, Page, Panel, Stripes } from './ui'
import { newId } from '../model'

const sentence = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bi\b/g, 'I')
const DAYS = Array.from({ length: 30 }, (_, i) => i + 1)

/** A list's row: its name, then how far along (or how many things). */
function ListRow({ ctx, l }: { ctx: Ctx; l: PackList }) {
  const c = counts(l)
  return (
    <div class="row" key={l.id}>
      <button class="row-main" onClick={() => ctx.go({ name: 'pack', id: l.id })}>
        <span class="row-name">{l.name}</span>
        <span class="row-small">{c.packed ? `${c.packed} of ${c.all} packed` : `${c.all} things`}</span>
        <span class="row-go" aria-hidden="true">›</span>
      </button>
    </div>
  )
}

/** New list: a name, and what to start with (the usual things, a copy, or nothing). Opens the new list. */
function NewList({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const { r, set, go } = ctx
  const ls = packsOf(r)
  const [from, setFrom] = useState('usual')
  return (
    <AddPanel title="New packing list" placeholder="Trip, Overnight, Hospital bag" onClose={onClose}
      extra={<label class="panel-label sub-pick">Start with
        <select class="quiet-select inline" value={from} onChange={(e) => setFrom(e.currentTarget.value)}>
          <option value="usual">The usual things</option>
          {ls.map((l) => <option key={l.id} value={l.id}>A copy of {l.name}</option>)}
          <option value="none">Nothing</option>
        </select>
      </label>}
      onAdd={(name) => {
        const copy = ls.find((l) => l.id === from)
        const made = copy ? copyList(copy, name) : from === 'none' ? { id: newId(), name, days: 3, items: [] } : starterList(name)
        set({ ...r, packing: [...ls, made] })
        onClose()
        go({ name: 'pack', id: made.id })
      }} />
  )
}

/** On Routines: a PACKING bar with each list right under it (one tap opens it), then + New list. */
export function PackingRows({ ctx }: { ctx: Ctx }) {
  const [adding, setAdding] = useState(false)
  return (
    <div class="pack-link">
      <Bar>PACKING</Bar>
      <Stripes cols={1} blocks={[[
        ...packsOf(ctx.r).map((l) => <ListRow key={l.id} ctx={ctx} l={l} />),
        <div class="row" key="+"><button class="row-main" onClick={() => setAdding(true)}><span class="row-name pack-more">+ New list</span></button></div>,
      ]]} />
      {adding && <NewList ctx={ctx} onClose={() => setAdding(false)} />}
    </div>
  )
}

/** Every packing list, one row each (kept for anything that still opens it; Routines shows the lists itself). */
export function Packing({ ctx }: { ctx: Ctx }) {
  const [adding, setAdding] = useState(false)
  return (
    <Page section="routines" title="Packing" onBack={ctx.back} footer={<FootBtn onClick={() => setAdding(true)}>Add</FootBtn>}>
      <Stripes cols={1} blocks={[packsOf(ctx.r).map((l) => <ListRow key={l.id} ctx={ctx} l={l} />)]} />
      {adding && <NewList ctx={ctx} onClose={() => setAdding(false)} />}
    </Page>
  )
}

/** One packing list: how many days on top, groups under bars, tap a thing to pack it. Ticks stay until Start over. */
export function PackPage({ ctx, id }: { ctx: Ctx; id: string }) {
  const { r, set, back } = ctx
  const ls = packsOf(r)
  const l = ls.find((x) => x.id === id)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [picking, setPicking] = useState(false)
  if (!l) return <Page section="routines" title="Packing" onBack={back} />
  const save = (next: PackList, undo?: string) => set({ ...r, packing: ls.map((x) => (x.id === l.id ? next : x)) }, undo)
  const setItem = (itemId: string, f: (x: PackItem) => PackItem) => save({ ...l, items: l.items.map((x) => (x.id === itemId ? f(x) : x)) })
  const c = counts(l)
  const left = toolsLeft(r, l)
  const groups = groupsIn(l)
  const allGroups = [...new Set([...groups, ...STARTER_GROUPS])]

  const row = (x: PackItem) => {
    const name = nameOf(r, x)
    const n = howMany(x.amount, l.days)
    if (editing) return (
      <div class="row edit log-row pack-edit" key={x.id}>
        {x.tool
          ? <span class="row-name pack-tool">{name}</span>
          : <input class="edit-name" value={x.name} aria-label="Name" onChange={(e) => setItem(x.id, (y) => ({ ...y, name: e.currentTarget.value.trim() || x.name }))} />}
        <select class="edit-group pack-group" value={x.group} aria-label={`Group for ${name}`} onChange={(e) => setItem(x.id, (y) => ({ ...y, group: e.currentTarget.value }))}>
          {allGroups.map((g) => <option key={g} value={g}>{sentence(groupName(l, g))}</option>)}
        </select>
        <span class="row-pick">
          <select class="quiet-select" value={x.amount} aria-label={`How many ${name}`} onChange={(e) => setItem(x.id, (y) => ({ ...y, amount: e.currentTarget.value as Amount }))}>
            {AMOUNTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </span>
        <button class="x" aria-label={`Delete ${name}`} onClick={() => save({ ...l, items: l.items.filter((y) => y.id !== x.id) }, `${name} deleted`)}>✕</button>
      </div>
    )
    return (
      <div class={`row${x.packed ? ' faded' : ''}`} key={x.id}>
        <Hold text={name} class="row-main" onTap={() => setItem(x.id, (y) => ({ ...y, packed: !y.packed }))}>
          <span class="row-name">{name}</span>{n > 1 && <span class="row-small">× {n}</span>}
        </Hold>
      </div>
    )
  }

  const footer = editing
    ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
    : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn>
      {c.packed > 0 && <FootBtn onClick={() => save(unpackAll(l), 'Started over')}>Start over</FootBtn>}</>

  return (
    <Page section="routines" title={l.name} onBack={back} footer={footer}
      sub={<div class="pg-sub pack-sub">
        <label>For <span class="row-pick"><select class="quiet-select" value={l.days} aria-label="How many days"
          onChange={(e) => save({ ...l, days: Number(e.currentTarget.value) })}>
          {DAYS.map((d) => <option key={d} value={d}>{d} {d === 1 ? 'day' : 'days'}</option>)}
        </select></span></label>
        {c.all > 0 && <span class="pack-count">· {c.packed} of {c.all} packed</span>}
      </div>}>
      {editing && <input class="edit-name pack-rename" value={l.name} aria-label="List name"
        onChange={(e) => save({ ...l, name: e.currentTarget.value.trim() || l.name })} />}
      {groups.map((g) => {
        const xs = l.items.filter((x) => x.group === g)
        if (g !== SUPPORTS && !xs.length) return null
        return (
          <div key={g}>
            {editing
              ? <div class="bar pack-bar" style={g === SUPPORTS ? `--c:${SECTIONS.tools.color}` : undefined}><input class="bar-input" value={groupName(l, g)} aria-label="Group name"
                  onChange={(e) => save(renameGroup(l, g, e.currentTarget.value))} /></div>
              : <Bar section={g === SUPPORTS ? 'tools' : undefined}>{groupName(l, g)}</Bar>}
            <Stripes cols={1} blocks={[[
              ...xs.map(row),
              ...(g === SUPPORTS && !editing && left.length ? [
                <div class="row" key="+tools"><button class="row-main" onClick={() => setPicking(true)}>
                  <span class="row-name pack-more">+ From My Tools</span><span class="row-small">{left.length} not on this list</span>
                </button></div>,
              ] : []),
            ]]} />
          </div>
        )
      })}
      {editing && <button class="plain-delete" onClick={() => { set({ ...r, packing: ls.filter((x) => x.id !== l.id) }, `${l.name} deleted`); back() }}>Delete this list</button>}
      {adding && <AddPanel title="Add to the list" groups={allGroups.map((g) => groupName(l, g))} onClose={() => setAdding(false)}
        onAdd={(name, label) => { const group = groupFor(l, allGroups, label); save({ ...l, items: [...l.items, ...splitList(name).map((n) => ({ id: newId(), name: n, group, amount: '1' as const }))] }); setAdding(false) }} />}
      {picking && <ToolPicker tools={left} groups={allGroups} label={(g) => groupName(l, g)} onClose={() => setPicking(false)}
        onAdd={(ts, g) => { save(addTools(l, ts, g)); setPicking(false) }} />}
    </Page>
  )
}

/** My Tools by their groups, with checkboxes, to bring on this trip. */
function ToolPicker({ tools, groups: putIn, label, onAdd, onClose }: { tools: Item[]; groups: string[]; label: (g: string) => string; onAdd: (ts: Item[], group: string) => void; onClose: () => void }) {
  const [on, setOn] = useState<string[]>([])
  const [into, setInto] = useState(SUPPORTS)
  const groups = [...new Set(tools.map((t) => t.group))]
  const flip = (id: string) => setOn(on.includes(id) ? on.filter((x) => x !== id) : [...on, id])
  return (
    <Panel title="From My Tools" onClose={onClose}>
      <div class="pack-pick">
        {groups.map((g) => (
          <div key={g}>
            <div class="panel-label">{sentence(g)}</div>
            {tools.filter((t) => t.group === g).map((t) => (
              <label class="row check" key={t.id}>
                <input type="checkbox" checked={on.includes(t.id)} onChange={() => flip(t.id)} />
                <span class="row-name">{t.name}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
      <label class="panel-label sub-pick">Put in
        <span class="row-pick"><select class="quiet-select" value={into} onChange={(e) => setInto(e.currentTarget.value)}>
          {putIn.map((g) => <option key={g} value={g}>{sentence(label(g))}</option>)}
        </select></span>
      </label>
      <button class="btn-solid wide" disabled={!on.length} onClick={() => onAdd(tools.filter((t) => on.includes(t.id)), into)}>
        {on.length ? `Add ${on.length}` : 'Add'}
      </button>
    </Panel>
  )
}
