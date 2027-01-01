import { createContext, type ComponentChildren } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { SECTIONS, themeOf, type SectionId } from './theme'
import { SoundButton } from './sounds'
import { useFocusInside, useOverlay } from './overlay'
import { splitLines, splitList } from './data'

/** Shows a word filling the screen in the page's color (Word Help everywhere). */
export const BigWord = createContext<(text: string) => void>(() => {})

/** As big as fits: the longest word stays on one line, and all the lines fit the screen's height. */
export function bigSize(text: string, less = 0) {
  const W = Math.min(innerWidth, 900) - 56, H = innerHeight - 56 - less
  const words = text.split(/\s+/).filter(Boolean)
  const longest = Math.max(1, ...words.map((w) => w.length))
  let size = Math.min(140, W / (longest * 0.62))
  // shrink until the words wrap into lines that fit the height
  for (; size > 24; size -= 4) {
    const perLine = Math.max(1, Math.floor(W / (size * 0.62)))
    let lines = 0
    for (const para of text.split('\n')) {
      let cur = 0
      lines++
      for (const w of para.split(/\s+/).filter(Boolean)) {
        if (cur && cur + 1 + w.length > perLine) { lines++; cur = w.length } else cur += (cur ? 1 : 0) + w.length
      }
    }
    if (lines * size * 1.1 <= H) break
  }
  return Math.round(size)
}

/** A tinted page in one section's color, with its title on top and a footer fixed at the bottom. */
export function Page({ section, title, onBack, footer, children, sub, heading, answers }: {
  section: SectionId; title?: string; onBack?: () => void; footer?: ComponentChildren; children?: ComponentChildren; sub?: ComponentChildren
  /** In place of the title (the Journal's title box). */
  heading?: ComponentChildren
  /** Word Help, when it's switched on there: Yes and No under a big word, which then closes with a hold, not a tap. */
  answers?: boolean
}) {
  const [big, setBig] = useState<string | null>(null)
  useOverlay(big !== null, () => setBig(null))
  // The word that was tapped gets the focus back once the big one closes.
  const from = useRef<HTMLElement | null>(null)
  const showBig = (text: string) => { from.current = document.activeElement as HTMLElement | null; setBig(text) }
  useEffect(() => { if (big === null && from.current?.isConnected) from.current.focus({ preventScroll: true }); if (big === null) from.current = null }, [big])
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    // A new page: a screen reader reads its title, and Tab goes on from the top. A box that's ready for typing keeps the focus.
    if (history.state?.moved && !head.current?.closest('main')?.contains(document.activeElement)) head.current?.focus({ preventScroll: true })
  }, [section, title])
  return (
    <BigWord.Provider value={showBig}>
      <main class={`pg${footer ? ' has-foot' : ''}`} style={themeOf(section)}>
        <div class="pg-top">
          {onBack ? <button class="pg-back" onClick={onBack} aria-label="Back">‹</button> : <span />}
          <SoundButton />
        </div>
        {heading ?? <h1 class="pg-title" ref={head} tabIndex={-1}><Hold text={title ?? SECTIONS[section].name} class="title-hold" /></h1>}
        {sub}
        {children}
        {footer && <footer class="pg-foot">{footer}</footer>}
        {big !== null && answers && <BigAnswers text={big} show={setBig} />}
        {big !== null && !answers && <button class="big-word" style={`font-size:${bigSize(big)}px`} autoFocus onClick={() => setBig(null)}><span>{big}</span></button>}
      </main>
    </BigWord.Provider>
  )
}

/** How long to hold a big word to close it, when Yes and No are under it. */
const CLOSE_MS = 800
/**
 * A big word with Yes and No under it, for quick answers with the phone turned to someone. A tap on the word does nothing,
 * so whoever is looking at it can't land on the words behind; holding it closes it.
 */
function BigAnswers({ text, show }: { text: string; show: (t: string | null) => void }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const stop = () => { clearTimeout(timer.current); timer.current = undefined; setHolding(false) }
  const start = () => { setHolding(true); clearTimeout(timer.current); timer.current = window.setTimeout(() => show(null), CLOSE_MS) }
  useEffect(() => stop, [])
  return (
    <div class="big-word answers" role="dialog" aria-modal="true" aria-label={text}>
      <button class={`big-hold${holding ? ' holding' : ''}`} autoFocus style={`font-size:${bigSize(text, 170)}px`} aria-label={`${text}. Hold to close`}
        onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start() } }} onKeyUp={stop}
        // a screen reader's tap comes with no press before it
        onClick={(e) => { if (e.detail === 0) show(null) }}><span>{text}</span></button>
      <div class="big-foot">
        <button onClick={() => show('Yes')}>Yes</button>
        <span>Hold the words to close</span>
        <button onClick={() => show('No')}>No</button>
      </div>
    </div>
  )
}

/** A solid bar naming a group. Pass a section to color it like that section (on a pattern page, say). */
export function Bar({ children, section, right, onClick, open }: { children: ComponentChildren; section?: SectionId; right?: ComponentChildren; onClick?: () => void; /** For a bar that folds what's under it: whether it's open. */ open?: boolean }) {
  const style = section ? `--c:${SECTIONS[section].color}` : undefined
  // A heading under the page's title, so a screen reader can jump from bar to bar.
  return onClick
    ? <div role="heading" aria-level={2}><button class="bar bar-btn" style={style} aria-expanded={open} onClick={onClick}><span>{children}</span>{right}</button></div>
    : <div class="bar" style={style}><span role="heading" aria-level={2}>{children}</span>{right}</div>
}

/**
 * A dropdown that moves something. Picked with a finger or a mouse, it moves at once. From the keyboard, where every arrow
 * key is a pick, it waits for Enter or for leaving the box.
 */
export function LateSelect({ value, label, disabled, onPick, children }: { value: string; label: string; disabled?: boolean; onPick: (v: string) => void; children: ComponentChildren }) {
  const [waiting, setWaiting] = useState<string | null>(null)
  const keys = useRef(false)
  const go = (v: string | null, el: HTMLSelectElement) => { setWaiting(null); if (v !== null && v !== value) { el.value = value; onPick(v) } }
  return (
    <select class="edit-group" value={waiting ?? value} aria-label={label} disabled={disabled}
      onPointerDown={() => { keys.current = false }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && waiting !== null) { e.preventDefault(); go(waiting, e.currentTarget) }
        else if (e.key === 'Escape' && waiting !== null) { e.stopPropagation(); setWaiting(null) }
        else keys.current = true
      }}
      onChange={(e) => { const v = e.currentTarget.value; if (keys.current) setWaiting(v); else go(v, e.currentTarget) }}
      onBlur={(e) => go(waiting, e.currentTarget)}>{children}</select>
  )
}

/**
 * Text you can press and hold to show big. A short tap runs onTap. While held, a line under the
 * word fills, and at half a second the word fills the screen. On words that can be picked it takes a whole second, so a
 * finger that rests while picking still picks.
 */
export function Hold({ text, onTap, children, class: cls, style, pressed }: { text: string; onTap?: () => void; children?: ComponentChildren; class?: string; style?: string; /** For words that can be picked: whether this one is, for screen readers. */ pressed?: boolean }) {
  const show = useContext(BigWord)
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const stop = () => { clearTimeout(timer.current); setHolding(false) }
  return (
    <button
      class={`hold${holding ? ' holding' : ''}${pressed === undefined ? '' : ' slow'}${cls ? ` ${cls}` : ''}`}
      style={style}
      aria-pressed={pressed}
      onPointerDown={(e) => {
        fired.current = false
        start.current = { x: e.clientX, y: e.clientY }
        setHolding(true)
        timer.current = window.setTimeout(() => {
          fired.current = true
          setHolding(false)
          navigator.vibrate?.(30)
          show(text)
        }, pressed === undefined ? 500 : 1000)
      }}
      onPointerMove={(e) => {
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) stop()
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (!fired.current) onTap?.() }}
    >
      {children ?? text}
      <span class="hold-line" aria-hidden="true" />
    </button>
  )
}

/** Light stripes alternate between subgroups; rows inside a stripe have no lines between them. */
export function Stripes({ blocks, cols = 2, labels }: { blocks: ComponentChildren[][]; cols?: 1 | 2; /** A subgroup's name on top of its stripe. */ labels?: ComponentChildren[] }) {
  return (
    <div class="stripes">
      {blocks.map((rows, i) => [rows, labels?.[i]] as const).filter(([rows]) => rows.length).map(([rows, label], i) => (
        <div class={`stripe c${cols}${i % 2 === 0 ? ' on' : ''}`} key={i}>{label && <div class="stripe-label">{label}</div>}{rows}</div>
      ))}
    </div>
  )
}

/** A panel that slides up from the bottom. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  useOverlay(true, onClose)
  const box = useFocusInside()
  return (
    <div class="panel-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div class="panel" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <div class="panel-head"><span>{title}</span><button class="link" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>
  )
}

/** The hint on every Add box that takes several at once. */
export const MANY = 'Name; another; another'

/** Name plus "Which group?" (and, where lists have them, a small Subgroup dropdown), then Add. */
export function AddPanel({ title, groups, group: start, subsOf, onAdd, onClose, extra, top, placeholder = 'Name', name: startName = '', lines, asTyped, note }: {
  title: string; groups?: string[]; group?: string; placeholder?: string
  /** The name to start with (words picked in the Journal). */
  name?: string
  /** Shown above the name box (Patterns' pick-from-the-list dropdown). */
  top?: ComponentChildren
  /** A taller box that takes one thing on each line, for names that can have a semicolon in them. */
  lines?: boolean
  /** Keeps a new group's name as it's typed, for lists whose bars aren't in capitals in the data. */
  asTyped?: boolean
  /** Said under the box (that it's there already, say). */
  note?: string
  /** More to fill in before Add (Favorites' "Is a tool for"). */
  extra?: ComponentChildren
  /** The subgroups in a group. Given on lists that can have subgroups. */
  subsOf?: (group: string) => string[]
  onAdd: (name: string, group: string, subgroup?: string) => void; onClose: () => void
}) {
  const [name, setName] = useState(startName)
  const [group, setGroup] = useState(start ?? (groups?.length === 1 ? groups[0] : ''))
  const [newGroup, setNewGroup] = useState('')
  const [sub, setSub] = useState('')
  const [newSub, setNewSub] = useState('')
  const g = group === '+' ? (asTyped ? newGroup.trim() : newGroup.trim().toUpperCase()) : group
  const subs = subsOf && group !== '+' ? subsOf(group) : []
  const sg = sub === '+' ? newSub.trim() : subs.includes(sub) ? sub : ''
  // Where several can go in at once, the button says how many it will add.
  const count = lines ? splitLines(name).length : placeholder === MANY ? splitList(name).length : 1
  // No group is picked for them: it asks, so a new thing can't quietly land in the wrong one.
  const ok = name.trim() && (!groups || g)
  return (
    <Panel title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) onAdd(name.trim(), g, sg || undefined) }}>
        {top}
        {lines
          ? <textarea class="field lines-box" rows={3} value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="Name. One on each line" autoFocus={!top} aria-label="Names, one on each line" />
          : <input class="field" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder={placeholder} autoFocus={!top} aria-label={placeholder === MANY ? 'Name. A semicolon between several' : 'Name'} />}
        {note && <p class="add-note" role="alert">{note}</p>}
        {groups && <>
          <div class="panel-label">Which group?</div>
          <div class="pick-groups">
            {groups.map((x) => <button type="button" key={x} class={`pick-group${group === x ? ' on' : ''}`} aria-pressed={group === x} onClick={() => setGroup(x)}>{x}</button>)}
            <button type="button" class={`pick-group${group === '+' ? ' on' : ''}`} aria-pressed={group === '+'} onClick={() => setGroup('+')}>New group</button>
          </div>
          {group === '+' && <input class="field" value={newGroup} onInput={(e) => setNewGroup(e.currentTarget.value)} placeholder="Group name" aria-label="Group name" />}
          {subsOf && g && <>
            <label class="panel-label sub-pick">Subgroup
              <select class="quiet-select inline" value={sub === '+' || subs.includes(sub) ? sub : ''} onChange={(e) => setSub(e.currentTarget.value)}>
                <option value="">None</option>
                {subs.map((x) => <option key={x} value={x}>{x}</option>)}
                <option value="+">New subgroup…</option>
              </select>
            </label>
            {sub === '+' && <input class="field" value={newSub} onInput={(e) => setNewSub(e.currentTarget.value)} placeholder="Subgroup name" aria-label="Subgroup name" />}
          </>}
        </>}
        {extra}
        <button class="btn-solid wide" disabled={!ok}>{count > 1 ? `Add ${count}` : 'Add'}</button>
      </form>
    </Panel>
  )
}

/** The fixed footer's buttons. The Log button is always Event Log teal. */
export function FootBtn({ children, onClick, log, quiet, solid, disabled, tight }: { children: ComponentChildren; onClick: () => void; log?: boolean; quiet?: boolean; /** The one way forward, filled in. */ solid?: boolean; disabled?: boolean; /** Narrower, for three buttons in one footer. */ tight?: boolean }) {
  return <button class={`foot-btn${log ? ' log' : ''}${quiet ? ' quiet' : ''}${solid ? ' solid' : ''}${tight ? ' tight' : ''}`} disabled={disabled} onClick={onClick}>{children}</button>
}

export const fmtDay = (iso: string, now = new Date()) => {
  const d = new Date(iso)
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(now) - day(d)) / 86400000)
  if (diff === 0) return 'TODAY'
  if (diff === 1) return 'YESTERDAY'
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).toUpperCase()
}
/** "Dec 22", with the year when it isn't this one. */
export const fmtShort = (iso: string, now = new Date()) => {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })
}
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

/** The one big button on an empty page, in the page's color. */
export function EmptyStart({ children, onClick }: { children: ComponentChildren; onClick: () => void }) {
  return <button class="foot-btn solid empty-start" onClick={onClick}>{children}</button>
}
