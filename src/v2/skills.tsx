import { Fragment, type ComponentChildren } from 'preact'
import { useContext, useEffect, useState } from 'preact/hooks'
import { newId } from '../model'
import { linkTool, newEvent, type Redesign } from './data'
import { WHEEL, SENSE_LABEL, SENSE_NAMES, type Exercise, type SenseEntry } from './extras'
import { routinesOf } from './daily'
import { ForPats, type Ctx, type Screen } from './pages'
import { playable } from './playable'
import { chime, toggleNamed, unlockAudio, useSound } from './sound'
import { ChimeRow } from './timerPage'
import { UrgentPanel, peopleOf, setPeople } from './urgent'
import { Bar, BigWord, EmptyStart, FootBtn, Hold, Page, Stripes } from './ui'

// ---------- What each skill is ----------

/**
 * DBT and ACT skills, in our own words (the published worksheets are copyrighted). Changes for autistic and ADHD people:
 * exact actions and times, plain literal words, one reason line, gentler versions, about a minute each, no streaks.
 */
export interface Skill { id: string; name: string; meaning: string; group: string; why: string; min: number; how: string[] }

export const SKILL_GROUPS = ['HARD MOMENT', 'BIG FEELING', 'PEOPLE', 'THOUGHTS']

export const SKILLS: Skill[] = [
  { id: 'stop', name: 'STOP', meaning: 'pause first', group: 'HARD MOMENT', min: 1,
    why: 'A pause gives an urge time to drop before you act on it.',
    how: ['Stop: pause for 5 seconds. Your body can move if it needs to', 'Take a step back: breathe out slowly 3 times', 'Observe: notice what is around you and in your body', 'Proceed: pick what to do next'] },
  { id: 'tipp', name: 'TIPP', meaning: 'calm my body fast', group: 'HARD MOMENT', min: 2,
    why: 'Changing your body changes how strong the feeling is, fast.',
    how: ['Cool down your face', 'Move for a minute', 'Breathe out longer than in', 'Squeeze, then let go'] },
  { id: 'soothe', name: 'Self-soothe', meaning: 'my senses', group: 'HARD MOMENT', min: 3,
    why: 'Things your senses like can settle your body.',
    how: ['Pick something from your Sensory seek list', 'Stay with it for a few minutes'] },
  { id: 'anchor', name: 'Dropping anchor', meaning: 'come back here', group: 'HARD MOMENT', min: 1,
    why: 'Feeling your body and the room helps a storm of thoughts pass without carrying you off.',
    how: ['Notice what is here: a thought, a feeling, an ache', 'Press your feet into the floor for 5 seconds', 'Name 3 things you can see, hear or touch'] },
  { id: 'facts', name: 'Check the facts', meaning: 'does it fit?', group: 'BIG FEELING', min: 3,
    why: 'Sometimes a feeling fits what happened and sometimes it fits a story about it. Both are worth knowing.',
    how: ['Write what happened, only what a camera would see', 'Name the feeling and how strong', 'Write what you are telling yourself', 'Think of other ways it could be', 'Decide if the feeling fits'] },
  { id: 'opposite', name: 'Opposite action', meaning: 'do the other thing', group: 'BIG FEELING', min: 2,
    why: 'When a feeling does not fit the facts, doing a little of the opposite can shrink it.',
    how: ['Check: is this a feeling, or too much?', 'Name the feeling and the urge', 'Do a small opposite for 2 minutes'] },
  { id: 'dearman', name: 'DEAR MAN', meaning: 'ask or say no', group: 'PEOPLE', min: 3,
    why: 'A short script written ahead makes asking easier when the moment comes.',
    how: ['Say what happened', 'Say how it is for you', 'Ask clearly, or say no', 'Say why it helps them too'] },
  { id: 'unhook', name: 'Unhooking', meaning: 'sticky thoughts', group: 'THOUGHTS', min: 1,
    why: 'Seeing a thought as a thought makes it easier to put down.',
    how: ['Write the thought', 'Read: "I\'m having the thought that…"', 'Read: "I notice I\'m having the thought that…"'] },
]

/** Ones that can get in the way of exposure therapy (for OCD, a phobia or panic), so their pages say who to ask. */
const EXPOSURE = ['tipp', 'soothe', 'facts']

/** Ones with answers to write, which stay until Start fresh. */
const FORMS = ['facts', 'opposite', 'dearman', 'unhook']

export const skillOf = (id: string) => SKILLS.find((s) => s.id === id)

/** What someone wrote or picked on a skill's page, kept between visits. */
export type SkillNotes = Record<string, Record<string, string>>

const notesOf = (r: Redesign, id: string) => r.skills?.[id] ?? {}
const setNote = (r: Redesign, id: string, key: string, value: string): Redesign =>
  ({ ...r, skills: { ...r.skills, [id]: { ...notesOf(r, id), [key]: value } } })

/** Adds a skill to My Practice, under SKILLS, every day. Returns r as it is if it's there already. */
export function practiceSkill(r: Redesign, s: Skill): [Redesign, Exercise] {
  const p = r.practice ?? { exs: [], done: {} }
  const have = p.exs.find((x) => x.skill === s.id)
  if (have) return [r, have]
  const ex: Exercise = { id: newId(), name: s.name, group: 'SKILLS', summary: s.meaning, how: s.how, days: [0, 1, 2, 3, 4, 5, 6], skill: s.id }
  return [{ ...r, practice: { ...p, exs: [...p.exs, ex] } }, ex]
}

/** Adds a skill as the last step of a routine, opening the skill. */
export function routineSkill(r: Redesign, routineId: string, s: Skill): Redesign {
  const rs = routinesOf(r)
  return { ...r, routines: rs.map((rt) => rt.id === routineId ? { ...rt, steps: [...rt.steps, { id: newId(), name: s.name, min: s.min, link: { name: 'skill', id: s.id } }] } : rt) }
}

// ---------- Small parts ----------

/** A countdown ring that runs once from secs to 0 while on, then calls done. */
function Countdown({ secs, on, done, label }: { secs: number; on: boolean; done?: () => void; label?: string }) {
  const [left, setLeft] = useState(secs)
  useEffect(() => { setLeft(secs) }, [secs])
  useEffect(() => {
    if (!on) return
    const end = Date.now() + left * 1000
    const t = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(l)
      if (l === 0) { clearInterval(t); chime([523, 784], 0.7); done?.() }
    }, 200)
    return () => clearInterval(t)
  }, [on])
  const k = 1 - left / secs
  return (
    <span class="sk-count">
      <span class="sk-ring" style={`background:conic-gradient(var(--c) 0 ${(k * 100).toFixed(1)}%, var(--stripe) 0)`} aria-hidden="true" />
      <span>{left > 0 ? `${left} sec${label ? ` · ${label}` : ''}` : 'Done'}</span>
    </span>
  )
}

/** A row with a small dropdown on its own line (Stellyn: choices go in a dropdown, never a row of buttons). */
function Pick({ label, value, options, onPick, aria }: { label: ComponentChildren; value: string; options: [string, string][]; onPick: (v: string) => void; aria: string }) {
  return (
    <div class="row sk-pick"><span class="row-name">{label}</span>
      <select class="sk-dd" value={value} aria-label={aria} onChange={(e) => onPick(e.currentTarget.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>
  )
}

/** Feelings from the wheel, by core feeling. */
function FeelPick({ value, onPick, label = 'The feeling' }: { value: string; onPick: (v: string) => void; label?: string }) {
  return (
    <div class="row sk-pick"><span class="row-name">{value ? value.split(':')[1] : label}</span>
      <select class="sk-dd" value={value} aria-label={label} onChange={(e) => onPick(e.currentTarget.value)}>
        <option value="">Feelings ▾</option>
        {WHEEL.map((w) => <optgroup key={w.core} label={w.core}>
          {[w.core, ...w.cols.flat()].map((x) => <option key={x} value={`${w.core}:${x}`}>{x}</option>)}
        </optgroup>)}
      </select>
    </div>
  )
}

const ZERO_TEN: [string, string][] = [['', '0–10'], ...Array.from({ length: 11 }, (_, i) => [String(i), String(i)] as [string, string])]

function Box({ label, value, set, placeholder, rows = 1 }: { label: string; value: string; set: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <label class="sk-label">{label}
      {rows > 1
        ? <textarea class="field" rows={rows} value={value} placeholder={placeholder} onChange={(e) => set(e.currentTarget.value)} />
        : <input class="field" value={value} placeholder={placeholder} onChange={(e) => set(e.currentTarget.value)} />}
    </label>
  )
}

/** Plain text you can still press and hold to see big. */
const Say = ({ children }: { children: string }) => <div class="sk-say"><Hold text={children} class="sk-say-hold" /></div>

/** A footer button that shows text filling the screen. */
function ShowBig({ text, children }: { text: string; children: ComponentChildren }) {
  const show = useContext(BigWord)
  return <FootBtn onClick={() => text.trim() && show(text)}>{children}</FootBtn>
}

// ---------- The list ----------

export function SkillsPage({ ctx }: { ctx: Ctx }) {
  const { go, back, r, set } = ctx
  const [urgent, setUrgent] = useState(false)
  return (
    <Page section="skills" onBack={back} footer={<FootBtn log onClick={() => go({ name: 'log', isNew: true, ev: newEvent() })}>Log</FootBtn>}>
      {SKILL_GROUPS.map((g) => (
        <Fragment key={g}>
          <Bar>{g}</Bar>
          <Stripes cols={1} blocks={SKILLS.filter((s) => s.group === g).map((s) => [
            <div class="row" key={s.id}><Hold text={s.name} class="row-main" onTap={() => go({ name: 'skill', id: s.id })}>
              <span class="row-name">{s.name}</span><span class="row-small">{s.meaning}</span><span class="row-go" aria-hidden="true">›</span>
            </Hold></div>,
          ])} />
          {g === 'HARD MOMENT' && <Stripes cols={1} blocks={[[<div class="row" key="u"><Hold text="I need urgent help" class="row-main" onTap={() => setUrgent(true)}>
            <span class="row-name">Urgent help</span><span class="row-small">my people, 911, 988</span><span class="row-go" aria-hidden="true">›</span></Hold></div>]]} />}
        </Fragment>
      ))}
      {urgent && <UrgentPanel people={peopleOf(r)} onPeople={(people) => set(setPeople(r, people))} onClose={() => setUrgent(false)} />}
    </Page>
  )
}

// ---------- One skill ----------

/** Adds to My Practice or a routine, and tags it as a tool for patterns. */
function AddTo({ ctx, s }: { ctx: Ctx; s: Skill }) {
  const { r, set, go } = ctx
  const ex = r.practice?.exs.find((x) => x.skill === s.id)
  const rs = routinesOf(r)
  const inRoutines = rs.filter((rt) => rt.steps.some((st) => st.link?.name === 'skill' && st.link.id === s.id))
  return <>
    <Bar>ADD TO</Bar>
    <Stripes cols={1} blocks={[[
      <div class="row" key="p">
        {ex
          ? <Hold text="My Practice" class="row-main" onTap={() => go({ name: 'exercise', id: ex.id })}><span class="row-name">My Practice</span><span class="row-small">added</span><span class="row-go" aria-hidden="true">›</span></Hold>
          : <><span class="row-name">My Practice</span><button class="sk-dd" onClick={() => set(practiceSkill(r, s)[0], `${s.name} added to My Practice`)}>Add</button></>}
      </div>,
    ], [
      <div class="row" key="r"><span class="row-name">A routine{inRoutines.length > 0 && <span class="row-small sk-in"> · in {inRoutines.map((x) => x.name).join(', ')}</span>}</span>
        <select class="sk-dd" value="" aria-label="Add to a routine" onChange={(e) => {
          const rt = rs.find((x) => x.id === e.currentTarget.value)
          if (rt) set(routineSkill(r, rt.id, s), `${s.name} added to ${rt.name}`)
        }}>
          <option value="">Pick ▾</option>
          {rs.map((rt) => <option key={rt.id} value={rt.id}>{rt.name}</option>)}
        </select>
      </div>,
    ]]} />
    <ForPats ctx={ctx} thing={{ name: s.name, link: { name: 'skill', id: s.id } }} />
  </>
}

export function SkillPage({ ctx, id }: { ctx: Ctx; id: string }) {
  const s = skillOf(id)
  const [step, setStep] = useState(0)
  if (!s) return <Page section="skills" onBack={ctx.back} />
  const { r, set, go } = ctx
  const n = notesOf(r, id)
  const note = (key: string) => n[key] ?? ''
  const put = (key: string, v: string) => set(setNote(r, id, key, v))
  // Logging from a skill puts the skill in the log as something tried.
  const log = () => {
    const [r2, tool] = linkTool(r, s.name, { name: 'skill', id })
    if (r2 !== r) set(r2)
    go({ name: 'log', isNew: true, ev: newEvent({ tools: [{ id: tool.id }] }) })
  }
  const logBtn = <FootBtn log onClick={log}>Log</FootBtn>
  const page = (body: ComponentChildren, footer: ComponentChildren = logBtn, sub: string = s.meaning) => (
    <Page section="skills" title={s.name} onBack={ctx.back} sub={<div class="pg-sub">{sub}</div>} footer={footer}>
      <div class="plain sk-why">{s.why}</div>
      {EXPOSURE.includes(id) && <div class="sk-note sk-exposure">Doing exposure work? Ask your therapist when to use this.</div>}
      {body}
      {FORMS.includes(id) && Object.values(n).some((x) => x.trim()) && <button class="plain-add sk-fresh" onClick={() => {
        const { [id]: _, ...rest } = r.skills ?? {}
        set({ ...r, skills: rest }, 'Answers cleared')
      }}>Start fresh</button>}
      <AddTo ctx={ctx} s={s} />
    </Page>
  )
  switch (id) {
    case 'stop': return page(<Stop step={step} go={go} />,
      <>{step > 0 && <FootBtn onClick={() => setStep(step - 1)}>Back</FootBtn>}
        {step < 3 ? <FootBtn onClick={() => setStep(step + 1)}>Next</FootBtn> : <FootBtn onClick={() => setStep(0)}>Again</FootBtn>}{logBtn}</>,
      `Step ${step + 1} of 4 · ${s.meaning}`)
    case 'tipp': return page(<Tipp note={note} put={put} go={go} />)
    case 'soothe': return page(<Soothe ctx={ctx} />, <><FootBtn onClick={() => go({ name: 'senses' })}>Sensory</FootBtn>{logBtn}</>)
    case 'anchor': return page(<Anchor key={step} note={note} put={put} go={go} />,
      <><FootBtn onClick={() => setStep(step + 1)}>Again</FootBtn>{logBtn}</>, `round ${step + 1} · about 1 min`)
    case 'facts': return page(<Facts note={note} put={put} />,
      <><FootBtn onClick={() => go({ name: 'skill', id: 'opposite' })}>Opposite ›</FootBtn>{logBtn}</>)
    case 'opposite': return page(<Opposite note={note} put={put} go={go} />,
      <><FootBtn onClick={() => go({ name: 'timer' })}>Timer</FootBtn>{logBtn}</>)
    case 'dearman': {
      const script = ['d', 'e', 'a', 'r'].map(note).filter((x) => x.trim()).join(' ')
      return page(<DearMan note={note} put={put} />,
        <><SendBtn text={script} /><ShowBig text={script}>Read it</ShowBig>{logBtn}</>)
    }
    case 'unhook': return page(<Unhook note={note} put={put} go={go} />,
      <><ShowBig text={note('thought') ? `I notice I'm having the thought that ${lower(note('thought'))}` : ''}>Show big</ShowBig>{logBtn}</>)
  }
  return page(null)
}

const lower = (t: string) => { const x = t.trim().replace(/[.!]+$/, ''); return /^I\b/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1) }

/** Shares the script as a text (copies it where sharing isn't offered). */
function SendBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return <FootBtn onClick={async () => {
    if (!text.trim()) return
    if (navigator.share) { try { await navigator.share({ text }) } catch { /* closed */ } return }
    await navigator.clipboard?.writeText(text)
    setCopied(true)
  }}>{copied ? 'Copied' : 'Send as text'}</FootBtn>
}

type NoteProps = { note: (k: string) => string; put: (k: string, v: string) => void }
type Go = (s: Screen) => void

// ---------- STOP ----------

const STOP_STEPS = [
  { letter: 'S', title: 'Stop', text: 'Pause. Your body can move if it needs to.', secs: 5 },
  { letter: 'T', title: 'Take a step back', text: "Put down what you're holding. Breathe out slowly, 3 times.", secs: 15 },
  { letter: 'O', title: 'Observe', text: "Notice what's around you and what's in your body. Just notice.", secs: 10 },
  { letter: 'P', title: 'Proceed', text: "Pick what's next.", secs: 0 },
]

function Stop({ step, go }: { step: number; go: Go }) {
  const st = STOP_STEPS[step]
  return <>
    <div class="sk-letters">{STOP_STEPS.map((x, i) => <span key={x.letter} class={`sk-letter${i === step ? ' on' : ''}`}>{x.letter}</span>)}</div>
    <div class="sk-big">{st.title}</div>
    <Say>{st.text}</Say>
    {st.secs > 0 && <div class="sk-center"><Countdown key={step} secs={st.secs} on label={step === 1 ? '3 slow breaths' : undefined} /></div>}
    {st.secs > 0 && <ChimeRow />}
    {step === 2 && <div class="plain"><button class="link" onClick={() => go({ name: 'list', kind: 'scan' })}>Scan ›</button></div>}
    {step === 3 && <Stripes cols={1} blocks={[
      ['Nothing for now, and that\'s fine', 'Take a break'].map((t) => <div class="row" key={t}><Hold text={t} class="row-main"><span class="row-name">{t}</span></Hold></div>),
      [['Calm my body fast', 'tipp'], ['Come back here', 'anchor'], ['Say what I need', 'dearman']].map(([t, to]) => (
        <div class="row" key={to}><Hold text={t} class="row-main" onTap={() => go({ name: 'skill', id: to })}><span class="row-name">{t}</span><span class="row-small">{skillOf(to)!.name}</span><span class="row-go" aria-hidden="true">›</span></Hold></div>)),
    ]} />}
  </>
}

// ---------- TIPP ----------

const TIPP: { key: string; bar: string; gentle: [string, number]; strong?: [string, number] }[] = [
  { key: 'cool', bar: 'COOL DOWN', gentle: ['Cool cloth on your face', 30], strong: ['Face in cold water, hold your breath', 30] },
  { key: 'move', bar: 'MOVE', gentle: ['Swing your arms or march in place', 60], strong: ['Run, jump or dance hard', 300] },
  { key: 'squeeze', bar: 'SQUEEZE AND LET GO', gentle: ['Hands, then shoulders, then feet. Squeeze 5 sec, let go 5 sec', 30] },
]

function Tipp({ note, put, go }: NoteProps & { go: Go }) {
  const [running, setRunning] = useState<string | null>(null)
  const row = (t: (typeof TIPP)[number]) => {
    const strong = note(t.key) === 'strong' && t.strong
    const [text, secs] = strong ? t.strong! : t.gentle
    return <Fragment key={t.key}>
      <Bar>{t.bar}</Bar>
      <Stripes cols={1} blocks={[[
        <div class="row sk-pick" key="r">
          <Hold text={text} class="row-main" onTap={() => { unlockAudio(); setRunning(running === t.key ? null : t.key) }}><span class="row-name">{text}</span><span class="row-small">{secs >= 60 ? `${secs / 60} min` : `${secs} sec`}</span></Hold>
          {t.strong && <select class="sk-dd" value={strong ? 'strong' : 'gentle'} aria-label={`${t.bar} how strong`} onChange={(e) => put(t.key, e.currentTarget.value)}>
            <option value="gentle">Gentle</option><option value="strong">Strong</option>
          </select>}
        </div>,
        ...(running === t.key ? [<div class="sk-center" key="c"><Countdown secs={secs} on done={() => setRunning(null)} /></div>] : []),
      ]]} />
    </Fragment>
  }
  return <>
    <div class="sk-safety">Check with your doctor before cold water or hard exercise if you have a heart condition, an eating disorder, asthma, a cold allergy or another medical condition, are pregnant, or take a beta-blocker or other medicine that slows your heart. Keep the water above 50°F.</div>
    <ChimeRow />
    {row(TIPP[0])}{row(TIPP[1])}
    <Bar>SLOW BREATHING</Bar>
    <Stripes cols={1} blocks={[[<div class="row" key="b"><Hold text="Breathe out longer than in" class="row-main" onTap={() => go({ name: 'stimFull', id: 'breathe' })}>
      <span class="row-name">Breathe out longer than in</span><span class="row-small">Breathe</span><span class="row-go" aria-hidden="true">›</span></Hold></div>]]} />
    {row(TIPP[2])}
  </>
}

// ---------- Self-soothe ----------

function Soothe({ ctx }: { ctx: Ctx }) {
  const { go } = ctx
  const snd = useSound()
  const seek = ctx.app.sensory.items.filter((x) => x.side === 'seek')
  if (!seek.length) return <EmptyStart onClick={() => go({ name: 'senses' })}>Add things you like in Sensory</EmptyStart>
  const row = (x: SenseEntry) => {
    const p = playable(x.name, x.sense)
    const on = !!p && 'sound' in p && snd.playing.includes(p.sound)
    return <div class="row" key={x.id}>
      <Hold text={x.name} class={`row-main${on ? ' on' : ''}`} onTap={p ? () => {
        if ('stim' in p) go({ name: 'stimFull', id: p.stim })
        else toggleNamed(p)
      } : undefined}>
        <span class="row-name">{p && 'sound' in p ? '♪ ' : ''}{x.name}</span>
        {p && <span class="row-small">{'sound' in p ? (on ? 'playing' : 'plays here') : 'opens ›'}</span>}
      </Hold>
    </div>
  }
  return <>{SENSE_NAMES.map((sense) => {
    const xs = seek.filter((x) => x.sense === sense)
    return xs.length ? <Fragment key={sense}><Bar section="sensory">{SENSE_LABEL[sense].toUpperCase()}</Bar><Stripes cols={1} blocks={xs.map((x) => [row(x)])} /></Fragment> : null
  })}</>
}

// ---------- Dropping anchor ----------

const SENSE_PICKS: [string, string][] = [['see', 'see'], ['hear', 'hear'], ['touch', 'touch'], ['smell', 'smell']]

function Anchor({ note, put, go }: NoteProps & { go: Go }) {
  const [press, setPress] = useState(false)
  return <>
    <Bar>1 · NOTICE</Bar>
    <Say>Say what's here: a thought, a feeling, an ache.</Say>
    <Stripes cols={1} blocks={[[<div class="row" key="f"><Hold text="Feelings Wheel" class="row-main" onTap={() => go({ name: 'feelings' })}>
      <span class="row-name">Feelings Wheel</span><span class="row-small">optional</span><span class="row-go" aria-hidden="true">›</span></Hold></div>]]} />
    <Bar>2 · COME BACK TO MY BODY</Bar>
    <Say>Press your feet into the floor and your palms together. Hold 5 seconds.</Say>
    <div class="sk-center">{press ? <Countdown secs={5} on /> : <button class="foot-btn" onClick={() => { unlockAudio(); setPress(true) }}>Start 5 sec</button>}</div>
    <ChimeRow />
    <Bar>3 · LOOK AROUND</Bar>
    <Stripes cols={1} blocks={[[<Pick key="p" label="Name 3 things I can" value={note('sense') || 'see'} options={SENSE_PICKS} onPick={(v) => put('sense', v)} aria="Which sense" />]]} />
    <Say>Then notice what you're doing, and carry on.</Say>
  </>
}

// ---------- Check the facts ----------

const FITS: [string, string][] = [['', 'Pick ▾'], ['fits', 'Fits'], ['partly', 'Partly'], ['no', "Doesn't fit"], ['unsure', 'Not sure']]

function Facts({ note, put }: NoteProps) {
  return <div class="plain sk-form">
    <Box label="What happened (what a camera would see)" value={note('happened')} set={(v) => put('happened', v)} rows={2} />
    <div class="sk-label" />
    <Stripes cols={1} blocks={[[<FeelPick key="f" value={note('feeling')} onPick={(v) => put('feeling', v)} />,
      <Pick key="s" label="How strong" value={note('strength')} options={ZERO_TEN} onPick={(v) => put('strength', v)} aria="How strong" />]]} />
    <Box label="What I'm telling myself" value={note('story')} set={(v) => put('story', v)} />
    <Box label="Other ways it could be" value={note('other')} set={(v) => put('other', v)} rows={2} />
    <div class="sk-label">Does the feeling fit the facts?</div>
    <Stripes cols={1} blocks={[[<Pick key="x" label={note('fits') ? FITS.find(([v]) => v === note('fits'))![1] : 'Fits, partly, no, not sure'} value={note('fits')} options={FITS} onPick={(v) => put('fits', v)} aria="Does it fit" />]]} />
    <div class="sk-note">Too loud, too bright, or being treated badly are facts too.</div>
  </div>
}

// ---------- Opposite action ----------

/** The opposite of each feeling's usual urge, a little at a time. */
const OPPOSITE: Record<string, string> = {
  Scared: "Go toward it, a little at a time, if it's safe",
  Angry: 'Step away gently and be kind',
  Sad: 'Get moving, or reach out to someone',
  Ashamed: "Show up, if you didn't do anything wrong",
  Disgusted: "Move closer, if it's safe",
}

function Opposite({ note, put, go }: NoteProps & { go: Go }) {
  const which = note('which')
  const core = note('feeling').split(':')[0]
  const choose = (v: string) => <button class={`foot-btn${which === v ? ' solid' : ''}`} aria-pressed={which === v} onClick={() => put('which', which === v ? '' : v)}>{v === 'feeling' ? 'A feeling' : 'Too much'}</button>
  return <>
    <Bar>IS THIS A FEELING, OR TOO MUCH?</Bar>
    <div class="sk-two">{choose('feeling')}{choose('much')}</div>
    {which === 'much' && <>
      <Say>Overload or burnout needs rest, not pushing through.</Say>
      <Bar section="tools">REST FIRST</Bar>
      <Stripes cols={1} blocks={[[['Self-soothe', { name: 'skill', id: 'soothe' }], ['Soothe and Play', { name: 'stim' }], ['Sleep', { name: 'sleep' }], ['All tools', { name: 'toolsFor' }]].map(([t, to]) => (
        <div class="row" key={t as string}><Hold text={t as string} class="row-main" onTap={() => go(to as Screen)}><span class="row-name">{t as string}</span><span class="row-go" aria-hidden="true">›</span></Hold></div>))]} />
    </>}
    {which === 'feeling' && <>
      <Bar>FEELING</Bar>
      <Stripes cols={1} blocks={[[<FeelPick key="f" value={note('feeling')} onPick={(v) => put('feeling', v)} />]]} />
      <Bar>MY URGE</Bar>
      <div class="plain"><input class="field" value={note('urge')} placeholder="Avoid the phone call" onChange={(e) => put('urge', e.currentTarget.value)} aria-label="My urge" /></div>
      <Bar>THE OPPOSITE, SMALL</Bar>
      {OPPOSITE[core] && <div class="sk-note">{OPPOSITE[core]}</div>}
      <div class="plain"><input class="field" value={note('opposite')} placeholder="Call for 2 minutes" onChange={(e) => put('opposite', e.currentTarget.value)} aria-label="The opposite" /></div>
      <Bar>AFTER</Bar>
      <Stripes cols={1} blocks={[[<Pick key="a" label="Feeling now" value={note('after')} options={ZERO_TEN} onPick={(v) => put('after', v)} aria="Feeling now" />]]} />
    </>}
  </>
}

// ---------- DEAR MAN ----------

const DEAR: [string, string, string][] = [
  ['d', 'Say what happened', 'When…'],
  ['e', 'How it is for me', 'I feel… / It is hard for me…'],
  ['a', 'Ask clearly, or say no', 'Could you…? / No, I won\'t…'],
  ['r', 'Why it helps them too', 'It would help because…'],
]

function DearMan({ note, put }: NoteProps) {
  return <>
    <div class="plain sk-form">
      {DEAR.map(([k, label, ph]) => (
        <div class="sk-dm" key={k}><span class="sk-letter on">{k.toUpperCase()}</span>
          <Box label={label} value={note(k)} set={(v) => put(k, v)} placeholder={ph} /></div>
      ))}
    </div>
    <Bar>WHILE I SAY IT</Bar>
    <Stripes cols={1} blocks={[['M · Repeat my ask, calmly', 'A · Steady voice, look anywhere', 'N · Open to a trade'].map((t) =>
      <div class="row" key={t}><Hold text={t} class="row-main"><span class="row-name">{t}</span></Hold></div>)]} />
  </>
}

// ---------- Unhooking ----------

function Unhook({ note, put, go }: NoteProps & { go: Go }) {
  const t = note('thought').trim()
  return <>
    <div class="plain sk-form"><Box label="The thought" value={note('thought')} set={(v) => put('thought', v)} placeholder="I'm useless" /></div>
    {t && <div class="sk-steps">
      <div class="sk-l1">{t}</div>
      <div class="sk-l2">I'm having the thought that {lower(t)}</div>
      <div class="sk-l3">I notice I'm having the thought that {lower(t)}</div>
    </div>}
    <Bar>TRY ONE</Bar>
    <Stripes cols={1} blocks={[[
      <div class="row" key="s"><Hold text="Say it very slowly" class="row-main"><span class="row-name">Say it very slowly</span></Hold></div>,
      <div class="row" key="b"><Hold text="Sing it to a tune" class="row-main" onTap={() => go({ name: 'stimFull', id: 'drops' })}><span class="row-name">Sing it to a tune</span><span class="row-small">Birdsong</span><span class="row-go" aria-hidden="true">›</span></Hold></div>,
      <div class="row" key="t"><Hold text="Thanks, mind" class="row-main"><span class="row-name">Thank your mind for it</span></Hold></div>,
    ]]} />
  </>
}

