import { Fragment, type ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import {
  addPat, byGroup, feelWord, feelsOf, norm, setFeel, setForSymptom, setLink, symptomFeel,
  type Item, type Redesign,
  splitList,
} from './data'
import { FeelFold } from './feel'
import type { Ctx } from './pages'
import { Bar, Panel } from './ui'

/** What one tool is tagged as a tool for: patterns, symptoms and feelings (ids, ids, feeling keys). */
export interface Tags { pats: string[]; syms: string[]; feels: string[] }
export const NO_TAGS: Tags = { pats: [], syms: [], feels: [] }
export type TagKind = keyof Tags

/** The tags a tool has now. A symptom named like a feeling counts as that feeling, so it's in feels. */
export const tagsOf = (r: Redesign, tool?: Item): Tags => !tool ? NO_TAGS : {
  pats: r.pats.filter((p) => p.tools.includes(tool.id)).map((p) => p.id),
  syms: (tool.forSymptoms ?? []).filter((id) => r.items.some((x) => x.id === id)),
  feels: feelsOf(r, tool),
}

/** The names of some tags, each name once: patterns, then symptoms, then feelings. */
export function tagNames(r: Redesign, t: Tags): string[] {
  const names = [
    ...t.pats.map((id) => r.pats.find((p) => p.id === id)?.name),
    ...t.syms.map((id) => r.items.find((x) => x.id === id)?.name),
    ...t.feels.map(feelWord),
  ].filter((x): x is string => !!x)
  return names.filter((n, i) => names.findIndex((m) => norm(m) === norm(n)) === i)
}

/** Tags or untags a tool for one pattern, symptom or feeling. */
export function applyTag(r: Redesign, tool: Item, kind: TagKind, id: string, on: boolean): Redesign {
  if (kind === 'pats') return setLink(r, id, tool, on)
  if (kind === 'feels') return setFeel(r, id, tool, on, on ? 'tools' : undefined)
  const sym = r.items.find((x) => x.id === id)
  return sym ? setForSymptom(r, tool, sym, on) : r
}

/** Puts a whole set of tags on a tool (for something just added). */
export const applyTags = (r: Redesign, tool: Item, t: Tags): Redesign =>
  (['pats', 'syms', 'feels'] as const).reduce((acc, k) => t[k].reduce((a, id) => applyTag(a, tool, k, id, true), acc), r)

/** In a pending set of tags (nothing saved yet): a symptom named like a feeling goes in as that feeling. */
export function toggleTag(r: Redesign, t: Tags, kind: TagKind, id: string, on: boolean): Tags {
  if (kind === 'syms') {
    const k = symptomFeel(r.items.find((x) => x.id === id)!)
    if (k) return toggleTag(r, t, 'feels', k, on)
  }
  const rest = t[kind].filter((x) => x !== id)
  return { ...t, [kind]: on ? [...rest, id] : rest }
}

/**
 * The panel for what something is a tool for: patterns (with a box for a new one), then symptoms and feelings, each
 * folded under its bar. base is the data to build on when the change needs a new pattern saved first.
 */
export function TagPanel({ ctx, title, tags, onToggle, onClose, top }: {
  ctx: Ctx; title: string; tags: Tags; onClose: () => void
  /** Shown first in the panel (Birdsong's own word for a scale). */
  top?: ComponentChildren
  /** Gets several ids at once when several new patterns are typed ("Migraine; Fatigue"). */
  onToggle: (kind: TagKind, ids: string[], on: boolean, base?: Redesign) => void
}) {
  const { r } = ctx
  const [name, setName] = useState('')
  return (
    <Panel title={title} onClose={onClose}>
      {top}
      <div class="panel-list">
        {r.pats.map((p) => {
          const on = tags.pats.includes(p.id)
          return (
            <label class="row check" key={p.id}>
              <input type="checkbox" checked={on} onChange={() => onToggle('pats', [p.id], !on)} /><span>{p.name}</span>
            </label>
          )
        })}
      </div>
      <form class="inline-add" onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        let r2 = r
        const ids: string[] = []
        for (const n of splitList(name)) { const have = r2.pats.find((x) => norm(x.name) === norm(n)); const [next, p] = have ? [r2, have] : addPat(r2, n); r2 = next; ids.push(p.id) }
        onToggle('pats', ids, true, r2)
        setName('')
      }}>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="New pattern; another" aria-label="New pattern" />
        <button class="btn-solid" disabled={!name.trim()}>Add</button>
      </form>
      <SymptomFold r={r} tags={tags} onToggle={(id, on) => onToggle('syms', [id], on)} />
      <FeelFold ctx={ctx} chosen={tags.feels} onToggle={(k, on) => onToggle('feels', [k], on)} />
    </Panel>
  )
}

/** Symptoms folded under one bar, in their groups. One named like a feeling is ticked when that feeling is. */
function SymptomFold({ r, tags, onToggle }: { r: Redesign; tags: Tags; onToggle: (id: string, on: boolean) => void }) {
  const syms = r.items.filter((x) => x.kind === 'symptom')
  const isOn = (x: Item) => { const k = symptomFeel(x); return k ? tags.feels.includes(k) : tags.syms.includes(x.id) }
  const n = syms.filter(isOn).length
  const [open, setOpen] = useState(false)
  if (!syms.length) return null
  return <>
    <Bar section="symptoms" open={open} onClick={() => setOpen(!open)} right={<span class="bar-fold">{n ? `${n} ` : ''}<span aria-hidden="true">{open ? '▾' : '▸'}</span></span>}>SYMPTOMS</Bar>
    {open && <div class="plain">
      {byGroup(syms).map(([g, xs]) => (
        <Fragment key={g}>
          <div class="stripe-label">{g.charAt(0) + g.slice(1).toLowerCase()}</div>
          {xs.map((x) => {
            const on = isOn(x)
            return (
              <label class="row check" key={x.id}>
                <input type="checkbox" checked={on} onChange={() => onToggle(x.id, !on)} /><span>{x.name}</span>
              </label>
            )
          })}
        </Fragment>
      ))}
    </div>}
  </>
}

/** The tag panel for a tool that is saved (or made the first time it's tagged, by make). */
export function ToolTagPanel({ ctx, title, tool, make, onClose, top }: {
  ctx: Ctx; title: string; tool?: Item; make: (r: Redesign) => [Redesign, Item]; onClose: () => void; top?: ComponentChildren
}) {
  const { r, set } = ctx
  return <TagPanel ctx={ctx} title={title} tags={tagsOf(r, tool)} onClose={onClose} top={top}
    onToggle={(kind, ids, on, base = r) => {
      if (!on) { if (tool) set(ids.reduce((acc, id) => applyTag(acc, tool, kind, id, false), base)); return }
      const [r2, t] = make(base)
      set(ids.reduce((acc, id) => applyTag(acc, t, kind, id, true), r2))
    }} />
}

/** For the Add panel: tags picked before the thing exists. */
export function PendingTags({ ctx, title, tags, setTags, base, onClose }: {
  ctx: Ctx; title: string; tags: Tags; setTags: (t: Tags) => void; base: (r: Redesign) => void; onClose: () => void
}) {
  return <TagPanel ctx={ctx} title={title} tags={tags} onClose={onClose}
    onToggle={(kind, ids, on, r2) => { if (r2) base(r2); setTags(ids.reduce((t, id) => toggleTag(r2 ?? ctx.r, t, kind, id, on), tags)) }} />
}
