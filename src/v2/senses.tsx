import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  FAVORITE_KINDS, addFavorite, addFavoriteGroup, addFavoriteList, favoriteCount, favoriteIn, moveFavorite, moveFavoriteGroup, moveFavoriteTo, newId, removeFavoriteAt,
  removeFavoriteList, renameFavoriteAt, renameFavoriteGroup, ungroupFavorites,
  type Data, type FavoriteList,
} from '../model'
import { SENSE_LABEL, SENSE_NAMES, SENSE_REAL, levelSet, sensoryFrom, setLevel, type SenseEntry, type SenseName, type Sensory, type Side } from './extras'
import { dropFavTools, eventsWith, favLink, feelsOf, linkNames, linkTool, newEvent, renameFavTool, sameLink, senseItem, sensesThisMonth, splitLines, splitList, type Data2, type Item, type Kind, type Redesign } from './data'
import { NO_TAGS, PendingTags, ToolTagPanel, applyTags, tagNames, tagsOf, type Tags } from './tags'
import type { Ctx } from './pages'
import { playable } from './playable'
import { toggleNamed, useSound } from './sound'
import { KIND_SECTION, SECTIONS } from './theme'
import { AddPanel, MANY, Bar, FootBtn, Hold, LateSelect, Page, Panel, Stripes } from './ui'

// ---------- Sensory ----------

export const sensoryOf = (r: Redesign, d: Data) => r.sensory ?? sensoryFrom(d.senses ?? [])

/** The profile shape. Drag a dot in or out along its line to change how sensitive that sense is (snaps to the rings). */
function Radar({ levels, isSet, counts, onPick, onSet }: { levels: Record<SenseName, number>; isSet: (s: SenseName) => boolean; /** How often each sense came up; drawn as a dotted shape, the most frequent at the rim. */ counts?: Partial<Record<SenseName, number>>; onPick: (s: SenseName) => void; onSet: (s: SenseName, level: number) => void }) {
  const cx = 160, cy = 128, R = 92, n = SENSE_NAMES.length
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ s: SenseName; level: number; moved?: boolean } | null>(null)
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const at = (i: number, k: number) => [cx + R * k * Math.cos(angle(i)), cy + R * k * Math.sin(angle(i))] as const
  const lv = (s: SenseName) => (drag?.s === s ? drag.level : levels[s])
  const pts = SENSE_NAMES.map((s, i) => at(i, Math.max(0.08, lv(s) / 4)).join(',')).join(' ')
  /** The ring nearest the finger, measured along the sense's own line. */
  const levelAt = (i: number, e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * 392 - 36 - cx, y = ((e.clientY - b.top) / b.height) * 256 - cy
    const along = (x * Math.cos(angle(i)) + y * Math.sin(angle(i))) / R
    return Math.max(0, Math.min(4, Math.round(along * 4)))
  }
  return (
    <svg ref={svg} class="radar" viewBox="-36 0 392 256" role="img" aria-label="How sensitive each sense is">
      {[0.25, 0.5, 0.75, 1].map((k) => <circle key={k} cx={cx} cy={cy} r={R * k} class="radar-ring" />)}
      {SENSE_NAMES.map((s, i) => { const [x, y] = at(i, 1); return <line key={s} x1={cx} y1={cy} x2={x} y2={y} class="radar-ring" /> })}
      <polygon points={pts} class="radar-shape" />
      {counts && <polygon points={SENSE_NAMES.map((s, i) => at(i, Math.max(0.04, (counts[s] ?? 0) / Math.max(1, ...Object.values(counts)))).join(',')).join(' ')} class="radar-log" />}
      {SENSE_NAMES.map((s, i) => {
        const [x, y] = at(i, Math.max(0.08, lv(s) / 4))
        return (
          <g key={s} class={`radar-dot${drag?.s === s ? ' on' : ''}`}
            onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); setDrag({ s, level: levels[s] }) }}
            onPointerMove={(e) => { if (drag?.s === s) { const l = levelAt(i, e); if (l !== drag.level) { setDrag({ s, level: l, moved: true }); navigator.vibrate?.(10) } } }}
            onPointerUp={() => { if (drag?.s === s) { if (drag.moved) onSet(s, drag.level); setDrag(null) } }}
            onPointerCancel={() => setDrag(null)}>
            <circle cx={x} cy={y} r={20} class="radar-hit" />
            <circle cx={x} cy={y} r={drag?.s === s ? 9 : 7} class="radar-knob" />
          </g>
        )
      })}
      {SENSE_NAMES.map((s, i) => {
        const [x, y] = at(i, 1.12)
        const c = Math.cos(angle(i))
        // A real name goes small on a second line; the pair is lifted so it stays centered on its spoke.
        const real = SENSE_REAL[s]
        const lift = !real ? 0 : y < cy - 10 ? -17 : y <= cy + 10 ? -8 : 0
        return <text key={s} x={x} y={y + 6} text-anchor={Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end'} class="radar-label"
          role="button" tabIndex={0} aria-label={`${SENSE_LABEL[s]}, ${isSet(s) ? `${levels[s]} of 4` : 'not set'}`} onClick={() => onPick(s)} onKeyDown={(e) => { if (e.key === 'Enter') onPick(s) }}>
          <tspan x={x} dy={lift}>{SENSE_LABEL[s]}</tspan>{real && <tspan x={x} dy={15} class="radar-real">{real}</tspan>}
        </text>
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
  const [picked, setPicked] = useState<string[] | null>(null)
  const snd = useSound()
  const save = (next: Sensory, undo?: string, items = r.items) => set({ ...r, items, sensory: next }, undo)
  const setItems = (items: SenseEntry[], undo?: string) => save({ ...s, items }, undo)

  /** Marks an Avoid item as a trigger (Triggers > Environment) or a Seek item as a tool, or takes that back. */
  const setLinked = (x: SenseEntry, on: boolean) => {
    const key = x.side === 'avoid' ? 'trigger' as const : 'tool' as const
    const was = x[key]
    if (!on) {
      // The item stays if a pattern or a log uses it.
      const items = r.items.filter((i) => i.id !== was || i.sub !== 'sensory' || r.pats.some((p) => p.triggers.includes(i.id) || p.tools.includes(i.id)) || feelsOf(r, i).length > 0 || r.events.some((e) => e.triggers.includes(i.id) || e.tools.some((t) => t.id === i.id)))
      save({ ...s, items: s.items.map((y) => y.id === x.id ? { ...y, [key]: undefined } : y) }, undefined, items)
      return
    }
    set(senseItem(r, s, x)[0])
  }

  const check = (id: string, name: string) => (
    <label class="row check" key={id}>
      <input type="checkbox" checked={picked!.includes(id)} onChange={() => setPicked(picked!.includes(id) ? picked!.filter((y) => y !== id) : [...picked!, id])} />
      <span>{name}</span>
    </label>
  )

  const entry = (x: SenseEntry) => {
    if (editing) return (
      <div class="sense-edit" key={x.id}>
        <input class="edit-name" value={x.name} aria-label="Name" onChange={(e) => setItems(s.items.map((y) => y.id === x.id ? { ...y, name: e.currentTarget.value.trim() || x.name } : y))} />
        <select class="edit-group sense-side" value={x.side} aria-label={`Seek or avoid ${x.name}`} onChange={(e) => setItems(s.items.map((y) => y.id === x.id ? { ...y, side: e.currentTarget.value as Side } : y))}>
          <option value="seek">Seek</option><option value="avoid">Avoid</option>
        </select>
        <label class="sense-trig"><input type="checkbox" checked={!!(x.side === 'avoid' ? x.trigger : x.tool)} onChange={(e) => setLinked(x, e.currentTarget.checked)} />{x.side === 'avoid' ? 'Trigger' : 'Tool'}</label>
        {(x.side === 'avoid' ? x.trigger : x.tool) && <button class="sense-go" aria-label={`Open ${x.name}`} onClick={() => go({ name: 'item', id: (x.side === 'avoid' ? x.trigger : x.tool)! })}>›</button>}
        <button class="x" aria-label={`Delete ${x.name}`} onClick={() => setItems(s.items.filter((y) => y.id !== x.id), `${x.name} deleted`)}>✕</button>
      </div>
    )
    const id = x.side === 'avoid' ? x.trigger : x.tool
    const item = r.items.find((i) => i.id === id)
    if (picked) return check(x.id, x.name)
    const p = x.side === 'seek' ? playable(x.name, x.sense) : null
    const on = p && 'sound' in p && snd.playing.includes(p.sound)
    return (
      <div class="row" key={x.id}>
        <Hold text={x.name} class={`row-main${on ? ' on' : ''}`} onTap={p ? () => {
          if ('stim' in p) go({ name: 'stimFull', id: p.stim })
          else toggleNamed(p)
        } : item ? () => go({ name: 'item', id: item.id }) : undefined}>
          <span class="row-name">{p ? <>{'sound' in p ? '♪ ' : ''}{x.name}</> : x.name}</span>
          <span class="row-small">{x.side === 'avoid' ? (x.trigger ? 'trigger' : '') : (x.tool ? 'tool' : '')}</span>
          {item && !p && <span class="row-go" aria-hidden="true">›</span>}
        </Hold>
        {item && p && <button class="sense-go" aria-label={`Open ${x.name}`} onClick={() => go({ name: 'item', id: item.id })}>›</button>}
      </div>
    )
  }

  const level = (n: SenseName) => (
    <span class="sense-level">
      <button aria-label={`Less sensitive to ${SENSE_LABEL[n]}`} disabled={levelSet(s, n) && s.levels[n] === 0} onClick={() => save(setLevel(s, n, levelSet(s, n) ? s.levels[n] - 1 : 2))}>−</button>
      <b aria-live="polite">{levelSet(s, n) ? `${s.levels[n]} of 4` : 'Not set'}</b>
      <button aria-label={`More sensitive to ${SENSE_LABEL[n]}`} disabled={levelSet(s, n) && s.levels[n] === 4} onClick={() => save(setLevel(s, n, levelSet(s, n) ? s.levels[n] + 1 : 2))}>+</button>
    </span>
  )
  const side = (n: SenseName, k: Side) => s.items.filter((x) => x.sense === n && x.side === k)

  // One sense: Seek and Avoid, then everything else in the app that belongs to it. Log turns rows into checkboxes.
  const counts = sensesThisMonth(r)
  if (only) {
    const shown = new Set(s.items.flatMap((x) => (x.sense === only ? [x.trigger, x.tool] : [])))
    const of = (kind: Kind) => r.items.filter((x) => x.kind === kind && x.sense === only && !shown.has(x.id))
    const month = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
    const small = (x: Item) => {
      if (x.kind !== 'scan') return linkNames(r, x)
      const n = eventsWith(r, x.id).filter((e) => e.at >= month).length
      return n ? `${n} this month` : ''
    }
    const startLog = () => {
      // Something avoided or sought that isn't a trigger or tool yet becomes one when it's logged.
      let r2 = r
      const items: Item[] = []
      for (const id of picked ?? []) {
        const x = s.items.find((y) => y.id === id)
        if (x) { const [r3, item] = senseItem(r2, r2.sensory ?? s, x); r2 = r3; items.push(item) } else items.push(r.items.find((y) => y.id === id)!)
      }
      if (r2 !== r) set(r2)
      const ids = (k: Kind) => items.filter((x) => x.kind === k).map((x) => x.id)
      go({ name: 'log', isNew: true, ev: newEvent({ scan: ids('scan'), triggers: ids('trigger'), symptoms: ids('symptom').map((id) => ({ id })), tools: ids('tool').map((id) => ({ id })) }) })
    }
    const n = counts[only]
    return (
      <Page section="sensory" title={SENSE_LABEL[only]} onBack={back}
        sub={n || SENSE_REAL[only] ? <div class="pg-sub">{[SENSE_REAL[only], n ? `Came up ${n === 1 ? 'once' : `${n} times`} this month` : ''].filter(Boolean).join(' · ')}</div> : undefined}
        footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
          : picked ? <><FootBtn quiet onClick={() => setPicked(null)}>Cancel</FootBtn><FootBtn log onClick={startLog}>Next</FootBtn></>
            : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn><FootBtn log onClick={() => setPicked([])}>Log</FootBtn></>}>
        {editing && <Bar right={level(only)}>HOW SENSITIVE</Bar>}
        {(['seek', 'avoid'] as Side[]).map((k) => (
          <Fragment key={k}>
            <Bar>{k.toUpperCase()}</Bar>
            {editing ? <div class="plain">{side(only, k).map(entry)}</div>
              : <Stripes cols={1} blocks={side(only, k).length ? [side(only, k).map(entry)] : []} />}
          </Fragment>
        ))}
        {!editing && (['scan', 'symptom', 'trigger', 'tool'] as Kind[]).map((k) => of(k).length > 0 && (
          <Fragment key={k}>
            <Bar section={KIND_SECTION[k]}>{SECTIONS[KIND_SECTION[k]].name.toUpperCase()}</Bar>
            <Stripes cols={1} blocks={[of(k).map((x) => (picked ? check(x.id, x.name) : (
              <div class="row" key={x.id}>
                <Hold text={x.name} class="row-main" onTap={() => go({ name: 'item', id: x.id })}>
                  <span class="row-name">{x.name}</span><span class="row-small">{small(x)}</span><span class="row-go" aria-hidden="true">›</span>
                </Hold>
              </div>
            )))]} />
          </Fragment>
        ))}
        {adding && <AddSense sense={only} onClose={() => setAdding(false)} onAdd={(xs) => { setItems([...s.items, ...xs]); setAdding(false) }} />}
      </Page>
    )
  }

  // The dotted shape needs enough logs to mean something.
  const logged = Object.values(counts).reduce((a, b) => a + b, 0) >= 5
  // All senses: the profile shape, then one row per sense that opens it.
  return (
    <Page section="sensory" onBack={back}
      footer={<><FootBtn onClick={() => setAdding(true)}>Add</FootBtn><FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>Log</FootBtn></>}>
      <Radar levels={s.levels} isSet={(n) => levelSet(s, n)} counts={logged ? counts : undefined} onPick={(n) => go({ name: 'sense', id: n })}
        onSet={(n, l) => save(setLevel(s, n, l))} />
      {logged && <div class="radar-key"><span><i />How sensitive</span><span><i class="dots" />This month’s log</span></div>}
      <Stripes cols={1} blocks={SENSE_NAMES.map((n) => {
        const seek = side(n, 'seek'), avoid = side(n, 'avoid')
        const small = [seek.length ? `${seek.length} seek` : '', avoid.length ? `${avoid.length} avoid` : ''].filter(Boolean).join(' · ')
        return [
          <div class="row" key={n}>
            <Hold text={SENSE_LABEL[n]} onTap={() => go({ name: 'sense', id: n })} class="row-main">
              <span class="row-name">{SENSE_LABEL[n]}{SENSE_REAL[n] && <span class="row-real"> · {SENSE_REAL[n]}</span>}</span><span class="row-small">{small}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold>
          </div>,
        ]
      })} />
      <button class="plain-add to-print" onClick={() => go({ name: 'profile' })}>Print or share ›</button>
      {adding && <AddSense onClose={() => setAdding(false)} onAdd={(xs) => { setItems([...s.items, ...xs]); setAdding(false) }} />}
    </Page>
  )
}

function AddSense({ onAdd, onClose, sense: fixed }: { onAdd: (xs: SenseEntry[]) => void; onClose: () => void; sense?: SenseName }) {
  const [name, setName] = useState('')
  const [sense, setSense] = useState<SenseName>(fixed ?? 'Sound')
  // Neither to start: one that's picked for you is easy to miss, and Seek and Avoid mean opposite things.
  const [side, setSide] = useState<Side | null>(null)
  return (
    <Panel title="Add" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim() && side) onAdd(splitList(name).map((n) => ({ id: newId(), sense, side, name: n }))) }}>
        <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder={MANY} autoFocus aria-label="Name" />
        {!fixed && <div class="panel-label">Which sense?</div>}
        {!fixed && <div class="pick-groups">{SENSE_NAMES.map((x) => <button type="button" key={x} class={`pick-group${sense === x ? ' on' : ''}`} aria-pressed={sense === x} onClick={() => setSense(x)}>{SENSE_LABEL[x]}</button>)}</div>}
        <div class="panel-label">Seek it or avoid it?</div>
        <div class="pick-groups">{(['seek', 'avoid'] as const).map((x) => <button type="button" key={x} class={`pick-group${side === x ? ' on' : ''}`} aria-pressed={side === x} onClick={() => setSide(x)}>{x === 'seek' ? 'Seek' : 'Avoid'}</button>)}</div>
        <button class="btn-solid wide" disabled={!name.trim() || !side}>Add</button>
      </form>
    </Panel>
  )
}

// ---------- Favorites ----------

/** Golds dark enough for white words (4.5 to 1 or more, checked in theme.test.ts). */
export const SHADES = ['#8A6732', '#936F2E', '#8F6D3E', '#7F5F2C', '#8C6E35', '#866A3C']

/** Changes Favorites and the redesign's data together (a favorite's tool lives there). */
const withR = (d: Data, f: (r: Redesign) => Redesign): Data => {
  const r = (d as Data2).redesign
  return r ? { ...d, redesign: f(r) } as Data : d
}

type FavProps = { data: Data; update: (d: Data) => void; undoable: (d: Data, text: string) => void; back: () => void }

type Loved = { name: string; list: string }
/** One at random, never the one showing now when there's another. */
export function another(all: Loved[], last: Loved | null, random = Math.random): Loved {
  const rest = all.filter((x) => x.name !== last?.name || x.list !== last?.list)
  const from = rest.length ? rest : all
  return from[Math.floor(random() * from.length)]
}

/** "Remind me" button on top; a shelf of list tiles with counts. */
export function FavShelf({ data, update, undoable, back, open }: FavProps & { open: (id: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pick, setPick] = useState<{ name: string; list: string } | null>(null)
  /** Makes the list and opens it. */
  const start = (name: string) => {
    const d = addFavoriteList(data, name)
    update(d)
    const made = d.favorites.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase())
    if (made) open(made.id)
  }
  /** The list waiting for a yes before it's deleted with what's in it. */
  const [sure, setSure] = useState<string | null>(null)
  const all = data.favorites.flatMap((l) => [...l.items, ...(l.groups ?? []).flatMap((g) => g.items)].map((name) => ({ name, list: l.name })))
  const drop = (l: FavoriteList) => undoable(withR(removeFavoriteList(data, l.id), (r) => dropFavTools(r, l.id)), `${l.name} deleted`)
  return (
    <Page section="favorites" onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <>{data.favorites.length > 0 && <FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>}<FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {all.length > 0 && <div class="fav-top">
        <button class="remind" onClick={() => setPick(another(all, pick))}>♥ Remind me of something I love</button>
        {pick && <Hold text={pick.name} class="remind-out"><span>{pick.name}</span><small>{pick.list}</small></Hold>}
      </div>}
      {!data.favorites.length && !editing && <>
        <Bar>START A LIST</Bar>
        <Stripes cols={1} blocks={[[...FAVORITE_KINDS.map((k) => (
          <div class="row" key={k}><button class="row-main" onClick={() => start(k)}><span class="row-name">{k}</span><span class="row-go" aria-hidden="true">›</span></button></div>
        )), <div class="row" key="+"><button class="row-main" onClick={() => setAdding(true)}><span class="row-name">+ Add your own</span></button></div>]]} />
      </>}
      <div class="shelf">
        {data.favorites.map((l, i) => editing
          ? <div class="shelf-tile edit" key={l.id} style={`background:${SHADES[i % SHADES.length]}`}>
            <input class="shelf-name" value={l.name} aria-label="List name"
              onChange={(e) => update({ ...data, favorites: data.favorites.map((x) => x.id === l.id ? { ...x, name: e.currentTarget.value.trim() || l.name } : x) })} />
            {sure === l.id
              ? <span class="shelf-sure" role="alert">Delete it with its {favoriteCount(l)} {favoriteCount(l) === 1 ? 'item' : 'items'}?
                <button onClick={() => { setSure(null); drop(l) }}>Delete</button><button onClick={() => setSure(null)}>Keep</button></span>
              : <button class="shelf-x" aria-label={`Delete ${l.name}`} onClick={() => (favoriteCount(l) ? setSure(l.id) : drop(l))}>✕</button>}
          </div>
          : <button class="shelf-tile" key={l.id} style={`background:${SHADES[i % SHADES.length]}`} onClick={() => open(l.id)}>
            <span>{l.name}</span><small>{favoriteCount(l)} {favoriteCount(l) === 1 ? 'item' : 'items'}</small>
          </button>)}
      </div>
      {adding && <AddPanel title="Add a list" onClose={() => setAdding(false)} onAdd={(name) => { setAdding(false); if (data.favorites.length) update(addFavoriteList(data, name)); else start(name) }} />}
    </Page>
  )
}

/** One favorites list: items, then subtitled groups under bars. */
export function FavList({ data, update, undoable, back, id, item, ctx }: FavProps & { id: string; /** The title to show first, when it was opened from a tool. */ item?: string; ctx: Ctx }) {
  const l = data.favorites.find((x) => x.id === id)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  // the one favorite whose tags are open, and the tags picked in the Add panel before it exists
  const [tagging, setTagging] = useState<string | null>(null)
  const [newTags, setNewTags] = useState<Tags>(NO_TAGS)
  const [pickingNew, setPickingNew] = useState(false)
  const [find, setFind] = useState('')
  /** Why what was typed wasn't taken: in the Add panel, and over the list while editing. */
  const [note, setNote] = useState('')
  const [said, setSaid] = useState('')
  // Opened from a tool: its title is brought into view and marked.
  useEffect(() => {
    if (!item) return
    const el = [...document.querySelectorAll<HTMLElement>('main [data-title]')].find((x) => x.dataset.title === item)
    el?.scrollIntoView({ block: 'center' })
    el?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }, [])
  if (!l) return <Page section="favorites" onBack={back} />
  const groups = l.groups ?? []
  const NONE = 'IN THIS LIST'
  const r = ctx.r
  const toolOf = (x: string) => r.items.find((i) => i.kind === 'tool' && sameLink(i.link, favLink(id, x)))
  const typed = find.trim().toLowerCase()
  const has = (x: string) => !typed || x.toLowerCase().includes(typed)
  const anywhere = (d: Data, x: string) => { const now = d.favorites.find((y) => y.id === id)!; return [...now.items, ...(now.groups ?? []).flatMap((g) => g.items)].includes(x) }
  const rename = (x: string, at: number, to: string, group?: string) => {
    setSaid('')
    const name = to.trim(), d = renameFavoriteAt(data, id, at, name, group)
    if (d !== data) { update(withR(d, (r) => renameFavTool(r, id, x, name))); return }
    if (name && name !== x) setSaid(`${name} is already in ${favoriteIn(data, id, name)}, so ${x} kept its name.`)
  }
  // The tool goes only when the title is gone from the whole list.
  const remove = (x: string, at: number, group?: string) => {
    const d = removeFavoriteAt(data, id, at, group)
    undoable(anywhere(d, x) ? d : withR(d, (r) => dropFavTools(r, id, x)), `${x} deleted`)
  }
  const moveTo = (x: string, from: string | undefined, to: string) => update(moveFavoriteTo(data, id, x, from, to || undefined))
  const rows = (items: string[], group?: string) => editing
    ? <div class="plain">{items.map((x, i) => has(x) && (
      <div class="row edit" key={`${x}:${i}`}>
        <input class="edit-name" value={x} aria-label="Name" onChange={(e) => { const to = e.currentTarget.value; e.currentTarget.value = x; rename(x, i, to, group) }} />
        {groups.length > 0 && <LateSelect value={group ?? ''} label={`Subtitle for ${x}`} onPick={(v) => moveTo(x, group, v)}>
          <option value="">No subtitle</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </LateSelect>}
        <button class="x" disabled={i === 0 || !!typed} aria-label={`Move ${x} up`} onClick={() => update(moveFavorite(data, id, x, -1, group))}>↑</button>
        <button class="x" disabled={i === items.length - 1 || !!typed} aria-label={`Move ${x} down`} onClick={() => update(moveFavorite(data, id, x, 1, group))}>↓</button>
        <button class="x" aria-label={`Delete ${x}`} onClick={() => remove(x, i, group)}>✕</button>
      </div>))}</div>
    : <Stripes cols={1} blocks={[items.filter(has).map((x) => {
      // tap to tag this one thing; what it's a tool for shows small on the right
      const names = tagNames(r, tagsOf(r, toolOf(x)))
      return (
        <div class={`row${x === item ? ' found' : ''}`} key={x} data-title={x}>
          <Hold text={x} class="row-main" onTap={() => setTagging(x)}>
            <span class="row-name">{x}</span><span class={`row-small${names.length ? '' : ' faint'}`}>{names.join(', ') || '+'}</span>
          </Hold>
        </div>
      )
    })]} />
  const subtitle = (g: NonNullable<FavoriteList['groups']>[number], i: number) => editing
    ? <div class="bar"><input class="bar-input" value={g.name} aria-label="Subtitle" onChange={(e) => update(renameFavoriteGroup(data, id, g.id, e.currentTarget.value))} />
      <button class="bar-link" disabled={i === 0} aria-label={`Move ${g.name} up`} onClick={() => update(moveFavoriteGroup(data, id, g.id, -1))}>↑</button>
      <button class="bar-link" disabled={i === groups.length - 1} aria-label={`Move ${g.name} down`} onClick={() => update(moveFavoriteGroup(data, id, g.id, 1))}>↓</button>
      <button class="bar-link" aria-label={`Take away ${g.name}`} onClick={() => undoable(ungroupFavorites(data, id, g.id), g.items.length ? `${g.name} taken away. Its titles are in the list` : `${g.name} taken away`)}>✕</button></div>
    : <Bar>{g.name.toUpperCase()}</Bar>
  return (
    <Page section="favorites" title={l.name} onBack={back}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>}>
      {favoriteCount(l) > 20 && <div class="plain"><input class="field" type="search" value={find} placeholder="Find" aria-label={`Find in ${l.name}`} onInput={(e) => setFind(e.currentTarget.value)} /></div>}
      {said && <p class="add-note" role="alert">{said}</p>}
      {l.items.some(has) && (groups.length ? <><Bar>{NONE}</Bar>{rows(l.items)}</> : <div class="first-rows">{rows(l.items)}</div>)}
      {typed && !l.items.some(has) && !groups.some((g) => g.items.some(has)) && <p class="add-note">Nothing here has that in its name.</p>}
      {groups.map((g, i) => (!typed || g.items.some(has)) && (
        <Fragment key={g.id}>
          {subtitle(g, i)}
          {rows(g.items, g.id)}
        </Fragment>
      ))}
      {adding && <AddPanel lines asTyped note={note} title="Add" groups={[NONE, ...groups.map((g) => g.name)]} onClose={() => { setAdding(false); setNewTags(NO_TAGS); setNote('') }}
        extra={<div class="panel-label sub-pick">Is a tool for
          <button type="button" class="quiet-select inline tag-pick" onClick={() => setPickingNew(true)}>{tagNames(r, newTags).join(', ') || 'None'} ▾</button>
        </div>}
        onAdd={(typed, gname) => {
          let d = data
          const names = splitLines(typed), fresh = names.filter((n) => favoriteIn(data, id, n) === null), there = names.filter((n) => !fresh.includes(n))
          const where = there.length ? (there.length === 1 ? `${there[0]} is already in ${favoriteIn(data, id, there[0])}` : `${there.length} of these are already in ${l.name}`) : ''
          if (!fresh.length) { setNote(`${where}.`); return }
          const same = (x: string) => x.trim().toLowerCase() === gname.trim().toLowerCase()
          let g = groups.find((x) => same(x.name))
          if (gname && gname !== NONE && !g) {
            d = addFavoriteGroup(d, id, gname)
            g = d.favorites.find((x) => x.id === id)?.groups?.find((x) => same(x.name))
          }
          const tagged = newTags.pats.length + newTags.syms.length + newTags.feels.length > 0
          for (const name of fresh) d = tagged ? withR(addFavorite(d, id, name, g?.id), (r) => { const [r2, t] = linkTool(r, name, favLink(id, name)); return applyTags(r2, t, newTags) }) : addFavorite(d, id, name, g?.id)
          if (where) undoable(d, `Added ${fresh.length}. ${where}`); else update(d)
          setAdding(false)
          setNewTags(NO_TAGS)
          setNote('')
        }} />}
      {pickingNew && <PendingTags ctx={ctx} title="Is a tool for" tags={newTags} setTags={setNewTags} base={(r2) => ctx.set(r2)} onClose={() => setPickingNew(false)} />}
      {tagging && <ToolTagPanel ctx={ctx} title={`${tagging} · is a tool for`} tool={toolOf(tagging)}
        make={(base) => linkTool(base, tagging, favLink(id, tagging))} onClose={() => setTagging(null)} />}
    </Page>
  )
}
