import { Fragment } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { addWord, addWordCategory, editWord, moveWordTo, removeWord, removeWordCategory, renameWordCategory, setWordParent, wordAndInside, moveWordInside, type Word, type WordCategory } from '../model'
import { addItem, feelGroup, splitList, groupsOf, stripes, subgroupsOf, type Data2, type Kind } from './data'
import { Wheel } from './inner'
import { BodyPicker } from './bodyPage'
import { AddPanel, BigWord, FootBtn, Hold, Page, Panel } from './ui'
import { hasPassword } from '../store'
import { UrgentLink, peopleOf, setPeople } from './urgent'
import type { Screen } from './pages'
import { SECTIONS } from './theme'
import { BOX, Honey, RoundWord, SHADES, deep, tint } from './circles'
export { honeySlots } from './circles'

const isNum = (w: Word) => /^\d+$/.test(w.text.trim())

/** What the numbers can stand for, picked in the small dropdown over them. */
const SCALES = ['Pain', 'Too much', 'Energy']
const SCALE = 'ebbaloo-scale'

/** A number on its own, or with what it's about: "Pain 7 out of 10". */
export const scaled = (scale: string, n: string, top: string) => (scale ? `${scale}\n${n} out of ${top}` : n)

/** 0 to 10 in one row, shaded from light to dark plum. */
function NumberRow({ ws, guest }: { ws: Word[]; guest?: boolean }) {
  const show = useContext(BigWord)
  const [scale, setScale] = useState(() => { const s = guest ? '' : localStorage.getItem(SCALE) ?? ''; return SCALES.includes(s) ? s : '' })
  const top = String(Math.max(...ws.map((w) => Number(w.text))))
  return <>
    <div class="num-scale"><span class="row-pick"><select class="quiet-select" value={scale} aria-label="What the numbers are for"
      onChange={(e) => { setScale(e.currentTarget.value); if (!guest) localStorage.setItem(SCALE, e.currentTarget.value) }}>
      <option value="">Just the number</option>
      {SCALES.map((s) => <option key={s} value={s}>{s}</option>)}
    </select></span></div>
    <div class="num-row" style={`grid-template-columns:repeat(${ws.length},1fr)`}>
      {ws.map((w, i) => {
        const k = ws.length > 1 ? i / (ws.length - 1) : 1
        const say = scaled(scale, w.text.trim(), top)
        return <Hold key={w.id} text={say} class="num" onTap={() => show(say)}
          style={`background:color-mix(in srgb, var(--c) ${Math.round(12 + k * 88)}%, #fff);color:${k > 0.75 ? '#fff' : '#2c211d'}`}>{w.text}</Hold>
      })}
    </div>
  </>
}

/** The person's own groups to show on the lock screen, kept outside the password (see LockScreen). Only the ones they ticked. */
const LOCK_WORDS = 'ebbaloo-lock-words'
export const lockWordsOf = (d: Data2): WordCategory[] => (d.words ?? []).filter((c) => d.redesign?.lockWords?.includes(c.id))
export function setLockWords(cats: WordCategory[]) {
  try { if (cats.length) localStorage.setItem(LOCK_WORDS, JSON.stringify(cats)); else localStorage.removeItem(LOCK_WORDS) } catch { /* they're still in the app itself */ }
}
export function lockWords(): WordCategory[] {
  try {
    const xs = JSON.parse(localStorage.getItem(LOCK_WORDS) ?? '[]')
    return Array.isArray(xs) ? xs.filter((c) => typeof c?.id === 'string' && typeof c.name === 'string' && Array.isArray(c.words) && c.words.every((w: Word) => typeof w?.id === 'string' && typeof w.text === 'string')) : []
  } catch { return [] }
}
/** The lock screen's words: the person's ticked groups first, then the starter ones, except any with the same name. */
export const wordsOnLock = (d: Data2, mine: WordCategory[]): Data2 => {
  const name = (c: WordCategory) => c.name.trim().toLowerCase()
  return { ...d, words: [...mine, ...(d.words ?? []).filter((c) => !mine.some((m) => name(m) === name(c) || m.id === c.id))] }
}

/** The last thing typed, so it can be shown again or changed. Gone once the app closes. */
let typed = ''

/** On the lock screen: what one person typed isn't left there for the next. */
export const clearTyped = () => { typed = '' }

/** Type anything and show it filling the screen. */
function TypePanel({ onClose, onKeep }: { onClose: () => void; /** Saves what's typed as one of the words. */ onKeep?: (text: string) => void }) {
  const show = useContext(BigWord)
  const [text, setText_] = useState(typed)
  const setText = (t: string) => { typed = t; setText_(t) }
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { box.current?.focus(); box.current?.select() }, [])
  return (
    <Panel title="Type" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { show(text.trim()); onClose() } }}>
        <textarea ref={box} class="field type-box" rows={3} value={text} autoFocus aria-label="What to show"
          onInput={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) { show(text.trim()); onClose() } } }} />
        <button class="btn-solid wide" disabled={!text.trim()}>Show big</button>
        {onKeep && <button type="button" class="plain-add type-keep" disabled={!text.trim()} onClick={() => onKeep(text.trim())}>Save as a word</button>}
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
  return <div class="word-wheel"><Wheel onWord={(_, word) => show(phrase('I feel', word))} say={(word) => phrase('I feel', word)} /></div>
}

/** The body among the words, the same as the Body page: tap an area, then a word shows big. */
function WordBody() {
  const show = useContext(BigWord)
  return <div class="word-body"><BodyPicker onWord={show} /></div>
}

/**
 * The whole phrase for a group named like "I need" or "I feel": Quiet shows big as "I need quiet".
 * A word that already starts with the group's words stays as it is.
 */
export function phrase(lead: string | undefined, word: string): string {
  const w = word.trim()
  // A question or a request is whole already ("Can I go to the library?"): "I need can I go" isn't.
  if (/\?$/.test(w) || /^(can|could|would|will|may|please|don['\u2019]?t|do not|no|stop|i|i['\u2019]\w+)\b/i.test(w)) return w
  if (!lead || !/^I\s/i.test(lead.trim()) || w.toLowerCase().startsWith(lead.trim().toLowerCase())) return w
  const head = lead.trim().replace(/^i\b/, 'I')
  // Keep I and short capitals like TV as they are.
  const first = w.split(/\s+/)[0]
  const lower = first === 'I' || /^I'/.test(first) || (first.length > 1 && first === first.toUpperCase()) ? w : w.charAt(0).toLowerCase() + w.slice(1)
  return `${head} ${lower}`
}

/** A Word Help group's words as circles, all one shade of plum. Tapping one shows the whole phrase big. */
function WordCircles({ ws, label, path, setPath }: { ws: Word[]; label: string; path: string[]; setPath: (p: string[]) => void }) {
  const show = useContext(BigWord)
  const ids = new Set(ws.map((w) => w.id))
  // A word inside a word that's gone counts as on top.
  const parentOf = (w: Word) => (w.parent && ids.has(w.parent) ? w.parent : undefined)
  const inside = (id: string) => ws.filter((w) => parentOf(w) === id).length
  const here = [...path].reverse().find((id) => ids.has(id))
  const at = ws.find((w) => w.id === here)
  const circles = ws.filter((w) => parentOf(w) === here).map((w) => {
    const n = inside(w.id)
    return { text: w.text, bg: tint('#7A4E68', 24), dots: n, say: phrase(label, w.text),
      tap: () => (n ? setPath([...path.slice(0, path.indexOf(here ?? '') + 1), w.id]) : show(phrase(label, w.text))) }
  })
  // Words inside words open like the Feelings Wheel: the open word goes to the corner, its words come out after it.
  if (at) return <Honey pills label={at.text} circles={[{ text: at.text, bg: deep('#7A4E68'), dark: true, tap: () => setPath(path.slice(0, path.indexOf(at.id))) }, ...circles]} />
  return <Honey pills label={label} circles={circles} />
}

/** Several words typed at once, split at semicolons: "Sam; Alex; Jo" is three words. */
export const splitWords = splitList

/** Words in tree order (each word, then the words inside it), with how deep each one is. */
export function wordTree(ws: Word[]): { w: Word; depth: number }[] {
  const ids = new Set(ws.map((w) => w.id))
  const out: { w: Word; depth: number }[] = []
  const walk = (parent: string | undefined, depth: number) => {
    for (const w of ws) if ((w.parent && ids.has(w.parent) ? w.parent : undefined) === parent && !out.some((o) => o.w.id === w.id)) {
      out.push({ w, depth }); walk(w.id, depth + 1)
    }
  }
  walk(undefined, 0)
  return out
}

/**
 * Triggers or Tools like the Feelings Wheel: the person's own groups in a ring round "Triggers" or "Tools".
 * Tapping a group puts it in the corner and its words come out as circles; each stripe (subgroup) gets its own shade.
 * Tapping the corner circle goes back.
 */
function KindWheel({ data, kind, group, setGroup }: { data: Data2; kind: Kind; group: string | null; setGroup: (g: string | null) => void }) {
  const show = useContext(BigWord)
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
        <span class="fw-mid" aria-hidden="true">{kind === 'trigger' ? 'Triggers' : 'Tools'}</span>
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
  'link:triggers': ['Triggers', SECTIONS.triggers.color],
  'link:tools': ['Tools', SECTIONS.tools.color],
}

/**
 * Every group and link as a tab (Stellyn picked tabs, 2026-12-23). The open tab's words show below as circles;
 * the last one open is remembered.
 * The I feel group holds the Feelings Wheel, so Feel only gets its own circle when there's no such group.
 */
/** The tabs shown: every group and link, but Feel only when there's no I feel group. */
const tabIds = (data: Data2, order: string[]) => {
  const feel = feelGroup(data.words ?? [])?.id
  return order.filter((id) => !(id === 'link:feelings' && feel))
}

/** The open tab and, on After or Helps, the open group. Kept in WordHelp so Add knows where you are. */
interface Where { open: string | null; setOpen: (id: string) => void; group: string | null; setGroup: (g: string | null) => void
  /** The words opened on a word tab, outermost first (Home, then Sam). */
  path: string[]; setPath: (p: string[]) => void }

function Doors({ data, order, where, guest }: { data: Data2; order: string[]; where: Where; guest?: boolean }) {
  const cats = data.words ?? []
  const feel = feelGroup(cats)?.id
  const ids = tabIds(data, order)
  const { open, setOpen, group, setGroup, path, setPath } = where
  const look = (id: string): [string, string] => isLink(id) ? DOOR[id] : [cats.find((c) => c.id === id)?.name ?? '', id === feel ? SECTIONS.feelings.color : SECTIONS.words.color]
  const c = open && !isLink(open) ? cats.find((x) => x.id === open) : undefined
  const top = c ? c.words.filter((w) => !w.parent || !c.words.some((x) => x.id === w.parent)) : []
  const nums = top.filter(isNum), rest = c ? c.words.filter((w) => !nums.includes(w)) : []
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
    {open === 'link:triggers' && <KindWheel key="t" data={data} kind="trigger" group={group} setGroup={setGroup} />}
    {open === 'link:tools' && <KindWheel key="g" data={data} kind="tool" group={group} setGroup={setGroup} />}
    {c && <>
      {c.id === feel && <WordWheel />}
      {nums.length > 0 && <NumberRow ws={nums} guest={guest} />}
      {rest.length > 0 && <WordCircles ws={rest} label={c.name} path={path} setPath={setPath} />}
    </>}
  </>
}

export function WordHelp({ data, update, undoable, back, guest }: { data: Data2; update: (d: Data2) => void; undoable: (d: Data2, t: string) => void; back: () => void
  /** On the lock screen: the starter words and any groups ticked to show there, with nothing to change. */
  guest?: boolean }) {
  const cats = data.words ?? []
  useEffect(() => { if (guest) { clearTyped(); return clearTyped } }, [])
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [typing, setTyping] = useState(false)
  const [newGroup, setNewGroup] = useState('')
  const order = wordOrder(cats.map((c) => c.id), cats.map((c) => c.name), data.redesign?.wordOrder).filter((id) => !guest || (id !== 'link:triggers' && id !== 'link:tools'))
  const ids = tabIds(data, order)
  const [openRaw, setOpenRaw] = useState<string | null>(() => (guest ? null : localStorage.getItem(OPEN)))
  const open = openRaw && ids.includes(openRaw) ? openRaw : ids[0] ?? null
  const [group, setGroup] = useState<string | null>(null)
  const [path, setPath] = useState<string[]>([])
  const where: Where = { open, group, setGroup, path, setPath, setOpen: (id) => { setOpenRaw(id); setGroup(null); setPath([]); if (!guest) localStorage.setItem(OPEN, id) } }
  // Add starts where you are: on a word tab, that group; on After or Helps, a trigger or tool in the open group.
  const addKind: Kind | null = open === 'link:triggers' ? 'trigger' : open === 'link:tools' ? 'tool' : null
  const openCat = cats.find((c) => c.id === open)
  // Add starts inside the word that's open, if one is.
  const [inside, setInside] = useState('')
  const startAdd = () => { setInside([...path].reverse().find((id) => openCat?.words.some((w) => w.id === id)) ?? ''); setAdding(true) }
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
  const [keeping, setKeeping] = useState('')
  const footer = guest ? <FootBtn onClick={() => setTyping(true)}>Type</FootBtn> : editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
    : <><FootBtn onClick={() => setTyping(true)}>Type</FootBtn><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => { setKeeping(''); startAdd() }}>Add</FootBtn></>
  // Links next to each other share a row.
  const runs: (string | LinkId[])[] = []
  for (const id of order) {
    const lastRun = runs[runs.length - 1]
    if (isLink(id) && !editing && Array.isArray(lastRun)) lastRun.push(id)
    else runs.push(isLink(id) && !editing ? [id] : id)
  }
  return (
    <Page section="words" onBack={back} footer={footer} answers={data.redesign?.bigAnswers}>
      {!editing && <Doors data={data} order={order} where={where} guest={guest} />}
      {!editing && !guest && data.redesign && <UrgentLink people={peopleOf(data.redesign)} onPeople={(people) => update({ ...data, redesign: setPeople(data.redesign!, people) })} />}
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
            {hasPassword() && data.redesign && <label class="row check word-lock">
              <input type="checkbox" checked={!!data.redesign.lockWords?.includes(c.id)} onChange={() => {
                const on = data.redesign!.lockWords ?? []
                update({ ...data, redesign: { ...data.redesign!, lockWords: on.includes(c.id) ? on.filter((x) => x !== c.id) : [...on, c.id] } })
              }} />
              <span>Also show on the lock screen<small>Anyone holding this device can read them, without your password</small></span>
            </label>}
            <div class="plain">{wordTree(c.words).map(({ w, depth }) => {
              const sibs = c.words.filter((x) => (x.parent ?? '') === (w.parent ?? ''))
              const wi = sibs.indexOf(w)
              const can = c.words.filter((x) => !wordAndInside(c.words, w.id).includes(x.id))
              return (
                <div class={`row edit${depth ? ' in' : ''}`} key={w.id} style={depth > 1 ? `padding-left:${(depth - 1) * 12}px` : undefined}>
                  {depth > 0 && <span class="edit-inside" aria-hidden="true">↳</span>}
                  <textarea class="edit-name" rows={w.text.includes('\n') ? 2 : 1} value={w.text} aria-label="Word"
                    onChange={(e) => update(editWord(data, c.id, w.id, e.currentTarget.value, w.glyph))} />
                  {/* One dropdown moves a word to another group, or inside another word of this group, or back out. */}
                  <select class="edit-group" value={w.parent ? `in:${w.parent}` : c.id} aria-label="Group or inside"
                    onChange={(e) => {
                      const v = e.currentTarget.value
                      update(v.startsWith('in:') ? setWordParent(data, c.id, w.id, v.slice(3)) : v === c.id ? setWordParent(data, c.id, w.id) : moveWordTo(data, c.id, w.id, v))
                    }}>
                    <optgroup label="Group">{cats.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</optgroup>
                    {can.length > 0 && <optgroup label="Inside">{can.map((x) => <option key={x.id} value={`in:${x.id}`}>{x.text}</option>)}</optgroup>}
                  </select>
                  <button class="x" disabled={wi === 0} onClick={() => update(moveWordInside(data, c.id, w.id, -1))} aria-label={`Move ${w.text} up`}>↑</button>
                  <button class="x" disabled={wi === sibs.length - 1} onClick={() => update(moveWordInside(data, c.id, w.id, 1))} aria-label={`Move ${w.text} down`}>↓</button>
                  <button class="x" onClick={() => undoable(removeWord(data, c.id, w.id), `${w.text} deleted`)} aria-label={`Delete ${w.text}`}>✕</button>
                </div>
              )
            })}</div>
          </Fragment>
        )
      })}
      {editing && <form class="bar new-group" onSubmit={(e) => { e.preventDefault(); addGroup() }}>
        <input class="bar-input" value={newGroup} placeholder="NEW GROUP" aria-label="New group name" onInput={(e) => setNewGroup(e.currentTarget.value)} />
        <button class="bar-link" disabled={!newGroup.trim()} aria-label="Add group">+ Add</button>
      </form>}
      {editing && data.redesign && <label class="row check word-lock">
        <input type="checkbox" checked={!!data.redesign.bigAnswers} onChange={(e) => update({ ...data, redesign: { ...data.redesign!, bigAnswers: e.currentTarget.checked || undefined } })} />
        <span>Yes and No under big words<small>Then a big word closes by holding it, not with a tap</small></span>
      </label>}
      {typing && <TypePanel onClose={() => setTyping(false)} onKeep={guest || !cats.length ? undefined : (t) => { setTyping(false); setKeeping(t); startAdd() }} />}
      {adding && addKind && !keeping && data.redesign && <AddPanel title={addKind === 'trigger' ? 'Add a trigger' : 'Add a tool'} placeholder="Name; another; another"
        groups={groupsOf(data.redesign, addKind)} group={group ?? undefined} subsOf={(g) => subgroupsOf(data.redesign!, addKind, g)}
        onClose={() => setAdding(false)}
        onAdd={(name, g, sub) => {
          let r2 = data.redesign!
          for (const n of splitWords(name)) [r2] = addItem(r2, addKind, n, g, sub)
          update({ ...data, redesign: r2 })
          if (!group || group !== g) setGroup(g)
          setAdding(false)
        }} />}
      {adding && (!addKind || keeping) && <AddPanel title="Add a word" name={keeping} placeholder="Word; another; another" groups={cats.map((c) => c.name.toUpperCase())} group={openCat?.name.toUpperCase()} onClose={() => setAdding(false)}
        extra={openCat && openCat.words.length > 0 && <label class="panel-label sub-pick">Inside
          <select class="quiet-select inline" value={inside} onChange={(e) => setInside(e.currentTarget.value)}>
            <option value="">Nothing</option>
            {wordTree(openCat.words).map(({ w, depth }) => <option key={w.id} value={w.id}>{'\u2003'.repeat(depth) + w.text}</option>)}
          </select>
        </label>}
        onAdd={(text, group) => {
          let d = data
          let cat = cats.find((c) => c.name.toUpperCase() === group)
          if (!cat) {
            d = addWordCategory(d, group.charAt(0) + group.slice(1).toLowerCase())
            cat = (d.words ?? []).find((c) => c.name.toUpperCase() === group)
          }
          // Inside only counts in the group it belongs to.
          if (cat) {
            for (const t of keeping && text === keeping ? [text] : splitWords(text)) d = addWord(d, cat.id, t, cat.id === openCat?.id ? inside || undefined : undefined)
            update(d)
          }
          setAdding(false)
        }} />}
    </Page>
  )
}
