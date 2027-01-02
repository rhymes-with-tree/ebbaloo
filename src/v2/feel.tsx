import { Fragment, type ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { feelColor, feelKey, feelOf, feelWord, feelsOf, setFeel, usedFeelings, type Item, type Redesign } from './data'
import { WHEEL } from './extras'
import { CANT_TELL, MEANING, iFeel, mightBe } from './meanings'
import type { Ctx } from './pages'
import { Bar, Hold, Panel } from './ui'

/** Opens a feeling's own page. */
export const openFeel = (ctx: Ctx, key: string) => ctx.go({ name: 'feeling', ...feelOf(key) })

export const FeelDot = ({ k }: { k: string }) => <span class="fw-dot" style={`background:${feelColor(k)}`} aria-hidden="true" />

/** A feeling in a list: its dot and word; tap opens its page. */
export function FeelRow({ ctx, k }: { ctx: Ctx; k: string }) {
  return (
    <div class="row">
      <Hold text={feelWord(k)} class="row-main" onTap={() => openFeel(ctx, k)}>
        <FeelDot k={k} /><span class="row-name">{feelWord(k)}</span><span class="row-go" aria-hidden="true">›</span>
      </Hold>
    </div>
  )
}

/** Short lists that go above the wheel's words. */
export type FeelFirst = { label: string; keys: string[] }[]

/** Feelings to tick: the short lists first, then each core feeling, which opens to its words. */
export function FeelList({ r, chosen, first = [], unsure, onToggle }: { r: Redesign; chosen: string[]; first?: FeelFirst; /** Offers Can't tell yet, where what's picked is how someone felt. */ unsure?: boolean; onToggle: (key: string, on: boolean) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  // What was used before is read once, so rows don't move while ticking.
  const [used] = useState(() => usedFeelings(r))
  const check = (k: string) => (
    <label class="row check" key={k}>
      <input type="checkbox" checked={chosen.includes(k)} onChange={() => onToggle(k, !chosen.includes(k))} /><FeelDot k={k} /><span>{feelWord(k)}</span>
    </label>
  )
  const seen = new Set<string>([CANT_TELL])
  const short = [...first, { label: 'USED BEFORE', keys: used }].map(({ label, keys }) => {
    const ks = keys.filter((k) => !seen.has(k))
    ks.forEach((k) => seen.add(k))
    return { label, ks }
  }).filter(({ ks }) => ks.length)
  return <>
    {(unsure || chosen.includes(CANT_TELL)) && <div class="plain">{check(CANT_TELL)}</div>}
    {short.map(({ label, ks }) => <Fragment key={label}><Bar section="feelings">{label}</Bar><div class="plain">{ks.map(check)}</div></Fragment>)}
    {WHEEL.map((w) => {
      const keys = [w.core, ...w.cols.flat()].map((x) => feelKey(w.core, x))
      const n = keys.filter((k) => chosen.includes(k)).length
      const isOpen = open === w.core
      return (
        <div key={w.core} style={`--c:${w.color}`}>
          <Bar open={isOpen} onClick={() => setOpen(isOpen ? null : w.core)} right={<span class="bar-fold">{n ? `${n} ` : ''}<span aria-hidden="true">{isOpen ? '▾' : '▸'}</span></span>}>{w.core.toUpperCase()}</Bar>
          {isOpen && <div class="plain">{keys.map(check)}</div>}
        </div>
      )
    })}
  </>
}

export function FeelPanel({ title, onClose, ...list }: { title: string; onClose: () => void } & Parameters<typeof FeelList>[0]) {
  return <Panel title={title} onClose={onClose}><div class="panel-list"><FeelList {...list} /></div></Panel>
}

/** Feelings folded under one bar, for panels that link something to patterns and to feelings. */
export function FeelFold({ ctx, chosen, onToggle }: { ctx: Ctx; chosen: string[]; onToggle: (key: string, on: boolean) => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <Bar section="feelings" open={open} onClick={() => setOpen(!open)} right={<span class="bar-fold" aria-hidden="true">{open ? '▾' : '▸'}</span>}>FEELINGS</Bar>
    {open && <FeelList r={ctx.r} chosen={chosen} onToggle={onToggle} />}
  </>
}

/** On a Scan item: the feelings it can mean, picked by the person on either page. */
export function MightFeel({ ctx, item }: { ctx: Ctx; item: Item }) {
  const { r, set } = ctx
  const [picking, setPicking] = useState(false)
  const keys = feelsOf(r, item)
  // With nothing picked yet, a few words to start from, each with what it means. They stay up while picking from them.
  const [offering] = useState(!keys.length)
  const offers = offering ? mightBe(item.name).filter((k) => !keys.includes(k)) : []
  return <>
    <Bar section="feelings" right={<button class="bar-link" aria-label="Change: I might feel" onClick={() => setPicking(true)}>Change</button>}>I MIGHT FEEL</Bar>
    <div class="plain">
      {keys.map((k) => <FeelRow key={k} ctx={ctx} k={k} />)}
      {offers.length > 0 && <p class="might-be">Could it be one of these? Tap any that fit.</p>}
      {offers.map((k) => (
        <button class="row seen might-row" key={k} onClick={() => set(setFeel(r, k, item, true))}>
          <FeelDot k={k} /><span class="row-stack"><span class="row-name">+ {feelWord(k)}</span><span class="row-small">{MEANING[feelWord(k)]}</span></span>
        </button>
      ))}
      {!keys.length && <button class="plain-add" onClick={() => setPicking(true)}>+ {offers.length ? 'Another feeling' : 'Feeling'}</button>}
    </div>
    {picking && <FeelPanel title={`${item.name} · I might feel`} r={r} chosen={keys} onToggle={(k, on) => set(setFeel(r, k, item, on))} onClose={() => setPicking(false)} />}
  </>
}

/** In the log: feelings with a remove button each. */
export function FeltBar({ label, keys, right, onRemove }: { label: string; keys: string[]; right: ComponentChildren; onRemove: (key: string) => void }) {
  return <>
    <Bar section="feelings" right={right}>{label}</Bar>
    <div class="plain">
      {keys.map((k) => (
        <div class="row log-row" key={k}>
          <Hold text={iFeel(k)} class="row-main"><FeelDot k={k} /><span class="row-name">{feelWord(k)}</span></Hold>
          <button class="x" aria-label={`Remove ${feelWord(k)}`} onClick={() => onRemove(k)}>✕</button>
        </div>
      ))}
    </div>
  </>
}
