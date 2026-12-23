import { useState } from 'preact/hooks'
import { newId } from '../model'
import { EXAMPLE_PATS, addPat, newEvent, norm, withExamples, type Redesign } from './data'
import { SENSE_NAMES, today, type Quality, type SenseName } from './extras'
import { STONES, asked, next, started, type Stone } from './onboard'
import { FootBtn, Page } from './ui'
import { SECTIONS, type SectionId } from './theme'
import type { Ctx, Screen } from './pages'

/** The first visit: what to track, then how to start. Nothing else shows until both are answered. */
export function FirstVisit({ r, set }: { r: Redesign; set: Ctx['set'] }) {
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState('')
  const [otherOn, setOtherOn] = useState(false)
  const [howStart, setHowStart] = useState(false)
  const flip = (n: string) => setPicked(picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n])

  const start = (allNow: boolean) => {
    let r2 = withExamples(r, picked)
    const name = other.trim()
    if (otherOn && name && !r2.pats.some((p) => norm(p.name) === norm(name))) r2 = addPat(r2, name)[0]
    set({ ...r2, onboard: started(r2.onboard ?? { step: 0, day: '' }, allNow) })
  }

  if (howStart) return (
    <Page section="patterns" title="How do you want to start?" onBack={() => setHowStart(false)}>
      <div class="ob-start">
        <button class="tile full" style={`--c:${SECTIONS.events.color}`} onClick={() => start(false)}>A little at a time<span>a new part each visit</span></button>
        <button class="tile full" style={`--c:${SECTIONS.patterns.color}`} onClick={() => start(true)}>Everything now<span>all of it on Home</span></button>
      </div>
    </Page>
  )

  const row = (name: string, small: string) => (
    <label class="row check" key={name}>
      <input type="checkbox" checked={picked.includes(name)} onChange={() => flip(name)} />
      <span class="row-name">{name}</span>
      <span class="row-small">{small}</span>
    </label>
  )
  return (
    <Page section="patterns" title="What do you want to track?" footer={<FootBtn onClick={() => setHowStart(true)}>Next</FootBtn>}>
      <div class="stripes">
        {EXAMPLE_PATS.map((ex, i) => <div class={`stripe c1${i % 2 ? '' : ' on'}`} key={ex.name}>{row(ex.name, ex.symptoms.slice(0, 2).join(', '))}</div>)}
        <div class={`stripe c1${EXAMPLE_PATS.length % 2 ? '' : ' on'}`}>
          <label class="row check">
            <input type="checkbox" checked={otherOn && !!other.trim()} onChange={() => setOtherOn(!otherOn)} aria-label="Something else" />
            <input class="ob-name" value={other} placeholder="Something else" onInput={(e) => { setOther(e.currentTarget.value); setOtherOn(!!e.currentTarget.value.trim()) }} />
          </label>
        </div>
      </div>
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
      const pat = r.pats.find((p) => p.tools.length)
      if (!pat) {
        head = 'What helps you?'
        btns = [btn('Open Tools', () => { done(); go({ name: 'tools' }) })]
        break
      }
      const opts = pat.tools.map((id) => r.items.find((x) => x.id === id)).filter((x) => !!x)
      const on = ticks ?? pat.tools
      head = `What helps your ${pat.name}?`
      body = checks(opts, on)
      btns = [btn('Keep', () => done({ ...r, pats: r.pats.map((p) => (p === pat ? { ...p, tools: p.tools.filter((t) => on.includes(t)) } : p)) }))]
      break
    }
    case 'calm': {
      head = 'Want calming things?'
      btns = [btn('Not for me', () => done({ ...r, hidden: [...new Set([...(r.hidden ?? []), ...stone.sections])] }), false), btn('Yes', () => done())]
      break
    }
    case 'daily': {
      head = 'How did you sleep?'
      const night = (quality: Quality) => done({ ...r, nights: [{ id: newId(), date: today(), quality }, ...(r.nights ?? []).filter((x) => x.date !== today())] })
      btns = [btn('Well', () => night('well'), false), btn('OK', () => night('ok'), false), btn('Poorly', () => night('poorly'), false)]
      break
    }
    case 'senses': {
      const sens = ctx.app.sensory
      const opts = SENSE_NAMES.slice(0, 6).map((s) => ({ id: s, name: s }))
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
