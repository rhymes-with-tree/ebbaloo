import { Fragment, type ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import {
  addFavorite, addFavoriteGroup, addFavoriteList, favoriteCount, newId, removeFavorite, removeFavoriteList,
  type Data, type FavoriteList,
} from '../model'
import { SENSE_NAMES, sensoryFrom, type SenseEntry, type SenseName, type Sensory, type Side } from './extras'
import type { Data2, Redesign } from './data'
import type { Ctx } from './pages'
import { setNoise, toggle, useSound, type SoundId } from './sound'
import { AddPanel, Bar, FootBtn, Hold, Page, Panel, Stripes } from './ui'

// ---------- Sensory ----------

export const sensoryOf = (r: Redesign, d: Data) => r.sensory ?? sensoryFrom(d.senses ?? [])

/** A Seek item that names a sound or a stim plays it in place. */
function playable(name: string): { sound: SoundId; color?: number } | { stim: string } | null {
  const n = name.toLowerCase()
  if (/deep brown/.test(n)) return { sound: 'noise', color: 92 }
  if (/brown noise/.test(n)) return { sound: 'noise', color: 70 }
  if (/pink noise/.test(n)) return { sound: 'noise', color: 40 }
  if (/white noise|\bnoise\b/.test(n)) return { sound: 'noise', color: 0 }
  if (/ocean|waves/.test(n)) return { sound: 'ocean' }
  if (/\bfan\b/.test(n)) return { sound: 'fan' }
  if (/heartbeat/.test(n)) return { sound: 'heartbeat' }
  if (/breath/.test(n)) return { stim: 'breathe' }
  if (/bubble/.test(n)) return { stim: 'bubbles' }
  if (/firefl/.test(n)) return { stim: 'fireflies' }
  if (/ripple/.test(n)) return { stim: 'ripples' }
  if (/spin/.test(n)) return { stim: 'spin' }
  return null
}

/** The profile shape. Drag a dot in or out along its line to change how sensitive that sense is (snaps to the rings). */
function Radar({ levels, onPick, onSet }: { levels: Record<SenseName, number>; onPick: (s: SenseName) => void; onSet: (s: SenseName, level: number) => void }) {
  const cx = 160, cy = 128, R = 92, n = SENSE_NAMES.length
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ s: SenseName; level: number } | null>(null)
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const at = (i: number, k: number) => [cx + R * k * Math.cos(angle(i)), cy + R * k * Math.sin(angle(i))] as const
  const lv = (s: SenseName) => (drag?.s === s ? drag.level : levels[s])
  const pts = SENSE_NAMES.map((s, i) => at(i, Math.max(0.08, lv(s) / 4)).join(',')).join(' ')
  /** The ring nearest the finger, measured along the sense's own line. */
  const levelAt = (i: number, e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * 320 - cx, y = ((e.clientY - b.top) / b.height) * 256 - cy
    const along = (x * Math.cos(angle(i)) + y * Math.sin(angle(i))) / R
    return Math.max(0, Math.min(4, Math.round(along * 4)))
  }
  return (
    <svg ref={svg} class="radar" viewBox="0 0 320 256" role="img" aria-label="How sensitive each sense is">
      {[0.25, 0.5, 0.75, 1].map((k) => <circle key={k} cx={cx} cy={cy} r={R * k} class="radar-ring" />)}
      {SENSE_NAMES.map((s, i) => { const [x, y] = at(i, 1); return <line key={s} x1={cx} y1={cy} x2={x} y2={y} class="radar-ring" /> })}
      <polygon points={pts} class="radar-shape" />
      {SENSE_NAMES.map((s, i) => {
        const [x, y] = at(i, Math.max(0.08, lv(s) / 4))
        return (
          <g key={s} class={`radar-dot${drag?.s === s ? ' on' : ''}`}
            onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); setDrag({ s, level: levels[s] }) }}
            onPointerMove={(e) => { if (drag?.s === s) { const l = levelAt(i, e); if (l !== drag.level) { setDrag({ s, level: l }); navigator.vibrate?.(10) } } }}
            onPointerUp={() => { if (drag?.s === s) { if (drag.level !== levels[s]) onSet(s, drag.level); setDrag(null) } }}
            onPointerCancel={() => setDrag(null)}>
            <circle cx={x} cy={y} r={20} class="radar-hit" />
            <circle cx={x} cy={y} r={drag?.s === s ? 9 : 7} class="radar-knob" />
          </g>
        )
      })}
      {SENSE_NAMES.map((s, i) => {
        const [x, y] = at(i, 1.12)
        const c = Math.cos(angle(i))
        return <text key={s} x={x} y={y + 6} text-anchor={Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end'} class="radar-label"
          role="button" tabIndex={0} onClick={() => onPick(s)} onKeyDown={(e) => { if (e.key === 'Enter') onPick(s) }}>{s}</text>
      })}
    </svg>
  )
}

/** Profile shape on top; one bar per sense with what it seeks and avoids. */
export function SensoryPage({ ctx, data, only }: { ctx: Ctx; data: Data2; only?: SenseName }) {
  const { r, set, go, back } = ctx
  const s = sensoryOf(r, data)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const snd = useSound()
  const save = (next: Sensory, undo?: string, items = r.items) => set({ ...r, items, sensory: next }, undo)
  const setItems = (items: SenseEntry[], undo?: string) => save({ ...s, items }, undo)

  /** Marks an Avoid item as a trigger (Triggers > Environment) or a Seek item as a tool, or takes that back. */
  const setLinked = (x: SenseEntry, on: boolean) => {
    const kind = x.side === 'avoid' ? 'trigger' as const : 'tool' as const
    const key = kind
    const was = x[key]
    if (!on) {
      // The item stays if a pattern or a log uses it.
      const items = r.items.filter((i) => i.id !== was || i.sub !== 'sensory' || r.pats.some((p) => p.triggers.includes(i.id) || p.tools.includes(i.id)) || r.events.some((e) => e.triggers.includes(i.id) || e.tools.some((t) => t.id === i.id)))
      save({ ...s, items: s.items.map((y) => y.id === x.id ? { ...y, [key]: undefined } : y) }, undefined, items)
      return
    }
    const have = r.items.find((i) => i.kind === kind && i.name.toLowerCase() === x.name.toLowerCase())
    const item = have ?? { id: newId(), kind, name: x.name, group: kind === 'trigger' ? 'ENVIRONMENT' : 'SENSORY', sub: 'sensory' }
    save({ ...s, items: s.items.map((y) => y.id === x.id ? { ...y, [key]: item.id } : y) }, undefined, have ? r.items : [...r.items, item])
  }

  const entry = (x: SenseEntry) => {
    if (editing) return (
      <div class="sense-edit" key={x.id}>
        <input class="edit-name" value={x.name} aria-label="Name" onChange={(e) => setItems(s.items.map((y) => y.id === x.id ? { ...y, name: e.currentTarget.value.trim() || x.name } : y))} />
        <label class="sense-trig"><input type="checkbox" checked={!!(x.side === 'avoid' ? x.trigger : x.tool)} onChange={(e) => setLinked(x, e.currentTarget.checked)} />{x.side === 'avoid' ? 'Trigger' : 'Tool'}</label>
        {(x.side === 'avoid' ? x.trigger : x.tool) && <button class="sense-go" aria-label={`Open ${x.name}`} onClick={() => go({ name: 'item', id: (x.side === 'avoid' ? x.trigger : x.tool)! })}>›</button>}
        <button class="x" aria-label={`Delete ${x.name}`} onClick={() => setItems(s.items.filter((y) => y.id !== x.id), `${x.name} deleted`)}>✕</button>
      </div>
    )
    const p = x.side === 'seek' ? playable(x.name) : null
    const on = p && 'sound' in p && snd.playing.includes(p.sound)
    return (
      <div class="row" key={x.id}>
        <Hold text={x.name} class={`row-main${on ? ' on' : ''}`} onTap={p ? () => {
          if ('stim' in p) go({ name: 'stimFull', id: p.stim })
          else { if (p.color !== undefined && !on) setNoise({ color: p.color }); toggle(p.sound) }
        } : undefined}>
          <span class="row-name">{p ? <>{'sound' in p ? '♪ ' : ''}{x.name}</> : x.name}</span>
          <span class="row-small">{x.side === 'avoid' ? (x.trigger ? 'trigger' : '') : (x.tool ? 'tool' : '')}</span>
        </Hold>
      </div>
    )
  }

  const level = (n: SenseName) => (
    <span class="sense-level">
      <button aria-label={`Less sensitive to ${n}`} onClick={() => save({ ...s, levels: { ...s.levels, [n]: Math.max(0, s.levels[n] - 1) } })}>−</button>
      <button aria-label={`More sensitive to ${n}`} onClick={() => save({ ...s, levels: { ...s.levels, [n]: Math.min(4, s.levels[n] + 1) } })}>+</button>
    </span>
  )
  const side = (n: SenseName, k: Side) => s.items.filter((x) => x.sense === n && x.side === k)

  // One sense: Seek, then Avoid, one column each.
  if (only) return (
    <Page section="sensory" title={only} onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {editing && <Bar right={level(only)}>HOW SENSITIVE</Bar>}
      {(['seek', 'avoid'] as Side[]).map((k) => (
        <Fragment key={k}>
          <Bar>{k.toUpperCase()}</Bar>
          {editing ? <div class="plain">{side(only, k).map(entry)}</div>
            : <Stripes cols={1} blocks={side(only, k).length ? [side(only, k).map(entry)] : []} />}
        </Fragment>
      ))}
      {adding && <AddSense sense={only} onClose={() => setAdding(false)} onAdd={(x) => { setItems([...s.items, x]); setAdding(false) }} />}
    </Page>
  )

  // All senses: the profile shape, then one row per sense that opens it.
  return (
    <Page section="sensory" onBack={back}
      footer={<FootBtn onClick={() => setAdding(true)}>Add</FootBtn>}>
      <Radar levels={s.levels} onPick={(n) => go({ name: 'sense', id: n })}
        onSet={(n, l) => save({ ...s, levels: { ...s.levels, [n]: l } })} />
      <Stripes cols={1} blocks={SENSE_NAMES.map((n) => {
        const seek = side(n, 'seek'), avoid = side(n, 'avoid')
        const small = [seek.length ? `${seek.length} seek` : '', avoid.length ? `${avoid.length} avoid` : ''].filter(Boolean).join(' · ')
        return [
          <div class="row" key={n}>
            <Hold text={n} onTap={() => go({ name: 'sense', id: n })} class="row-main">
              <span class="row-name">{n}</span><span class="row-small">{small}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>,
        ]
      })} />
      {adding && <AddSense onClose={() => setAdding(false)} onAdd={(x) => { setItems([...s.items, x]); setAdding(false) }} />}
    </Page>
  )
}

function AddSense({ onAdd, onClose, sense: fixed }: { onAdd: (x: SenseEntry) => void; onClose: () => void; sense?: SenseName }) {
  const [name, setName] = useState('')
  const [sense, setSense] = useState<SenseName>(fixed ?? 'Sound')
  const [side, setSide] = useState<Side>('seek')
  return (
    <Panel title="Add" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd({ id: newId(), sense, side, name: name.trim() }) }}>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="Name" autoFocus aria-label="Name" />
        {!fixed && <div class="panel-label">Which sense?</div>}
        {!fixed && <div class="pick-groups">{SENSE_NAMES.map((x) => <button type="button" key={x} class={`pick-group${sense === x ? ' on' : ''}`} onClick={() => setSense(x)}>{x}</button>)}</div>}
        <div class="pick-groups">{(['seek', 'avoid'] as const).map((x) => <button type="button" key={x} class={`pick-group${side === x ? ' on' : ''}`} onClick={() => setSide(x)}>{x === 'seek' ? 'Seek' : 'Avoid'}</button>)}</div>
        <button class="btn-solid wide" disabled={!name.trim()}>Add</button>
      </form>
    </Panel>
  )
}

// ---------- Favorites ----------

const SHADES = ['#BB955C', '#A88449', '#C9A770', '#9E7A40', '#B08D55', '#C29E63']

type FavProps = { data: Data; update: (d: Data) => void; undoable: (d: Data, text: string) => void; back: () => void }

/** "Remind me" button on top; a shelf of list tiles with counts. */
export function FavShelf({ data, update, undoable, back, open }: FavProps & { open: (id: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pick, setPick] = useState<{ name: string; list: string } | null>(null)
  const all = data.favorites.flatMap((l) => [...l.items, ...(l.groups ?? []).flatMap((g) => g.items)].map((name) => ({ name, list: l.name })))
  return (
    <Page section="favorites" onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {all.length > 0 && <div class="fav-top">
        <button class="remind" onClick={() => setPick(all[Math.floor(Math.random() * all.length)])}>♥ Remind me of something I love</button>
        {pick && <Hold text={pick.name} class="remind-out"><span>{pick.name}</span><small>{pick.list}</small></Hold>}
      </div>}
      <div class="shelf">
        {data.favorites.map((l, i) => editing
          ? <div class="shelf-tile edit" key={l.id} style={`background:${SHADES[i % SHADES.length]}`}>
            <input class="shelf-name" value={l.name} aria-label="List name"
              onChange={(e) => update({ ...data, favorites: data.favorites.map((x) => x.id === l.id ? { ...x, name: e.currentTarget.value.trim() || l.name } : x) })} />
            <button class="shelf-x" aria-label={`Delete ${l.name}`} onClick={() => undoable(removeFavoriteList(data, l.id), `${l.name} deleted`)}>✕</button>
          </div>
          : <button class="shelf-tile" key={l.id} style={`background:${SHADES[i % SHADES.length]}`} onClick={() => open(l.id)}>
            <span>{l.name}</span><small>{favoriteCount(l)} {favoriteCount(l) === 1 ? 'item' : 'items'}</small>
          </button>)}
      </div>
      {adding && <AddPanel title="Add a list" onClose={() => setAdding(false)} onAdd={(name) => { update(addFavoriteList(data, name)); setAdding(false) }} />}
    </Page>
  )
}

/** One favorites list: items, then subtitled groups under bars. */
export function FavList({ data, update, undoable, back, id, extra }: FavProps & { id: string; extra?: ComponentChildren }) {
  const l = data.favorites.find((x) => x.id === id)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  if (!l) return <Page section="favorites" onBack={back} />
  const groups = l.groups ?? []
  const NONE = 'IN THIS LIST'
  const setList = (f: (l: FavoriteList) => FavoriteList) => update({ ...data, favorites: data.favorites.map((x) => x.id === id ? f(x) : x) })
  const rename = (items: string[], from: string, to: string) => items.map((x) => x === from ? to : x)
  const rows = (items: string[], group?: string) => editing
    ? <div class="plain">{items.map((x) => (
      <div class="row edit" key={x}>
        <input class="edit-name" value={x} aria-label="Name" onChange={(e) => {
          const to = e.currentTarget.value.trim() || x
          setList((l) => group ? { ...l, groups: groups.map((g) => g.id === group ? { ...g, items: rename(g.items, x, to) } : g) } : { ...l, items: rename(l.items, x, to) })
        }} />
        <button class="x" aria-label={`Delete ${x}`} onClick={() => undoable(removeFavorite(data, id, x, group), `${x} deleted`)}>✕</button>
      </div>))}</div>
    : <Stripes cols={1} blocks={[items.map((x) => <div class="row" key={x}><Hold text={x} class="row-main"><span class="row-name">{x}</span></Hold></div>)]} />
  return (
    <Page section="favorites" title={l.name} onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {l.items.length > 0 && (groups.length ? <><Bar>{NONE}</Bar>{rows(l.items)}</> : <div class="first-rows">{rows(l.items)}</div>)}
      {groups.map((g) => (
        <Fragment key={g.id}>
          <Bar>{g.name.toUpperCase()}</Bar>
          {rows(g.items, g.id)}
        </Fragment>
      ))}
      {adding && <AddPanel title="Add" groups={[NONE, ...groups.map((g) => g.name.toUpperCase())]} onClose={() => setAdding(false)}
        onAdd={(name, gname) => {
          let d = data
          let g = groups.find((x) => x.name.toUpperCase() === gname)
          if (gname && gname !== NONE && !g) {
            d = addFavoriteGroup(d, id, gname.charAt(0) + gname.slice(1).toLowerCase())
            g = d.favorites.find((x) => x.id === id)?.groups?.find((x) => x.name.toUpperCase() === gname)
          }
          update(addFavorite(d, id, name, g?.id))
          setAdding(false)
        }} />}
      {!editing && extra}
    </Page>
  )
}
