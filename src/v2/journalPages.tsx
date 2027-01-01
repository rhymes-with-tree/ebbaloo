import { Fragment } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { addItem, addPat, byGroup, feelKey, feelNamed, feelWord, groupsOf, newEvent, norm, OTHER, type Redesign } from './data'
import { bodyGroup } from './body'
import { WHEEL } from './extras'
import { FeelPanel } from './feel'
import { CANT_TELL } from './meanings'
import {
  BODY_PARTS, KIND_WORD, addTag, entriesOf, entriesWith, entryName, eventFrom, findEntries, hasContent, keyTag, liveTags, marks, partsFor, removeEntry,
  sameTag, saveEntry, snippet, tagColor, tagKey, tagName, tagsInUse,
  type Entry, type JKind, type JTag,
} from './journal'
import type { Ctx } from './pages'
import { AddPanel, Bar, FootBtn, Hold, Page, Panel, Stripes, fmtDay, fmtTime } from './ui'
import { newId } from '../model'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** Today, Yesterday, or Dec 28. */
const dayWord = (iso: string) => { const d = fmtDay(iso); return d === 'TODAY' ? 'Today' : d === 'YESTERDAY' ? 'Yesterday' : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }

/** Tags in small colored type, joined by dots. */
function TagLine({ r, tags }: { r: Redesign; tags: JTag[] }) {
  const live = tags.filter((t) => tagName(r, t) !== undefined)
  if (!live.length) return null
  return <span class="jr-tags">{live.map((t, i) => <Fragment key={tagKey(t)}>{i > 0 && ' '}<span class="jr-tag"><i style={`background:${tagColor(t)}`} aria-hidden="true" />{tagName(r, t)}</span></Fragment>)}</span>
}

/** One entry's row: its name and time, a line of the writing, then its tags. */
function EntryRow({ ctx, e, word, when, editing }: { ctx: Ctx; e: Entry; word?: string; when?: 'day'; editing?: boolean }) {
  const { r, set, go } = ctx
  const line = snippet(e, word)
  return (
    <div class="row ev" key={e.id}>
      <Hold text={entryName(e)} class="ev-main" onTap={() => go({ name: 'entry', id: e.id })}>
        <span class="ev-top"><span class="row-name">{entryName(e)}</span>
          <span class="row-small">{when === 'day' ? dayWord(e.at) : fmtTime(e.at)}</span>
          {!editing && <span class="row-go" aria-hidden="true">›</span>}</span>
        {line && <span class="jr-line">{line}</span>}
        {!word && <TagLine r={r} tags={e.tags} />}
      </Hold>
      {editing && <button class="x" aria-label={`Delete ${entryName(e)}`} onClick={() => set(removeEntry(r, e.id), 'Entry deleted')}>✕</button>}
    </div>
  )
}

/** The Journal: entries by day, newest first, each with its tags. All tags ▾ shows only the entries with one tag. */
export function JournalPage({ ctx }: { ctx: Ctx }) {
  const { r, go, back } = ctx
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState(false)
  const used = tagsInUse(r)
  const [find, setFind] = useState('')
  const shown = findEntries(r, filter ? entriesWith(r, keyTag(filter)) : entriesOf(r), find)
  const days: [string, Entry[]][] = []
  for (const e of shown) {
    const d = fmtDay(e.at)
    const last = days[days.length - 1]
    if (last && last[0] === d) last[1].push(e)
    else days.push([d, [e]])
  }
  const write = () => go({ name: 'entry', id: newId(), pre: filter ? [keyTag(filter)] : undefined })
  return (
    <Page section="journal" onBack={back}
      sub={entriesOf(r).length > 0 && <><input class="field jr-find" type="search" value={find} placeholder="Find" aria-label="Find in the Journal" onInput={(e) => setFind(e.currentTarget.value)} />
      {used.length > 0 && <span class="log-pat jr-all"><select class="quiet-select" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} aria-label="Show">
        <option value="">All tags</option>
        {(['feel', 'body', 'sym', 'pat'] as JKind[]).map((k) => {
          const ts = used.filter((t) => t.kind === k)
          return ts.length > 0 && <optgroup key={k} label={cap(KIND_WORD[k] === 'body' ? 'body parts' : `${KIND_WORD[k]}s`)}>
            {ts.map((t) => <option key={tagKey(t)} value={tagKey(t)}>{tagName(r, t)}</option>)}
          </optgroup>
        })}
      </select></span>}</>}
      footer={editing ? <FootBtn onClick={() => setEditing(false)}>Done</FootBtn>
        : <>{shown.length > 0 && <FootBtn onClick={() => setEditing(true)}>Edit</FootBtn>}<FootBtn solid onClick={write}>+ Write</FootBtn></>}>
      {!shown.length && find.trim() && <p class="jr-none" role="status">Nothing with "{find.trim()}"</p>}
      {days.map(([d, es]) => <Fragment key={d}><Bar>{d}</Bar><Stripes cols={1} blocks={es.map((e) => [<EntryRow key={e.id} ctx={ctx} e={e} editing={editing} />])} /></Fragment>)}
    </Page>
  )
}

/**
 * On a tag's own page (a symptom, pattern, feeling, or the Body page): a JOURNAL bar with the entries tagged with it,
 * and + Write to start one with that tag. Shown once there's an entry to show.
 */
export function JournalRows({ ctx, tag, match }: { ctx: Ctx; tag?: Pick<JTag, 'kind' | 'id'>; match?: (t: JTag) => boolean }) {
  const test = match ?? ((t: JTag) => !!tag && t.kind === tag.kind && t.id === tag.id)
  const es = entriesOf(ctx.r).filter((e) => e.tags.some(test))
  if (!es.length) return null
  return <>
    <Bar section="journal" right={<button class="bar-link" aria-label="Write: journal" onClick={() => ctx.go({ name: 'entry', id: newId(), pre: tag ? [tag] : undefined })}>+ Write</button>}>JOURNAL</Bar>
    <Stripes cols={1} blocks={es.slice(0, 8).map((e) => {
      const hit = e.tags.find(test)
      return [<EntryRow key={e.id} ctx={ctx} e={e} when="day" word={hit?.word} />]
    })} />
  </>
}

/** Writing that grows with its words, with the tagged words softly underlined behind it. */
function Writing({ text, tags, onText, onPick }: { text: string; tags: JTag[]; onText: (t: string) => void; onPick: (words: string | null) => void }) {
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const t = box.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = `${Math.max(180, t.scrollHeight)}px`
  }, [text])
  // Picking a word or two (by dragging, or a long press on a phone) offers to tag them.
  useEffect(() => {
    const onSel = () => {
      const t = box.current
      if (!t || document.activeElement !== t || t.selectionStart === t.selectionEnd) return
      const words = t.value.slice(t.selectionStart, t.selectionEnd).trim().replace(/[.,;:!?"]+$/, '').replace(/^["]+/, '')
      if (words && words.length <= 40 && !words.includes('\n')) onPick(words)
    }
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  }, [onPick])
  const parts: preact.JSX.Element[] = []
  let at = 0
  for (const m of marks(text, tags)) {
    if (m.from > at) parts.push(<Fragment key={`t${at}`}>{text.slice(at, m.from)}</Fragment>)
    parts.push(<mark key={`m${m.from}`} style={`--k:${tagColor(m.tag)}`}>{text.slice(m.from, m.to)}</mark>)
    at = m.to
  }
  parts.push(<Fragment key="end">{text.slice(at)}{'\n'}</Fragment>)
  return (
    <div class="jr-write">
      <div class="jr-back" aria-hidden="true">{parts}</div>
      <textarea ref={box} class="jr-text" value={text} aria-label="Writing" onInput={(e) => onText(e.currentTarget.value)}
        // a tap back into the writing (nothing picked) puts the tag dropdowns back
        onPointerUp={(e) => { const t = e.currentTarget; setTimeout(() => { if (t.selectionStart === t.selectionEnd) onPick(null) }, 0) }}
        onKeyUp={(e) => { const t = e.currentTarget; if (t.selectionStart === t.selectionEnd) onPick(null) }} />
    </div>
  )
}

type Ask = { kind: JKind; words?: string } | null

/**
 * One entry: a title, the writing, then four small dropdowns on one line to tag it (Feeling, Body, Symptom, Pattern).
 * Picking words in the writing turns that line into "Tag "wired" as…". Footer: Delete, Make event, Done.
 */
export function EntryPage({ ctx, id, pre }: { ctx: Ctx; id: string; pre?: JTag[] }) {
  const { r, set, go, back } = ctx
  const [e, setE] = useState<Entry>(() => entriesOf(r).find((x) => x.id === id) ?? { id, at: new Date().toISOString(), text: '', tags: pre ?? [] })
  const [picked, setPicked] = useState<string | null>(null)
  const [ask, setAsk] = useState<Ask>(null)
  const saved = entriesOf(r).some((x) => x.id === id)

  /** Keeps the entry (with r2 when something new was just made for it), or lets an empty new one go. */
  const keep = (next: Entry, r2: Redesign = ctx.r) => {
    setE(next)
    if (hasContent(next)) set(saveEntry(r2, next))
    else if (r2 !== ctx.r || entriesOf(r2).some((x) => x.id === id)) set(removeEntry(r2, id))
  }
  const tag = (t: JTag, r2?: Redesign) => { keep({ ...e, tags: addTag(e.tags, t) }, r2); setPicked(null); setAsk(null) }
  const untag = (t: JTag) => keep({ ...e, tags: e.tags.filter((x) => !sameTag(x, t)) })

  /** Tags the picked words as a kind: straight away when they name one thing, otherwise by asking which. */
  const tagWords = (kind: JKind, words: string) => {
    if (kind === 'feel') { const k = feelNamed(words); return k ? tag({ kind, id: k, word: words }) : setAsk({ kind, words }) }
    if (kind === 'body') { const ps = partsFor(words); return ps.length === 1 ? tag({ kind, id: ps[0], word: words }) : setAsk({ kind, words }) }
    if (kind === 'sym') {
      const x = r.items.find((i) => i.kind === 'symptom' && norm(i.name) === norm(words))
      return x ? tag({ kind, id: x.id, word: words }) : setAsk({ kind, words })
    }
    const p = r.pats.find((x) => norm(x.name) === norm(words))
    return p ? tag({ kind, id: p.id, word: words }) : setAsk({ kind, words })
  }

  const tagged = liveTags(r, e)
  const choose = (kind: JKind, v: string) => {
    if (v === '+') { setAsk({ kind }); return }
    if (v) tag({ kind, id: v })
  }
  const symptoms = byGroup(r.items.filter((x) => x.kind === 'symptom'))
  const dd = (kind: JKind, label: string, options: preact.JSX.Element) => (
    <span class="row-pick jr-dd">
      <select class="ddo-select" value="" aria-label={`Tag a ${KIND_WORD[kind]}`} onChange={(ev) => { choose(kind, ev.currentTarget.value); ev.currentTarget.value = '' }}>
        <option value="">{label}</option>
        {options}
      </select>
    </span>
  )
  const on = (kind: JKind, tid: string) => e.tags.some((t) => t.kind === kind && t.id === tid)

  return (
    <Page section="journal" onBack={back}
      heading={<h1 class="pg-title"><input class="jr-title" value={e.title ?? ''} placeholder="Title" aria-label="Title"
        onInput={(ev) => keep({ ...e, title: ev.currentTarget.value || undefined })} /></h1>}
      sub={<div class="pg-sub">{dayWord(e.at)}, {fmtTime(e.at)}</div>}
      footer={<>
        {saved && <FootBtn tight onClick={() => { set(removeEntry(r, id), 'Entry deleted'); back() }}>Delete</FootBtn>}
        {saved && <FootBtn tight onClick={() => go({ name: 'log', isNew: true, ev: eventFrom(r, e, newEvent()) })}>Make event</FootBtn>}
        <FootBtn tight solid onClick={back}>Done</FootBtn>
      </>}>
      <div class="jr-body">
        <Writing text={e.text} tags={e.tags} onText={(text) => { keep({ ...e, text }); setPicked(null) }} onPick={setPicked} />
        {picked
          ? <div class="jr-ask" role="group" aria-label={`Tag ${picked} as`}>
            <span class="jr-ask-w">“{picked}” is a</span>
            {(['feel', 'body', 'sym', 'pat'] as JKind[]).map((k) => (
              <button key={k} class="ddo" onPointerDown={(ev) => ev.preventDefault()} onClick={() => tagWords(k, picked)}>{cap(KIND_WORD[k])}</button>
            ))}
          </div>
          : <div class="jr-dds">
            {dd('feel', 'Feeling', <>{!on('feel', CANT_TELL) && <option value={CANT_TELL}>{feelWord(CANT_TELL)}</option>}{WHEEL.map((w) => <optgroup key={w.core} label={w.core}>
              {[w.core, ...w.cols.flat()].map((x) => feelKey(w.core, x)).filter((k) => !on('feel', k)).map((k) => <option key={k} value={k}>{k.slice(k.indexOf(':') + 1)}</option>)}
            </optgroup>)}</>)}
            {dd('body', 'Body', <>{BODY_PARTS.map(([label, ps]) => <optgroup key={label} label={cap(label.toLowerCase())}>
              {ps.filter((p) => !on('body', p)).map((p) => <option key={p} value={p}>{p}</option>)}
            </optgroup>)}</>)}
            {dd('sym', 'Symptom', <>{symptoms.map(([g, xs]) => <optgroup key={g} label={cap(g.toLowerCase())}>
              {xs.filter((x) => !on('sym', x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>)}<option value="+">New symptom…</option></>)}
            {dd('pat', 'Pattern', <>{r.pats.filter((p) => !on('pat', p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="+">New pattern…</option></>)}
          </div>}
      </div>
      {tagged.length > 0 && <>
        <Bar>TAGGED</Bar>
        <Stripes cols={1} blocks={[tagged.map((t) => (
          <div class="row" key={tagKey(t)}>
            <Hold text={tagName(r, t)!} class="row-main" onTap={() => openTag(ctx, t)}>
              <span class="row-name">{tagName(r, t)}</span>
              <span class="row-small jr-tag"><i style={`background:${tagColor(t)}`} aria-hidden="true" />{KIND_WORD[t.kind]}</span>
            </Hold>
            <button class="x" aria-label={`Untag ${tagName(r, t)}`} onClick={() => untag(t)}>✕</button>
          </div>
        ))]} />
      </>}
      {ask?.kind === 'feel' && <FeelPanel unsure title={ask.words ? `“${ask.words}” is a feeling` : 'Feelings'} r={r} chosen={e.tags.filter((t) => t.kind === 'feel').map((t) => t.id)}
        onClose={() => setAsk(null)} onToggle={(k, yes) => (yes ? tag({ kind: 'feel', id: k, word: ask.words }) : untag({ kind: 'feel', id: k }))} />}
      {ask?.kind === 'body' && <BodyPartPanel words={ask.words} onClose={() => setAsk(null)} onPick={(p) => tag({ kind: 'body', id: p, word: ask.words })} />}
      {ask?.kind === 'sym' && <AddPanel title="New symptom" name={ask.words ? cap(ask.words) : ''} groups={groupsOf(r, 'symptom')}
        group={ask.words && bodyGroup(cap(ask.words)) !== 'BODY' ? bodyGroup(cap(ask.words)) : groupsOf(r, 'symptom').includes(OTHER) ? OTHER : undefined}
        onClose={() => setAsk(null)} onAdd={(name, g, sub) => {
          const [r2, x] = addItem(ctx.r, 'symptom', name, g, sub)
          tag({ kind: 'sym', id: x.id, word: ask.words }, r2)
        }} />}
      {ask?.kind === 'pat' && <AddPanel title="New pattern" name={ask.words ? cap(ask.words) : ''} onClose={() => setAsk(null)}
        onAdd={(name) => {
          const old = r.pats.find((p) => norm(p.name) === norm(name))
          if (old) return tag({ kind: 'pat', id: old.id, word: ask.words })
          const [r2, p] = addPat(ctx.r, name)
          tag({ kind: 'pat', id: p.id, word: ask.words }, r2)
        }} />}
    </Page>
  )
}

/** Which body part: the ones the words could mean first, then all of them. */
function BodyPartPanel({ words, onPick, onClose }: { words?: string; onPick: (part: string) => void; onClose: () => void }) {
  const likely = words ? partsFor(words) : []
  const row = (p: string) => <div class="row" key={p}><button class="row-main" onClick={() => onPick(p)}><span class="row-name">{p}</span></button></div>
  return (
    <Panel title={words ? `“${words}” is a body part` : 'Body parts'} onClose={onClose}>
      <div class="panel-list">
        {likely.length > 0 && <><Bar section="symptoms">MAYBE</Bar><div class="plain">{likely.map(row)}</div></>}
        {BODY_PARTS.map(([label, ps]) => <Fragment key={label}><Bar section="symptoms">{label}</Bar><div class="plain">{ps.map(row)}</div></Fragment>)}
      </div>
    </Panel>
  )
}

/** Opens a tag's own page: the feeling, the symptom, the pattern, or the Body page for a body part. */
export function openTag(ctx: Ctx, t: JTag) {
  if (t.kind === 'feel') { const i = t.id.indexOf(':'); ctx.go({ name: 'feeling', core: t.id.slice(0, i), word: t.id.slice(i + 1) }); return }
  if (t.kind === 'sym') { ctx.go({ name: 'item', id: t.id }); return }
  if (t.kind === 'pat') { ctx.go({ name: 'pat', id: t.id }); return }
  ctx.go({ name: 'body' })
}

