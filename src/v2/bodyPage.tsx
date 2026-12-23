import { useContext, useState } from 'preact/hooks'
import { addItem, newEvent, type Ev, type Redesign } from './data'
import { BODY, SHAPES, areaOn, bodyGroup, type BodyView } from './body'
import type { Ctx } from './pages'
import { BigWord, FootBtn, Hold, Page, Panel } from './ui'

const norm = (s: string) => s.trim().toLowerCase()

/**
 * The body beside its words. Tap an area of the body (or All over) and its words fill the column on the right.
 * onWord is what tapping a word does; words in chosen show filled in.
 */
export function BodyPicker({ chosen = [], onWord }: { chosen?: string[]; onWord: (word: string) => void }) {
  const [view, setView] = useState<BodyView>('front')
  const [at, setAt] = useState('chest')
  const area = BODY.find((a) => a.id === at)!
  const pick = (v: BodyView) => {
    setView(v)
    // Keep the same part of the body when turning it round.
    if (area.shape) setAt(areaOn(v, area.shape).id)
  }
  const on = chosen.map(norm)
  return (
    <div class="body">
      <div class="body-left">
        <div class="body-turn" role="group" aria-label="Front or back">
          {(['front', 'back'] as const).map((v) => <button key={v} class={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => pick(v)}>{v === 'front' ? 'Front' : 'Back'}</button>)}
        </div>
        <svg class="body-fig" viewBox="0 0 200 440" role="group" aria-label={view === 'front' ? 'Body, front' : 'Body, back'}>
          {SHAPES.map(([shape, d]) => {
            const a = areaOn(view, shape)
            return (
              <path key={shape} d={d} class={a.id === at ? 'on' : ''} role="button" tabIndex={0} aria-label={a.name} aria-pressed={a.id === at}
                onClick={() => setAt(a.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAt(a.id) } }} />
            )
          })}
          {view === 'back' && <path class="body-spine" d="M100 96V276" />}
        </svg>
        <button class={`body-all${at === 'all' ? ' on' : ''}`} aria-pressed={at === 'all'} onClick={() => setAt('all')}>All over</button>
      </div>
      <div class="body-words">
        <Hold text={area.name} class="body-name" />
        {area.lines.map((l, i) => (
          <div key={`${area.id}${i}`} class="body-line">
            {l.words.map((w) => <Hold key={w} text={w} class={`body-word${on.includes(norm(w)) ? ' on' : ''}`} onTap={() => onWord(w)} />)}
          </div>
        ))}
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
      <BodyPicker chosen={names} onWord={(w) => {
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
    ? <><FootBtn quiet onClick={() => { setLogging(false); setPicked([]) }}>Cancel</FootBtn><FootBtn log onClick={next}>Next</FootBtn></>
    : <FootBtn log onClick={() => setLogging(true)}>Log</FootBtn>
  return (
    <Page section="symptoms" title="Body" onBack={ctx.back} footer={footer}>
      <BodyWords logging={logging} picked={picked} setPicked={setPicked} />
    </Page>
  )
}

/** Inside the page, so a tap reaches the page's big-word screen. */
function BodyWords({ logging, picked, setPicked }: { logging: boolean; picked: string[]; setPicked: (p: string[]) => void }) {
  const show = useContext(BigWord)
  return <BodyPicker chosen={logging ? picked : []} onWord={(w) => {
    if (!logging) { show(w); return }
    setPicked(picked.includes(w) ? picked.filter((x) => x !== w) : [...picked, w])
  }} />
}
