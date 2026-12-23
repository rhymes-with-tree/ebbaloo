import { Fragment } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { addWord, addWordCategory, editWord, moveWord, moveWordTo, removeWord, removeWordCategory, renameWordCategory, type Word } from '../model'
import { feelGroup, groupsOf, stripes, type Data2, type Kind } from './data'
import { Wheel } from './inner'
import { BodyPicker } from './bodyPage'
import { AddPanel, BigWord, FootBtn, Hold, Page, Panel } from './ui'
import type { Screen } from './pages'
import { SECTIONS } from './theme'

const isNum = (w: Word) => /^\d+$/.test(w.text.trim())

/** 0 to 10 in one row, shaded from light to dark plum. */
function NumberRow({ ws }: { ws: Word[] }) {
  const show = useContext(BigWord)
  return (
    <div class="num-row" style={`grid-template-columns:repeat(${ws.length},1fr)`}>
      {ws.map((w, i) => {
        const k = ws.length > 1 ? i / (ws.length - 1) : 1
        return <Hold key={w.id} text={w.text} class="num" onTap={() => show(w.text)}
          style={`background:color-mix(in srgb, var(--c) ${Math.round(12 + k * 88)}%, #fff);color:${k > 0.45 ? '#fff' : 'var(--ink)'}`} />
      })}
    </div>
  )
}

/** Type anything and show it filling the screen. */
function TypePanel({ onClose }: { onClose: () => void }) {
  const show = useContext(BigWord)
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { box.current?.focus() }, [])
  return (
    <Panel title="Type" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { show(text.trim()); onClose() } }}>
        <textarea ref={box} class="field type-box" rows={3} value={text} autoFocus aria-label="What to show"
          onInput={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) { show(text.trim()); onClose() } } }} />
        <button class="btn-solid wide" disabled={!text.trim()}>Show big</button>
      </form>
    </Panel>
  )
}


/** The other pages Word Help links to. They sit among the groups and move up and down like them. */
const LINKS = {
  'link:feelings': { name: 'Feelings Wheel', color: SECTIONS.feelings.color, to: { name: 'feelings' } as Screen },
  'link:body': { name: 'Body', color: SECTIONS.symptoms.color, to: { name: 'body' } as Screen },
  'link:triggers': { name: 'Triggers', color: SECTIONS.triggers.color, to: { name: 'list', kind: 'trigger' } as Screen },
  'link:tools': { name: 'Tools', color: SECTIONS.tools.color, to: { name: 'tools' } as Screen },
}
type LinkId = keyof typeof LINKS
const isLink = (id: string): id is LinkId => id in LINKS

/** Groups and links in page order: the saved order, with any new groups after the last group. */
export function wordOrder(catIds: string[], catNames: string[], saved?: string[]): string[] {
  if (!saved) {
    const feel = catNames.findIndex((n) => /feel/i.test(n))
    const out = [...catIds]
    out.splice(feel >= 0 ? feel + 1 : out.length, 0, 'link:feelings', 'link:body')
    return [...out, 'link:triggers', 'link:tools']
  }
  const out = saved.filter((id) => isLink(id) || catIds.includes(id))
  // Body came later: it goes in next to the Feelings Wheel.
  if (!out.includes('link:body') && out.includes('link:feelings')) out.splice(out.indexOf('link:feelings') + 1, 0, 'link:body')
  for (const k of Object.keys(LINKS)) if (!out.includes(k)) out.push(k)
  const missing = catIds.filter((id) => !out.includes(id))
  if (missing.length) {
    const last = out.reduce((at, id, i) => (isLink(id) ? at : i), -1)
    out.splice(last + 1, 0, ...missing)
  }
  return out
}

/** The Feelings Wheel among the words: tapping one of its words shows it big, like any other word here. */
function WordWheel() {
  const show = useContext(BigWord)
  return <div class="word-wheel"><Wheel onWord={(_, word) => show(phrase('I feel', word))} /></div>
}

/** The body among the words, the same as the Body page: tap an area, then a word shows big. */
function WordBody() {
  const show = useContext(BigWord)
  return <div class="word-body"><BodyPicker onWord={show} /></div>
}

/** Circle places are in a square this wide, scaled to the screen, like the Feelings Wheel. */
const BOX = 346
interface Round { text: string; x: number; y: number; r: number; size: number; bg: string; dark?: boolean; tap: () => void; h?: number }

/** One round word, level and easy to read; long words get smaller letters so they stay inside. Tap does tap, hold shows it big. */
function RoundWord({ text, x, y, r, size, bg, dark, tap, h = BOX }: Round) {
  // Fit the longest word, and keep a phrase to about two lines.
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length), Math.ceil(text.length / 2))
  const fs = Math.min(size, (2 * r * 0.84) / (longest * 0.56))
  const pc = (v: number) => `${((v / BOX) * 100).toFixed(2)}%`
  return (
    <Hold text={text} class="fw-circle round-word" onTap={tap}
      style={`left:${pc(x - r)};top:${((y - r) / h * 100).toFixed(2)}%;width:${pc(2 * r)};height:${((2 * r) / h * 100).toFixed(2)}%;font-size:${((fs / BOX) * 100).toFixed(2)}cqw;background:${bg};color:${dark ? '#fff' : '#2c211d'}`} />
  )
}

/** Places for circles packed like a honeycomb, three then two, as many rows as it takes. */
export function honeySlots(n: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let row = 0; out.length < n; row++) {
    const xs = row % 2 ? [116.5, 229.5] : [60, 173, 286]
    for (const x of xs) if (out.length < n) out.push({ x, y: 58 + row * 98 })
  }
  return out
}

const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, #fff)`
const deep = (c: string) => `color-mix(in srgb, ${c} 74%, #000)`

/** Circles packed together, in a box as tall as they need. */
function Honey({ circles, label }: { circles: Omit<Round, 'x' | 'y' | 'r' | 'size'>[]; label: string }) {
  const at = honeySlots(circles.length)
  const h = at.length ? at[at.length - 1].y + 58 : 0
  return (
    <div class="wheel honey" role="group" aria-label={label}>
      <div class="fw-box" style={`aspect-ratio:${BOX}/${h}`}>
        {circles.map((c, i) => <RoundWord key={c.text + i} {...c} x={at[i].x} y={at[i].y} h={h} r={54} size={c.dark ? 21 : 19} />)}
      </div>
    </div>
  )
}

/**
 * The whole phrase for a group named like "I need" or "I feel": Quiet shows big as "I need quiet".
 * A word that already starts with the group's words stays as it is.
 */
export function phrase(lead: string | undefined, word: string): string {
  const w = word.trim()
  if (!lead || !/^I\s/i.test(lead.trim()) || w.toLowerCase().startsWith(lead.trim().toLowerCase())) return w
  const head = lead.trim().replace(/^i\b/, 'I')
  // Keep I and short capitals like TV as they are.
  const first = w.split(/\s+/)[0]
  const lower = first === 'I' || /^I'/.test(first) || (first.length > 1 && first === first.toUpperCase()) ? w : w.charAt(0).toLowerCase() + w.slice(1)
  return `${head} ${lower}`
}

/** A Word Help group's words as circles, all one shade of plum. Tapping one shows the whole phrase big. */
function WordCircles({ ws, label }: { ws: Word[]; label: string }) {
  const show = useContext(BigWord)
  return <Honey label={label} circles={ws.map((w) => ({ text: w.text, bg: tint('#7A4E68', 24), tap: () => show(phrase(label, w.text)) }))} />
}

/** Shades for groups round the ring, all from the one section color. */
const SHADES = [62, 44, 78, 52, 70, 38, 58, 84]

/**
 * Triggers or Tools like the Feelings Wheel: the person's own groups in a ring round "After" or "Helps".
 * Tapping a group puts it in the corner and its words come out as circles; each stripe (subgroup) gets its own shade.
 * Tapping the corner circle goes back.
 */
function KindWheel({ data, kind }: { data: Data2; kind: Kind }) {
  const show = useContext(BigWord)
  const [group, setGroup] = useState<string | null>(null)
  const r = data.redesign
  if (!r) return null
  const color = kind === 'trigger' ? SECTIONS.triggers.color : SECTIONS.tools.color
  const groups = groupsOf(r, kind).filter((g) => r.items.some((x) => x.kind === kind && x.group === g))
  const name = (g: string) => (g.charAt(0) + g.slice(1).toLowerCase()).replace(/\bi\b/g, 'I')
  if (group && groups.includes(group)) {
    const stripes_ = stripes(r, kind, group)
    const words = stripes_.flatMap((items, si) => items.map((x) => ({ text: x.name, bg: tint(color, [30, 50, 68][si % 3]), tap: () => show(x.name) })))
    return <div style={`--c:${color}`}><Honey label={name(group)} circles={[{ text: name(group), bg: deep(color), dark: true, tap: () => setGroup(null) }, ...words]} /></div>
  }
  const n = groups.length
  const d = n <= 6 ? 116 : 128, rad = n <= 5 ? 52 : n <= 7 ? 46 : 40
  return (
    <div class="wheel" role="group" aria-label={kind === 'trigger' ? 'Triggers' : 'Tools'} style={`--c:${color}`}>
      <div class="fw-box">
        <span class="fw-mid" aria-hidden="true">{kind === 'trigger' ? 'After' : 'Helps'}</span>
        {groups.map((g, i) => {
          const a = (i / n) * 2 * Math.PI - Math.PI / 2
          return <RoundWord key={g} text={name(g)} x={BOX / 2 + d * Math.cos(a)} y={BOX / 2 + d * Math.sin(a)} r={rad} size={18}
            bg={tint(color, SHADES[i % SHADES.length])} tap={() => setGroup(g)} />
        })}
      </div>
    </div>
  )
}

const OPEN = 'tracker-words-open'

/** What each link is called on its tab, and its color. */
const DOOR: Record<LinkId, [string, string]> = {
  'link:feelings': ['Feel', SECTIONS.feelings.color],
  'link:body': ['Body', SECTIONS.symptoms.color],
  'link:triggers': ['After', SECTIONS.triggers.color],
  'link:tools': ['Helps', SECTIONS.tools.color],
}

/**
 * Every group and link as a tab (Stellyn picked tabs, 2026-12-23). The open tab's words show below as circles;
 * the last one open is remembered.
 * The I feel group holds the Feelings Wheel, so Feel only gets its own circle when there's no such group.
 */
function Doors({ data, order }: { data: Data2; order: string[] }) {
  const cats = data.words ?? []
  const feel = feelGroup(cats)?.id
  const ids = order.filter((id) => !(id === 'link:feelings' && feel))
  const [open, setOpenRaw] = useState<string | null>(() => {
    const saved = localStorage.getItem(OPEN)
    return saved && ids.includes(saved) ? saved : ids[0] ?? null
  })
  const setOpen = (id: string) => { setOpenRaw(id); localStorage.setItem(OPEN, id) }
  const look = (id: string): [string, string] => isLink(id) ? DOOR[id] : [cats.find((c) => c.id === id)?.name ?? '', id === feel ? SECTIONS.feelings.color : SECTIONS.words.color]
  const c = open && !isLink(open) ? cats.find((x) => x.id === open) : undefined
  const nums = c ? c.words.filter(isNum) : [], rest = c ? c.words.filter((w) => !isNum(w)) : []
  return <>
    <div class="word-tabs" role="tablist" aria-label="Word groups">
      {ids.map((id) => {
        const [name, color] = look(id)
        const on = id === open
        return <button key={id} role="tab" class={`word-tab${on ? ' on' : ''}`} aria-selected={on} onClick={() => setOpen(id)} style={`--d:${color}`}>{name}</button>
      })}
    </div>
    {open === 'link:feelings' && <WordWheel />}
    {open === 'link:body' && <WordBody />}
    {open === 'link:triggers' && <KindWheel key="t" data={data} kind="trigger" />}
    {open === 'link:tools' && <KindWheel key="g" data={data} kind="tool" />}
    {c && <>
      {c.id === feel && <WordWheel />}
      {nums.length > 0 && <NumberRow ws={nums} />}
      {rest.length > 0 && <WordCircles ws={rest} label={c.name} />}
    </>}
  </>
}

export function WordHelp({ data, update, undoable, back }: { data: Data2; update: (d: Data2) => void; undoable: (d: Data2, t: string) => void; back: () => void; go: (s: Screen) => void }) {
  const cats = data.words ?? []
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [typing, setTyping] = useState(false)
  const [newGroup, setNewGroup] = useState('')
  const order = wordOrder(cats.map((c) => c.id), cats.map((c) => c.name), data.redesign?.wordOrder)
  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= order.length) return
    const next = [...order];[next[i], next[j]] = [next[j], next[i]]
    if (data.redesign) update({ ...data, redesign: { ...data.redesign, wordOrder: next } })
  }
  const arrows = (i: number, name: string) => <>
    <button class="bar-link" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${name} up`}>↑</button>
    <button class="bar-link" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${name} down`}>↓</button>
  </>
  const addGroup = () => {
    const n = newGroup.trim()
    if (!n) return
    update(addWordCategory(data, n.charAt(0).toUpperCase() + n.slice(1).toLowerCase()))
    setNewGroup('')
  }
  const footer = editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
    : <><FootBtn onClick={() => setTyping(true)}>Type</FootBtn><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>
  // Links next to each other share a row.
  const runs: (string | LinkId[])[] = []
  for (const id of order) {
    const lastRun = runs[runs.length - 1]
    if (isLink(id) && !editing && Array.isArray(lastRun)) lastRun.push(id)
    else runs.push(isLink(id) && !editing ? [id] : id)
  }
  return (
    <Page section="words" onBack={back} footer={footer}>
      {!editing && <Doors data={data} order={order} />}
      {editing && runs.map((run) => {
        if (Array.isArray(run)) return null
        const i = order.indexOf(run)
        if (isLink(run)) return (
          <div class="bar link-edit" key={run} style={`background:${LINKS[run].color}`}><span>{LINKS[run].name}</span><span>{arrows(i, LINKS[run].name)}</span></div>
        )
        const c = cats.find((x) => x.id === run)!
        return (
          <Fragment key={c.id}>
            <div class="bar"><input class="bar-input" value={c.name.toUpperCase()} aria-label="Group name"
                  onChange={(e) => update(renameWordCategory(data, c.id, e.currentTarget.value))} />
                  {arrows(i, c.name)}
                  <button class="bar-link" onClick={() => undoable(removeWordCategory(data, c.id), `${c.name} deleted`)} aria-label={`Delete ${c.name}`}>✕</button></div>
            <div class="plain">{c.words.map((w, wi) => (
                <div class="row edit" key={w.id}>
                  <textarea class="edit-name" rows={w.text.includes('\n') ? 2 : 1} value={w.text} aria-label="Word"
                    onChange={(e) => update(editWord(data, c.id, w.id, e.currentTarget.value, w.glyph))} />
                  <select class="edit-group" value={c.id} aria-label="Group" onChange={(e) => update(moveWordTo(data, c.id, w.id, e.currentTarget.value))}>
                    {cats.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <button class="x" disabled={wi === 0} onClick={() => update(moveWord(data, c.id, w.id, -1))} aria-label={`Move ${w.text} up`}>↑</button>
                  <button class="x" disabled={wi === c.words.length - 1} onClick={() => update(moveWord(data, c.id, w.id, 1))} aria-label={`Move ${w.text} down`}>↓</button>
                  <button class="x" onClick={() => undoable(removeWord(data, c.id, w.id), `${w.text} deleted`)} aria-label={`Delete ${w.text}`}>✕</button>
                </div>
              ))}</div>
          </Fragment>
        )
      })}
      {editing && <form class="bar new-group" onSubmit={(e) => { e.preventDefault(); addGroup() }}>
        <input class="bar-input" value={newGroup} placeholder="NEW GROUP" aria-label="New group name" onInput={(e) => setNewGroup(e.currentTarget.value)} />
        <button class="bar-link" disabled={!newGroup.trim()} aria-label="Add group">+ Add</button>
      </form>}
      {typing && <TypePanel onClose={() => setTyping(false)} />}
      {adding && <AddPanel title="Add a word" groups={cats.map((c) => c.name.toUpperCase())} onClose={() => setAdding(false)}
        onAdd={(text, group) => {
          let d = data
          let cat = cats.find((c) => c.name.toUpperCase() === group)
          if (!cat) {
            d = addWordCategory(d, group.charAt(0) + group.slice(1).toLowerCase())
            cat = (d.words ?? []).find((c) => c.name.toUpperCase() === group)
          }
          if (cat) update(addWord(d, cat.id, text))
          setAdding(false)
        }} />}
    </Page>
  )
}
