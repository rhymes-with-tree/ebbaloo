import { JournalRows } from './journalPages'
import { useContext, useState } from 'preact/hooks'
import { addItem, newEvent, type Ev, type Redesign } from './data'
import { BODY, RING, SHAPES, areaOn, bodyGroup, type BodyView } from './body'
import type { Ctx } from './pages'
import { BigWord, FootBtn, Hold, Page, Panel } from './ui'

const norm = (s: string) => s.trim().toLowerCase()

/** Circle places below are in a square this wide, scaled to the screen, like the Feelings Wheel. */
const BOX = 346

/** One round word: dark on a light tint, or white on deep brick when it's the middle one or already picked. */
function BodyCircle({ text, x, y, r, size, dark, pressed, onTap }: { text: string; x: number; y: number; r: number; size: number; dark?: boolean; pressed?: boolean; onTap: () => void }) {
  const longest = Math.max(...text.split(' ').map((w) => w.length))
  const fs = Math.min(size, (2 * r - 12) / (longest * 0.55))
  const pc = (v: number) => `${((v / BOX) * 100).toFixed(2)}%`
  return (
    <Hold text={text} class={`fw-circle${dark ? ' on' : ''}`} pressed={pressed} onTap={onTap}
      style={`left:${pc(BOX / 2 + x - r)};top:${pc(BOX / 2 + y - r)};width:${pc(2 * r)};height:${pc(2 * r)};font-size:${((fs / BOX) * 100).toFixed(2)}cqw;`
        + `background:${dark ? 'color-mix(in srgb, var(--c) 74%, #000)' : 'color-mix(in srgb, var(--c) 38%, #fff)'};color:${dark ? '#fff' : '#2c211d'}`} />
  )
}

/** The figure: each shape is one area of the body, front or back. */
function Figure({ view, at, onArea }: { view: BodyView; at: string | null; onArea: (id: string) => void }) {
  return (
    <svg class="body-fig" viewBox="-4 -4 208 448" role="group" aria-label={view === 'front' ? 'Body, front' : 'Body, back'}>
      {SHAPES.map(([shape, d]) => {
        const a = areaOn(view, shape)
        return (
          <path key={shape} d={d} class={a.id === at ? 'on' : ''} role="button" tabIndex={0} aria-label={a.name} aria-pressed={a.id === at}
            onClick={() => onArea(a.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onArea(a.id) } }} />
        )
      })}
      {view === 'back' && <path class="body-spine" d="M100 96V276" />}
    </svg>
  )
}

/**
 * The body, then circles like the Feelings Wheel. Tap an area of the body (or All over): the body moves to the corner
 * and the area's words open as circles round it. An area with lots of words opens to named parts first (Head: Eyes,
 * Ears...). Tapping the middle circle goes back a step. onWord is what tapping a word does; words in chosen show dark.
 */
export function BodyPicker({ chosen = [], picking, onWord }: { chosen?: string[]; /** Taps pick words, rather than showing them big. */ picking?: boolean; onWord: (word: string) => void }) {
  const [view, setView] = useState<BodyView>('front')
  const [at, setAt] = useState<string | null>(null)
  const [part, setPart] = useState(-1)
  const area = at ? BODY.find((a) => a.id === at)! : undefined
  const open = (id: string) => { setAt(id); setPart(-1) }
  const turn = (v: BodyView) => {
    setView(v)
    // Keep the same part of the body when turning it round.
    if (area?.shape) open(areaOn(v, area.shape).id)
  }
  const on = chosen.map(norm)
  const toggle = (
    <div class="body-turn" role="group" aria-label="Front or back">
      {(['front', 'back'] as const).map((v) => <button key={v} class={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => turn(v)}>{v === 'front' ? 'Front' : 'Back'}</button>)}
    </div>
  )
  const all = <button class={`body-all${at === 'all' ? ' on' : ''}`} aria-pressed={at === 'all'} onClick={() => open('all')}>All over</button>

  if (!area) return (
    <div class="body body-whole">
      {toggle}
      <Figure view={view} at={null} onArea={open} />
      {all}
    </div>
  )

  const words = area.lines.flatMap((l) => l.words)
  const parts = words.length > RING && part < 0
  const ring = (texts: string[]) => {
    const n = texts.length
    const d = n <= 6 ? 114 : 131, r = n <= 6 ? 54 : n <= 8 ? 48 : 45
    return texts.map((t, i) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2
      return { text: t, x: d * Math.cos(a), y: d * Math.sin(a), r, size: n <= 6 ? 19 : 17.5 }
    })
  }
  const line = part >= 0 ? area.lines[part] : undefined
  const shown = parts ? area.lines.map((l) => l.name!) : line ? line.words : words
  return (
    <div class="body">
      <div class="body-top">
        <div class="body-small"><Figure view={view} at={at === 'all' ? null : at} onArea={open} /></div>
        <div class="body-side">{toggle}{all}</div>
      </div>
      <div class="wheel body-wheel" role="group" aria-label={line?.name ?? area.name}>
        <div class="fw-box">
          <BodyCircle key={`mid:${line?.name ?? area.name}`} text={line?.name ?? area.name} x={0} y={0} r={52} size={24} dark
            onTap={() => (line ? setPart(-1) : setAt(null))} />
          {ring(shown).map((c, i) => (
            <BodyCircle key={c.text} {...c} dark={!parts && on.includes(norm(c.text))} pressed={parts || !picking ? undefined : on.includes(norm(c.text))}
              onTap={() => (parts ? setPart(i) : onWord(c.text))} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Adds a body word to an event as a symptom, making the symptom first if there isn't one with that name. */
export function addBodyWord(r: Redesign, e: Ev, word: string): [Redesign, Ev] {
  const [r2, item] = addItem(r, 'symptom', word, bodyGroup(word))
  return [r2, e.symptoms.some((s) => s.id === item.id) ? e : { ...e, symptoms: [...e.symptoms, { id: item.id }] }]
}

/** In the log: the body in a panel; tapping a word adds it to the symptoms, or takes it off again. */
export function BodyPanel({ ctx, e, onChange, onClose }: { ctx: Ctx; e: Ev; onChange: (e: Ev) => void; onClose: () => void }) {
  const { r, set } = ctx
  const names = e.symptoms.map((s) => r.items.find((x) => x.id === s.id)?.name ?? '')
  return (
    <Panel title="Body" onClose={onClose}>
      <BodyPicker picking chosen={names} onWord={(w) => {
        const had = e.symptoms.find((s) => norm(r.items.find((x) => x.id === s.id)?.name ?? '') === norm(w))
        if (had) { onChange({ ...e, symptoms: e.symptoms.filter((s) => s !== had) }); return }
        const [r2, e2] = addBodyWord(r, e, w)
        if (r2 !== r) set(r2)
        onChange(e2)
      }} />
    </Panel>
  )
}

/** The body as its own page: a tap shows the word big. Log turns taps into picks, then Next opens the log with them. */
export function BodyPage({ ctx }: { ctx: Ctx }) {
  const [logging, setLogging] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const next = () => {
    let r = ctx.r, e = newEvent()
    for (const w of picked) [r, e] = addBodyWord(r, e, w)
    if (r !== ctx.r) ctx.set(r)
    ctx.go({ name: 'log', isNew: true, ev: e })
  }
  const footer = logging
    ? <><FootBtn quiet onClick={() => setLogging(false)}>Cancel</FootBtn>{picked.length > 0 && <FootBtn quiet onClick={() => setPicked([])}>Clear</FootBtn>}<FootBtn log onClick={next}>Next</FootBtn></>
    : <FootBtn log onClick={() => setLogging(true)}>{picked.length ? `Log · ${picked.length}` : 'Log'}</FootBtn>
  return (
    <Page section="symptoms" title="Body" onBack={ctx.back} footer={footer}>
      <BodyWords logging={logging} picked={picked} setPicked={setPicked} />
      {!logging && <JournalRows ctx={ctx} match={(t) => t.kind === 'body'} />}
    </Page>
  )
}

/** Inside the page, so a tap reaches the page's big-word screen. */
function BodyWords({ logging, picked, setPicked }: { logging: boolean; picked: string[]; setPicked: (p: string[]) => void }) {
  const show = useContext(BigWord)
  return <BodyPicker picking={logging} chosen={logging ? picked : []} onWord={(w) => {
    if (!logging) { show(w); return }
    setPicked(picked.includes(w) ? picked.filter((x) => x !== w) : [...picked, w])
  }} />
}
