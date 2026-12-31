import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { newId } from '../model'
import { EXAMPLE_PATS, addExample, newEvent, norm, splitList, toolName, type Example, type Redesign } from './data'
import { SENSE_LABEL, SENSE_NAMES, today, type Quality, type SenseName } from './extras'
import { STONES, asked, next, started, stopAgain, type Stone } from './onboard'
import { Bar, FootBtn, Page } from './ui'
import { SECTIONS, type SectionId } from './theme'
import type { Ctx, Screen } from './pages'
import { UrgentLink, peopleOf, setPeople } from './urgent'

type Part = 'trigger' | 'symptom' | 'tool'

/** What each part means, in a few words. */
const WHAT: Record<Part, string> = { trigger: 'Things that can set it off', symptom: 'What you notice when it happens', tool: 'Things that help' }

/** Several names typed at once, split at semicolons: "Cats; Dust" is two. */
const splitNames = splitList

/** What someone ticked and typed while confirming one example pattern. */
export interface Draft { kept: string[]; own: Record<Part, string[]>; typed: Partial<Record<Part, string>>
  /** Their own tools that are medicine, so they get a dose and count on the print page. */
  meds?: string[] }
export const emptyDraft = (): Draft => ({ kept: [], own: { trigger: [], symptom: [], tool: [] }, typed: {} })

/** An example's names of one kind: its own, then the ones the person typed in. */
const namesOf = (ex: Example, d: Draft, kind: Part) => {
  const given = kind === 'trigger' ? ex.triggers : kind === 'symptom' ? ex.symptoms : ex.tools.map(toolName)
  const mine = d.own[kind].filter((n) => !given.some((g) => norm(g) === norm(n)))
  return [...given, ...mine]
}

/** The example with only what was ticked. Nothing is in until they tick it. */
export function confirmed(ex: Example, d: Draft): Example {
  const on = (kind: Part) => namesOf(ex, d, kind).filter((n) => d.kept.includes(`${kind}:${n}`))
  const tools = on('tool').map((n) => ex.tools.find((t) => toolName(t) === n) ?? n)
  return { ...ex, triggers: on('trigger'), symptoms: on('symptom'), tools, meds: d.meds } as Example
}

/** One example pattern's triggers, symptoms and tools to tick, with a box under each for their own. */
export function ConfirmExample({ ex, draft: d, setDraft, sub, footer, onBack }: {
  ex: Example; draft: Draft; setDraft: (d: Draft) => void; sub?: ComponentChildren; footer: ComponentChildren; onBack: () => void
}) {
  const flipK = (key: string) => setDraft({ ...d, kept: d.kept.includes(key) ? d.kept.filter((x) => x !== key) : [...d.kept, key] })
  /** Adds what was typed in a part's box as ticked rows of that part. */
  const addOwn = (kind: Part) => {
    const have = namesOf(ex, d, kind)
    const names = splitNames(d.typed[kind] ?? '').filter((n, i, xs) => xs.findIndex((x) => norm(x) === norm(n)) === i)
    if (!names.length) return setDraft({ ...d, typed: { ...d.typed, [kind]: '' } })
    // A name already listed just gets ticked.
    const keys = names.map((n) => `${kind}:${have.find((g) => norm(g) === norm(n)) ?? n}`)
    setDraft({
      own: { ...d.own, [kind]: [...d.own[kind], ...names.filter((n) => !have.some((g) => norm(g) === norm(n)))] },
      kept: [...d.kept.filter((x) => !keys.includes(x)), ...keys],
      typed: { ...d.typed, [kind]: '' },
    })
  }
  const part = (label: string, section: SectionId, kind: Part) => (
    <>
      <Bar section={section}>{label}</Bar>
      <p class="ob-what">{WHAT[kind]}</p>
      <div class="plain">
        {namesOf(ex, d, kind).map((n) => (
          <div class="row ob-row" key={n}>
            <label class="row check"><input type="checkbox" style={`accent-color:${SECTIONS[section].color}`} checked={d.kept.includes(`${kind}:${n}`)} onChange={() => flipK(`${kind}:${n}`)} /><span class="row-name">{n}</span></label>
            {kind === 'tool' && d.own.tool.includes(n) && <label class="ob-med"><input type="checkbox" checked={!!d.meds?.includes(n)} aria-label={`${n} is a medicine`} onChange={() => setDraft({ ...d, meds: d.meds?.includes(n) ? d.meds.filter((x) => x !== n) : [...(d.meds ?? []), n] })} />Medicine</label>}
          </div>
        ))}
        <form class="row ob-add" style={`--c:${SECTIONS[section].color}`} onSubmit={(e) => { e.preventDefault(); addOwn(kind) }}>
          <input class="ob-name" value={d.typed[kind] ?? ''} placeholder="Add your own; another" aria-label={`Add your own ${label.toLowerCase()}`}
            onInput={(e) => setDraft({ ...d, typed: { ...d.typed, [kind]: e.currentTarget.value } })} onBlur={() => addOwn(kind)} />
          <button class="ob-btn solid" type="submit">Add</button>
        </form>
      </div>
    </>
  )
  return (
    <Page section="patterns" title={ex.name} onBack={onBack} sub={sub} footer={footer}>
      {part('TRIGGERS', 'triggers', 'trigger')}
      {part('SYMPTOMS', 'symptoms', 'symptom')}
      {part('TOOLS', 'tools', 'tool')}
    </Page>
  )
}

/** The first visit: what to track, then confirming each pattern, then how to start. Nothing else shows until all are answered. */
export function FirstVisit({ r, set }: { r: Redesign; set: Ctx['set'] }) {
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState('')
  const [otherOn, setOtherOn] = useState(false)
  /** null while picking; then which pattern is being confirmed; past the last one means How do you want to start. */
  const [at, setAt] = useState<number | null>(null)
  /** What the person ticked and typed for each pattern. */
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const flip = (n: string) => setPicked(picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n])
  const custom = otherOn ? other.trim() : ''
  // Ticked examples, then the one they named themselves, which starts empty.
  const exs: Example[] = [
    ...EXAMPLE_PATS.filter((ex) => picked.includes(ex.name)),
    ...(custom && !EXAMPLE_PATS.some((ex) => norm(ex.name) === norm(custom)) ? [{ name: custom, triggers: [], symptoms: [], tools: [] } as Example] : []),
  ]
  const draftOf = (ex: Example) => drafts[ex.name] ?? emptyDraft()

  const start = (allNow: boolean) => {
    let r2 = r
    for (const ex of exs) {
      if (r2.pats.some((p) => norm(p.name) === norm(ex.name))) continue
      r2 = addExample(r2, confirmed(ex, draftOf(ex)))
    }
    set({ ...r2, onboard: started(r2.onboard ?? { step: 0, day: '' }, allNow) })
  }

  if (at !== null && at >= exs.length) return (
    <Page section="patterns" title="How do you want to start?" onBack={() => setAt(exs.length ? exs.length - 1 : null)}>
      <div class="ob-start">
        <button class="tile full" style={`--c:${SECTIONS.events.color}`} onClick={() => start(false)}>A little at a time<span>a new part each visit</span></button>
        <button class="tile full" style={`--c:${SECTIONS.patterns.color}`} onClick={() => start(true)}>Everything now<span>all of it on Home</span></button>
      </div>
    </Page>
  )

  if (at !== null) {
    const ex = exs[at]
    return (
      <ConfirmExample ex={ex} draft={draftOf(ex)} setDraft={(d) => setDrafts({ ...drafts, [ex.name]: d })} onBack={() => setAt(at ? at - 1 : null)}
        sub={<p class="pg-sub">{exs.length > 1 ? `${at + 1} of ${exs.length} · ` : ''}You can add more later</p>}
        footer={<FootBtn onClick={() => setAt(at + 1)}>Next</FootBtn>} />
    )
  }

  const row = (name: string, small: string) => (
    <label class="row check" key={name}>
      <input type="checkbox" checked={picked.includes(name)} onChange={() => flip(name)} />
      <span class="row-name">{name}</span>
      <span class="row-small">{small}</span>
    </label>
  )
  return (
    <Page section="patterns" title="What do you want to track?" onBack={r.onboard?.again ? () => set(stopAgain(r)) : undefined} sub={<><p class="pg-sub">You can add more later</p><p class="pg-sub ob-stays">What you add stays on this device</p></>} footer={<FootBtn onClick={() => setAt(0)}>Next</FootBtn>}>
      <div class="stripes">
        {EXAMPLE_PATS.map((ex, i) => <div class={`stripe c1${i % 2 ? '' : ' on'}`} key={ex.name}>{row(ex.name, ex.symptoms.slice(0, 2).join(', '))}</div>)}
        <div class={`stripe c1${EXAMPLE_PATS.length % 2 ? '' : ' on'}`}>
          <label class="row check">
            <input type="checkbox" checked={otherOn && !!other.trim()} onChange={() => setOtherOn(!otherOn)} aria-label="Something else" />
            <input class="ob-name" value={other} placeholder="Something else" onInput={(e) => { setOther(e.currentTarget.value); setOtherOn(!!e.currentTarget.value.trim()) }} />
          </label>
        </div>
      </div>
      <UrgentLink people={peopleOf(r)} onPeople={(people) => set(setPeople(r, people))} />
    </Page>
  )
}

/** The stepping stones on Home: reached ones filled in their part's color, today's ringed, the rest pale. */
export function Stones({ ctx, onOpen }: { ctx: Ctx; onOpen: (s: Stone) => void }) {
  const o = ctx.r.onboard!
  const n = STONES.length
  const W = 360, x = (i: number) => 26 + i * ((W - 52) / (n - 1)), y = (i: number) => (i % 2 ? 42 : 22)
  return (
    <svg class="ob-stones" viewBox={`0 0 ${W} 64`} role="list" aria-label="How far you've got">
      <path d={STONES.map((_, i) => `${i ? 'L' : 'M'}${x(i)},${y(i)}`).join(' ')} fill="none" stroke="#C9C4B8" stroke-width="2.5" stroke-dasharray="1 8" stroke-linecap="round" />
      {STONES.map((s, i) => {
        const state = i < o.step ? 'done' : i === o.step ? 'now' : 'later'
        const c = SECTIONS[s.color].color
        const tap = state === 'later' ? (i === o.step + 1 ? () => ctx.set({ ...ctx.r, onboard: next(o) }) : undefined) : () => onOpen(s)
        return (
          <g key={s.id} role="listitem" class={`ob-stone ${state}`} tabIndex={tap ? 0 : -1} onClick={tap}
            onKeyDown={(e) => { if (tap && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap() } }}
            aria-label={`${s.label}: ${state === 'done' ? 'done' : state === 'now' ? 'today' : i === o.step + 1 ? 'next, tap to start it now' : 'later'}`}>
            <ellipse cx={x(i)} cy={y(i)} rx="24" ry="16" fill={state === 'done' ? c : state === 'now' ? '#fff' : '#E8E4DA'}
              stroke={state === 'later' ? '#D3CEC2' : c} stroke-width={state === 'now' ? 4 : 1.5} />
            <text x={x(i)} y={y(i) + 4.5} text-anchor="middle" fill={state === 'done' ? '#fff' : state === 'now' ? c : '#9A968C'}>{s.label}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** The first page a stone's part lives on, for tapping a stone already reached. */
export const STONE_PAGE: Record<string, Screen> = {
  track: { name: 'events' }, scan: { name: 'list', kind: 'scan' }, tools: { name: 'tools' }, calm: { name: 'stim' },
  daily: { name: 'sleep' }, senses: { name: 'senses' }, me: { name: 'values' },
}

/** Today's one question, in a card at the top of Home in its part's color. */
export function StepCard({ ctx, stone }: { ctx: Ctx; stone: Stone }) {
  const { r, set, go } = ctx
  const [ticks, setTicks] = useState<string[] | null>(null)
  const done = (r2: Redesign = r) => set(asked(r2, stone.id))
  const tick = (id: string, all: string[]) => { const t = ticks ?? all; setTicks(t.includes(id) ? t.filter((x) => x !== id) : [...t, id]) }
  const checks = (opts: { id: string; name: string }[], on: string[]) => (
    <div class="ob-checks">{opts.map((x) => (
      <label class="row check" key={x.id}><input type="checkbox" checked={on.includes(x.id)} onChange={() => tick(x.id, on)} /><span class="row-name">{x.name}</span></label>
    ))}</div>
  )
  const btn = (label: string, onClick: () => void, solid = true, section?: SectionId) =>
    <button class={`ob-btn${solid ? ' solid' : ''}`} style={section ? `--c:${SECTIONS[section].color}` : undefined} onClick={onClick}>{label}</button>

  let head = '', body: preact.JSX.Element | null = null, btns: preact.JSX.Element[] = []
  switch (stone.id) {
    case 'track': {
      head = 'How are you right now?'
      btns = [btn('+ Log', () => { done(); go({ name: 'log', isNew: true, ev: newEvent() }) }, true, 'events')]
      break
    }
    case 'scan': {
      const opts = ['Fatigued', 'Pain', 'Loud', 'Too bright', 'Hungry']
        .map((n) => r.items.find((x) => x.kind === 'scan' && norm(x.name) === norm(n))).filter((x) => !!x)
      const on = ticks ?? []
      head = 'What do you notice?'
      body = checks(opts, on)
      btns = [btn('Log', () => { done(); go({ name: 'log', isNew: true, ev: newEvent({ scan: on }) }) }, true, 'events')]
      break
    }
    case 'tools': {
      head = 'What else helps you?'
      btns = [btn('Open Tools', () => { done(); go({ name: 'tools' }) })]
      break
    }
    case 'calm': {
      // Not for me leaves Skills on Home: Urgent help is on it.
      head = 'Want calming things?'
      btns = [btn('Not for me', () => done({ ...r, hidden: [...new Set([...(r.hidden ?? []), ...stone.sections.filter((s) => s !== 'skills')])] }), false), btn('Yes', () => done())]
      break
    }
    case 'daily': {
      head = 'How did you sleep?'
      const night = (quality: Quality) => done({ ...r, nights: [{ id: newId(), date: today(), quality }, ...(r.nights ?? [])] })
      btns = [btn('Well', () => night('well'), false), btn('OK', () => night('ok'), false), btn('Poorly', () => night('poorly'), false)]
      break
    }
    case 'senses': {
      const sens = ctx.app.sensory
      const opts = SENSE_NAMES.slice(0, 6).map((s) => ({ id: s, name: SENSE_LABEL[s] }))
      const on = ticks ?? []
      head = 'What bothers you most?'
      body = checks(opts, on)
      btns = [btn('Keep', () => done({ ...r, sensory: { ...sens, levels: { ...sens.levels, ...Object.fromEntries(on.map((s) => [s as SenseName, Math.max(3, sens.levels[s as SenseName] ?? 0)])) } } }))]
      break
    }
    case 'me': {
      head = 'What matters to you?'
      btns = [btn('Sort my values', () => { done(); go({ name: 'valueSort' }) })]
      break
    }
  }
  return (
    <section class="ob-card" style={`--c:${SECTIONS[stone.color].color};--t:${SECTIONS[stone.color].tint}`}>
      <div class="ob-head"><span>{head}</span><button class="ob-x" aria-label="Not now" onClick={() => done()}>✕</button></div>
      {body}
      <div class="ob-btns">{btns}</div>
    </section>
  )
}
