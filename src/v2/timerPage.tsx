import { useEffect, useRef, useState } from 'preact/hooks'
import { newId } from '../model'
import { defaultTimer, type TimerPrefs, type TimerStyle } from './extras'
import type { Ctx } from './pages'
import { begin, busy, canStayAwake, fmt, leftNow, prepare, reset, skip, startPause, started, timerState, useTimer, type Step } from './timer'
import { FootBtn, Page } from './ui'

const STYLES: TimerStyle[] = ['Pie', 'Bar', 'Dots', 'Ring']
const LIGHT = '#D6D4E0'

/** Draws how much time is left: a pie that shrinks, a bar that drains, ten dots going out, or a ring that fills. */
function drawTimer(x: CanvasRenderingContext2D, W: number, H: number, style: TimerStyle, k: number, color: string) {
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
      const on = i < Math.ceil(k * 10 - 1e-9)
      x.fillStyle = on ? color : LIGHT
      x.beginPath(); x.arc(cx + (i % 2 ? 1 : -1) * r * 1.4, H * 0.1 + Math.floor(i / 2) * (H * 0.2), r, 0, 7); x.fill()
    }
  } else {
    x.lineWidth = R * 0.24; x.lineCap = 'round'
    x.strokeStyle = LIGHT; x.beginPath(); x.arc(cx, cy, R * 0.88, 0, 7); x.stroke()
    if (k < 1) { x.strokeStyle = color; x.beginPath(); x.arc(cx, cy, R * 0.88, -Math.PI / 2, -Math.PI / 2 + (1 - k) * 2 * Math.PI); x.stroke() }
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
    ? st.running && `${canStayAwake() ? 'The screen stays on while this runs. ' : ''}If you lock the phone, it keeps the time but can't make a sound.`
    : `${st.label || 'Another timer'} is still going. Start here stops it.`}</p>
}

export function TimerPage({ ctx }: { ctx: Ctx }) {
  const { r, set, back } = ctx
  const p = r.timer ?? defaultTimer()
  const [mode, setMode] = useState<'timer' | 'sets'>(() => (busy() && timerState().owner === 'sets' ? 'sets' : 'timer'))
  const save = (change: Partial<TimerPrefs>) => set({ ...r, timer: { ...p, ...change } })
  const steps: Step[] = mode === 'timer'
    ? [{ name: '', sec: Math.max(1, p.min * 60 + p.sec), color: p.color }]
    : p.steps.map((s) => ({ name: s.name, sec: Math.max(1, Math.round(s.min * 60)), color: s.color }))
  const key = JSON.stringify([mode, steps, p.rounds])
  const rounds = mode === 'sets' ? p.rounds : 1, name = mode === 'sets' ? 'A set of timers' : 'A timer'
  useEffect(() => { prepare(mode, steps, rounds, name) }, [key])
  const st = useTimer(true)
  const mine = st.owner === mode
  const cur = mine ? st.steps[st.idx] ?? steps[0] : steps[0]
  const left = mine ? leftNow() : cur.sec
  const k = cur.sec ? left / cur.sec : 0
  const showOpts = !mine || !started() || st.done

  return (
    <Page section="timer" onBack={back}
      footer={<><FootBtn log onClick={() => (mine ? startPause() : begin(mode, steps, rounds, name))}>{mine && st.running ? 'Pause' : 'Start'}</FootBtn>
        {mode === 'sets' && mine && busy() && <FootBtn onClick={skip}>Next</FootBtn>}
        <FootBtn onClick={() => { if (mine) { reset(); prepare(mode, steps, rounds, name) } }}>Reset</FootBtn></>}>
      {showOpts && <>
        <div class="chips">
          {(['timer', 'sets'] as const).map((m) => <button key={m} class={`pick-group${mode === m ? ' on' : ''}`} onClick={() => setMode(m)}>{m === 'timer' ? 'Timer' : 'Sets'}</button>)}
        </div>
        <div class="chips">
          {STYLES.map((s) => <button key={s} class={`pick-group${p.style === s ? ' on' : ''}`} onClick={() => save({ style: s })}>{s}</button>)}
        </div>
      </>}
      {mode === 'sets' && <div class="timer-step" style={`color:${cur.color}`}>{cur.name}</div>}
      <TimerCanvas style={p.style} k={k} color={cur.color} />
      <div class="timer-time" style={`color:${cur.color}`}>{fmt(left)}</div>
      {mode === 'sets' && <div class="timer-sub">Step {mine ? st.idx + 1 : 1} of {steps.length} · Round {mine ? st.round : 1} of {p.rounds}</div>}
      <RunNote mine={mine} />
      {showOpts && mode === 'timer' && <div class="timer-opts">
        <div class="chips">
          <input class="num-in" type="number" inputmode="numeric" min={0} max={600} value={p.min} aria-label="Minutes" onInput={(e) => save({ min: Math.max(0, Number(e.currentTarget.value) || 0) })} /><span>min</span>
          <input class="num-in" type="number" inputmode="numeric" min={0} max={59} value={p.sec} aria-label="Seconds" onInput={(e) => save({ sec: Math.min(59, Math.max(0, Number(e.currentTarget.value) || 0)) })} /><span>sec</span>
        </div>
        <div class="chips">{[1, 5, 10, 15, 20, 30, 60].map((m) => <button key={m} class={`pick-group${p.min === m && !p.sec ? ' on' : ''}`} onClick={() => save({ min: m, sec: 0 })}>{m}m</button>)}</div>
        <div class="chips"><span>Color</span><input type="color" class="sp-color" value={p.color} aria-label="Color" onInput={(e) => save({ color: e.currentTarget.value })} /></div>
      </div>}
      {showOpts && mode === 'sets' && <div class="timer-opts">
        <div class="set-steps">
          {p.steps.map((s, i) => (
            <div class={`set-step${i % 2 === 0 ? ' on' : ''}`} key={s.id}>
              <input class="field slim" value={s.name} aria-label="Step name" onInput={(e) => save({ steps: p.steps.map((x) => x.id === s.id ? { ...x, name: e.currentTarget.value } : x) })} />
              <input class="num-in" type="number" inputmode="decimal" min={0.5} step={0.5} value={s.min} aria-label="Minutes"
                onInput={(e) => save({ steps: p.steps.map((x) => x.id === s.id ? { ...x, min: Math.max(0.1, Number(e.currentTarget.value) || 1) } : x) })} />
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
