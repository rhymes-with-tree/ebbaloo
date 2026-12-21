import { Fragment } from 'preact'
import { useContext, useState } from 'preact/hooks'
import { addWord, addWordCategory, editWord, moveWord, moveWordTo, removeWord, removeWordCategory, renameWordCategory, type Data, type Word } from '../model'
import { AddPanel, Bar, BigWord, FootBtn, Page } from './ui'

const isNum = (w: Word) => /^\d+$/.test(w.text.trim())

/** A word button: tap shows it filling the screen in Word Help plum (line breaks kept). */
function WordBtn({ w }: { w: Word }) {
  const show = useContext(BigWord)
  return <button class="big-btn word" onClick={() => show(w.text)}>{w.text}</button>
}

/** 0 to 10 in one row, shaded from light to dark plum. */
function NumberRow({ ws, all = ws }: { ws: Word[]; all?: Word[] }) {
  const show = useContext(BigWord)
  return (
    <div class="num-row" style={`grid-template-columns:repeat(${ws.length},1fr)`}>
      {ws.map((w) => {
        const at = all.indexOf(w), k = all.length > 1 ? at / (all.length - 1) : 1
        return <button key={w.id} class="num" onClick={() => show(w.text)}
          style={`background:color-mix(in srgb, var(--c) ${Math.round(12 + k * 88)}%, #fff);color:${k > 0.45 ? '#fff' : 'var(--ink)'}`}>{w.text}</button>
      })}
    </div>
  )
}

/** A group's words split into its smaller clusters: a word marked as starting a new group or row begins the next one. */
function clusters(ws: Word[]): Word[][] {
  const out: Word[][] = []
  for (const w of ws) {
    if (!out.length || w.group || w.space) out.push([w]); else out[out.length - 1].push(w)
  }
  return out
}

const CLOSED = 'tracker-words-closed'
const readClosed = (): string[] => { try { return JSON.parse(localStorage.getItem(CLOSED) ?? '[]') } catch { return [] } }

export function WordHelp({ data, update, undoable, back, openWheel }: { data: Data; update: (d: Data) => void; undoable: (d: Data, t: string) => void; back: () => void; openWheel: () => void }) {
  const cats = data.words ?? []
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [closed, setClosed] = useState(readClosed)
  const [newGroup, setNewGroup] = useState('')
  const flip = (id: string) => {
    const next = closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id]
    setClosed(next)
    localStorage.setItem(CLOSED, JSON.stringify(next))
  }
  const addGroup = () => {
    const n = newGroup.trim()
    if (!n) return
    update(addWordCategory(data, n.charAt(0).toUpperCase() + n.slice(1).toLowerCase()))
    setNewGroup('')
  }
  const footer = editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
    : <><FootBtn onClick={() => setEditing(true)}>Edit</FootBtn><FootBtn onClick={() => setAdding(true)}>Add</FootBtn></>
  return (
    <Page section="words" onBack={back} footer={footer}>
      {cats.map((c, ci) => {
        const wheelHere = !editing && (/feel/i.test(c.name) ? cats.findIndex((x) => /feel/i.test(x.name)) === ci : ci === cats.length - 1 && !cats.some((x) => /feel/i.test(x.name)))
        return (
          <Fragment key={c.id}>
            {editing
              ? <div class="bar"><input class="bar-input" value={c.name.toUpperCase()} aria-label="Group name"
                  onChange={(e) => update(renameWordCategory(data, c.id, e.currentTarget.value))} />
                  <button class="bar-link" onClick={() => undoable(removeWordCategory(data, c.id), `${c.name} deleted`)} aria-label={`Delete ${c.name}`}>✕</button></div>
              : <Bar onClick={() => flip(c.id)} right={<span class="bar-fold" aria-hidden="true">{closed.includes(c.id) ? '▸' : '▾'}</span>}>{c.name.toUpperCase()}</Bar>}
            {editing
              ? <div class="plain">{c.words.map((w, i) => (
                <div class="row edit" key={w.id}>
                  <textarea class="edit-name" rows={w.text.includes('\n') ? 2 : 1} value={w.text} aria-label="Word"
                    onChange={(e) => update(editWord(data, c.id, w.id, e.currentTarget.value, w.glyph))} />
                  <select class="edit-group" value={c.id} aria-label="Group" onChange={(e) => update(moveWordTo(data, c.id, w.id, e.currentTarget.value))}>
                    {cats.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <button class="x" disabled={i === 0} onClick={() => update(moveWord(data, c.id, w.id, -1))} aria-label={`Move ${w.text} up`}>↑</button>
                  <button class="x" disabled={i === c.words.length - 1} onClick={() => update(moveWord(data, c.id, w.id, 1))} aria-label={`Move ${w.text} down`}>↓</button>
                  <button class="x" onClick={() => undoable(removeWord(data, c.id, w.id), `${w.text} deleted`)} aria-label={`Delete ${w.text}`}>✕</button>
                </div>
              ))}</div>
              : !closed.includes(c.id) && clusters(c.words).map((ws, k) => {
                const n = ws.filter(isNum), o = ws.filter((w) => !isNum(w))
                return (
                  <div class={`word-cluster${k ? ' next' : ''}`} key={ws[0].id}>
                    {n.length > 0 && <NumberRow ws={n} all={c.words.filter(isNum)} />}
                    {o.length > 0 && <div class="big-btns">{o.map((w) => <WordBtn key={w.id} w={w} />)}</div>}
                  </div>
                )
              })}
            {wheelHere && <button class="wheel-link" onClick={openWheel}>Feelings Wheel ›</button>}
          </Fragment>
        )
      })}
      {editing && <form class="bar new-group" onSubmit={(e) => { e.preventDefault(); addGroup() }}>
        <input class="bar-input" value={newGroup} placeholder="NEW GROUP" aria-label="New group name" onInput={(e) => setNewGroup(e.currentTarget.value)} />
        <button class="bar-link" disabled={!newGroup.trim()} aria-label="Add group">+ Add</button>
      </form>}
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
