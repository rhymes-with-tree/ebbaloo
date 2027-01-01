import { useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import { defaultTimer, type TimerPrefs, type TimerStyle } from './extras'
import type { Ctx } from './pages'
import { begin, busy, canStayAwake, closeEnded, ended, fmt, leftNow, prepare, reset, skip, startPause, started, staysAwake, timerState, useTimer, type Step } from './timer'
import { isDim, useDim } from './dim'
import { getSettings, setChime, tryChime, useSound } from './sound'
import { FootBtn, Page } from './ui'

const STYLES: TimerStyle[] = ['Pie', 'Bar', 'Dots', 'Ring']
/** The time that's used up: pale on a light page, dark in Dark mode. */
const used = () => (isDim() ? '#3d3c47' : '#D6D4E0')
/** A picked color as it's drawn. In Dark mode one that's too dark to see on the page is made lighter. */
export function shown(color: string, dim = isDim()): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color)
  if (!dim || !m) return color
  let c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
  const bright = (x: number[]) => { const [r, g, b] = x.map((v) => { const k = v / 255; return k <= 0.03928 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  // 4.5 to 1 against the dark page (#17171a)
  while ((bright(c) + 0.05) / (bright([23, 23, 26]) + 0.05) < 4.5) c = c.map((v) => Math.min(255, v + Math.max(4, (255 - v) * 0.08)))
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

/** Draws how much time is left: a pie, a bar, ten dots or a ring, each emptying as it goes. */
function drawTimer(x: CanvasRenderingContext2D, W: number, H: number, style: TimerStyle, k: number, color: string) {
  const LIGHT = used()
  x.clearRect(0, 0, W, H)
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.42
  if (style === 'Pie') {
    x.fillStyle = LIGHT; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill()
    x.fillStyle = color; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + k * 2 * Math.PI); x.closePath(); x.fill()
  } else if (style === 'Bar') {
    const w = W * 0.34, h = H * 0.9, l = cx - w / 2, t = (H - h) / 2
    x.fillStyle = LIGHT; x.beginPath(); x.roundRect(l, t, w, h, w * 0.2); x.fill()
    x.save(); x.beginPath(); x.roundRect(l, t, w, h, w * 0.2); x.clip()
    x.fillStyle = color; x.fillRect(l, t + h * (1 - k), w, h * k); x.restore()
  } else if (style === 'Dots') {
    const r = Math.min(W / 6, H / 11)
    for (let i = 0; i < 10; i++) {
      // the last one lit shrinks as its part of the time goes
      const part = Math.min(1, Math.max(0, k * 10 - i)), px = cx + (i % 2 ? 1 : -1) * r * 1.4, py = H * 0.1 + Math.floor(i / 2) * (H * 0.2)
      x.fillStyle = LIGHT; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill()
      if (part > 0) { x.fillStyle = color; x.beginPath(); x.arc(px, py, r * Math.sqrt(part), 0, 7); x.fill() }
    }
  } else {
    x.lineWidth = R * 0.24; x.lineCap = 'round'
    x.strokeStyle = LIGHT; x.beginPath(); x.arc(cx, cy, R * 0.88, 0, 7); x.stroke()
    if (k > 0) { x.strokeStyle = color; x.beginPath(); x.arc(cx, cy, R * 0.88, -Math.PI / 2, -Math.PI / 2 + k * 2 * Math.PI); x.stroke() }
  }
}

function TimerCanvas({ style, k, color }: { style: TimerStyle; k: number; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, dpr = Math.min(2, devicePixelRatio || 1)
    if (cv.width !== cv.clientWidth * dpr) { cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr }
    drawTimer(cv.getContext('2d')!, cv.width, cv.height, style, k, color)
  })
  return <canvas ref={ref} class="timer-cv" role="img" aria-label="Time left" />
}

/** What a timed run can and can't do on a phone, or, on another page, that a run is going and Start here takes its place. */
export function RunNote({ mine }: { mine: boolean }) {
  const st = timerState()
  if (!busy()) return null
  return <p class="timer-note">{mine
    ? st.running && (st.quiet ? 'No sound when it ends, and the screen can go off.'
      : `${staysAwake() ? 'The screen stays on while this runs. ' : canStayAwake() ? "This device isn't keeping the screen on (low battery can do that). " : ''}If you lock the phone, it keeps the time but can't make a sound.`)
    : `${st.label || 'Another timer'} is still going. Start here stops it.`}</p>
}

/** Whether a chime plays, and how loud, shown before anything starts. The same one everywhere something is timed. */
export function ChimeRow({ what = "Chime when the time's up" }: { what?: string }) {
  useSound()
  const { on, vol } = getSettings().chime
  return (
    <div class="chime-row">
      <label><input type="checkbox" checked={on} onChange={(e) => setChime({ on: e.currentTarget.checked })} /> {what}</label>
      {on && <span><input type="range" class="snd-range" min={5} max={100} value={Math.round(vol * 100)} aria-label="Chime volume" onInput={(e) => setChime({ vol: Number(e.currentTarget.value) / 100 })} />
        <button type="button" class="pick-group" onClick={tryChime}>Hear it</button></span>}
    </div>
  )
}

const WHAT: Record<string, string> = { timer: 'Your timer', sets: 'Your set of timers' }
/** A run that ended while nobody was looking, until it's closed. name is a routine's name. */
export function EndedNote({ name, onOpen }: { name?: string; onOpen?: () => void }) {
  useTimer()
  const e = ended()
  if (!e) return null
  const at = new Date(e.at), day = at.toDateString() === new Date().toDateString() ? '' : `${at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, `
  const text = `${WHAT[e.owner] ?? name ?? 'Your routine'} ended at ${day}${at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  return (
    <div class="ended-note" role="status">
      {onOpen ? <button class="ended-open" onClick={onOpen}>{text} ›</button> : <span>{text}</span>}
      <button class="undo-x" aria-label="Close this note" onClick={closeEnded}>✕</button>
    </div>
  )
}

/** A number that can be emptied and retyped. It's saved as soon as it makes sense, and put right on leaving the box. */
export function NumBox({ value, min, max = Infinity, step, label, onSave }: { value: number; min: number; max?: number; step?: number; label: string; onSave: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const ok = (t: string) => { const n = Number(t); return t.trim() && Number.isFinite(n) && n >= min && n <= max ? n : null }
  return <input class="num-in" type="number" inputmode={step && step < 1 ? 'decimal' : 'numeric'} min={min} max={Number.isFinite(max) ? max : undefined} step={step} value={text ?? value} aria-label={label}
    onFocus={(e) => e.currentTarget.select()}
    onInput={(e) => { const t = e.currentTarget.value; setText(t); const n = ok(t); if (n !== null) onSave(n) }}
    onBlur={() => {
      // out of range goes to the nearest that's allowed; empty goes back to what it was
      const n = Number(text)
      if (text !== null && text.trim() && Number.isFinite(n)) onSave(Math.min(max, Math.max(min, n)))
      setText(null)
    }} />
}

export function TimerPage({ ctx }: { ctx: Ctx }) {
  const { r, set, back } = ctx
  const p = r.timer ?? defaultTimer()
  const [picked, setMode] = useState<'timer' | 'sets'>(() => (((busy() || timerState().done) && timerState().owner === 'sets') || ended()?.owner === 'sets' ? 'sets' : 'timer'))
  useDim()
  // Lights out runs here too, until it's done or reset.
  const lights = timerState().owner === 'lights' && busy()
  const mode = lights ? 'lights' : picked
  const save = (change: Partial<TimerPrefs>) => set({ ...r, timer: { ...p, ...change } })
  const steps: Step[] = lights ? timerState().steps : mode === 'timer'
    ? [{ name: '', sec: Math.max(1, p.min * 60 + p.sec), color: p.color }]
    : p.steps.map((s) => ({ name: s.name, sec: Math.max(1, Math.round(s.min * 60)), color: s.color }))
  const key = JSON.stringify([mode, steps, p.rounds])
  const rounds = mode === 'sets' ? p.rounds : 1, name = lights ? 'Lights out' : mode === 'sets' ? 'A set of timers' : 'A timer'
  useEffect(() => { if (!lights) prepare(mode, steps, rounds, name) }, [key])
  const st = useTimer(true)
  const mine = st.owner === mode
  const cur = mine ? st.steps[st.idx] ?? steps[0] : steps[0]
  const left = mine ? leftNow() : cur.sec
  const k = cur.sec ? left / cur.sec : 0
  const showOpts = !mine || !started() || st.done
  const color = shown(cur.color)

  return (
    <Page section="timer" onBack={back}
      footer={<><FootBtn log onClick={() => (mine ? startPause() : begin(mode, steps, rounds, name))}>{mine && st.running ? 'Pause' : 'Start'}</FootBtn>
        {mode === 'sets' && mine && busy() && <FootBtn onClick={skip}>Next</FootBtn>}
        <FootBtn onClick={() => {
          if (!mine) return
          const was = started(), undo = reset()
          if (!lights) prepare(mode, steps, rounds, name)
          if (was) ctx.offer('Timer reset', undo)
        }}>Reset</FootBtn></>}>
      <EndedNote name={r.routines?.find((x) => x.id === ended()?.owner)?.name} />
      {lights && <div class="timer-step">Lights out</div>}
      {showOpts && <div class="chips">
          {(['timer', 'sets'] as const).map((m) => <button key={m} class={`pick-group${mode === m ? ' on' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'timer' ? 'Timer' : 'Sets'}</button>)}
        </div>}
      <div class="chips">
        {STYLES.map((s) => <button key={s} class={`pick-group${p.style === s ? ' on' : ''}`} aria-pressed={p.style === s} onClick={() => save({ style: s })}>{s}</button>)}
      </div>
      {mode === 'sets' && <div class="timer-step" style={`color:${color}`}>{cur.name}</div>}
      <TimerCanvas style={p.style} k={k} color={color} />
      <div class="timer-time" style={`color:${color}`}>{fmt(left)}</div>
      {mode === 'sets' && <div class="timer-sub">Step {mine ? st.idx + 1 : 1} of {steps.length} · Round {mine ? st.round : 1} of {p.rounds}</div>}
      <RunNote mine={mine} />
      {showOpts && <ChimeRow what={mode === 'sets' ? 'Chime between steps and at the end' : undefined} />}
      {showOpts && mode === 'timer' && <div class="timer-opts">
        <div class="chips">
          <NumBox min={0} max={600} value={p.min} label="Minutes" onSave={(n) => save({ min: Math.floor(n) })} /><span>min</span>
          <NumBox min={0} max={59} value={p.sec} label="Seconds" onSave={(n) => save({ sec: Math.floor(n) })} /><span>sec</span>
        </div>
        <div class="chips">{[1, 5, 10, 15, 20, 30, 60].map((m) => <button key={m} class={`pick-group${p.min === m && !p.sec ? ' on' : ''}`} onClick={() => save({ min: m, sec: 0 })}>{m}m</button>)}</div>
        <div class="chips"><span>Color</span><input type="color" class="sp-color" value={p.color} aria-label="Color" onInput={(e) => save({ color: e.currentTarget.value })} /></div>
      </div>}
      {showOpts && mode === 'sets' && <div class="timer-opts">
        <div class="set-steps">
          {p.steps.map((s, i) => (
            <div class={`set-step${i % 2 === 0 ? ' on' : ''}`} key={s.id}>
              <input class="field slim" value={s.name} aria-label="Step name" onInput={(e) => save({ steps: p.steps.map((x) => x.id === s.id ? { ...x, name: e.currentTarget.value } : x) })} />
              <NumBox min={0.5} max={600} step={0.5} value={s.min} label={`Minutes for ${s.name || 'this step'}`} onSave={(n) => save({ steps: p.steps.map((x) => x.id === s.id ? { ...x, min: n } : x) })} />
              <input type="color" class="sp-color" value={s.color} aria-label="Step color" onInput={(e) => save({ steps: p.steps.map((x) => x.id === s.id ? { ...x, color: e.currentTarget.value } : x) })} />
              <button class="x" disabled={p.steps.length < 2} aria-label={`Remove ${s.name}`} onClick={() => save({ steps: p.steps.filter((x) => x.id !== s.id) })}>✕</button>
            </div>
          ))}
        </div>
        <button class="plain-add" onClick={() => save({ steps: [...p.steps, { id: newId(), name: `Step ${p.steps.length + 1}`, min: 5, color: '#985F58' }] })}>+ Add step</button>
        <div class="chips"><span>Rounds</span>
          <span class="sp-step">
            <button onClick={() => save({ rounds: Math.max(1, p.rounds - 1) })} aria-label="Fewer rounds">−</button><b>{p.rounds}</b>
            <button onClick={() => save({ rounds: Math.min(20, p.rounds + 1) })} aria-label="More rounds">+</button>
          </span>
        </div>
      </div>}
    </Page>
  )
}
