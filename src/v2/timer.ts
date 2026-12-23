/**
 * One timer for the whole app, so it keeps running (and chimes) while you look at other pages.
 * A plain timer is a set with one step and one round; Routines run their steps the same way.
 */
import { useEffect, useState } from 'preact/hooks'
import { CHIME_END, CHIME_STEP, chime, unlockAudio } from './sound'

export interface Step { name: string; sec: number; color: string
  /** Called when the step starts or resumes, and when it ends or is paused (a routine step that plays a sound). */
  onStart?: () => void; onEnd?: () => void }

interface State {
  steps: Step[]; rounds: number; idx: number; round: number
  running: boolean; endAt: number; left: number; done: boolean
  /** Who started it ('timer', 'sets' or a routine id), so each page shows only its own run. */
  owner: string
}

let st: State = { steps: [{ name: '', sec: 300, color: '#6E6A86' }], rounds: 1, idx: 0, round: 1, running: false, endAt: 0, left: 300, done: false, owner: '' }
let timeout = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())

export const leftNow = () => (st.running ? Math.max(0, (st.endAt - Date.now()) / 1000) : st.left)
export const timerState = () => st

function schedule() {
  clearTimeout(timeout)
  if (!st.running) return
  timeout = window.setTimeout(advance, Math.max(0, st.endAt - Date.now()))
}

const enter = () => st.steps[st.idx]?.onStart?.()
const leave = () => st.steps[st.idx]?.onEnd?.()

function advance() {
  if (!st.running) return
  leave()
  if (st.idx < st.steps.length - 1) st = { ...st, idx: st.idx + 1 }
  else if (st.round < st.rounds) st = { ...st, idx: 0, round: st.round + 1 }
  else { st = { ...st, running: false, left: 0, done: true }; chime(CHIME_END); emit(); return }
  chime(CHIME_STEP, 0.4)
  st = { ...st, endAt: Date.now() + st.steps[st.idx].sec * 1000 }
  enter()
  schedule(); emit()
}

/** Sets up a run without starting it (or replaces a stopped one). */
export function prepare(owner: string, steps: Step[], rounds = 1) {
  if (st.running && st.owner === owner) return
  clearTimeout(timeout)
  if (st.running) leave()
  st = { steps, rounds, idx: 0, round: 1, running: false, endAt: 0, left: steps[0]?.sec ?? 0, done: false, owner }
  emit()
}

export function startPause() {
  unlockAudio()
  if (st.running) { st = { ...st, running: false, left: leftNow() }; clearTimeout(timeout); leave() }
  else {
    if (st.done) st = { ...st, idx: 0, round: 1, left: st.steps[0].sec, done: false }
    st = { ...st, running: true, endAt: Date.now() + st.left * 1000 }
    enter()
    schedule()
  }
  emit()
}

export function reset() {
  clearTimeout(timeout)
  if (st.running) leave()
  st = { ...st, idx: 0, round: 1, running: false, left: st.steps[0]?.sec ?? 0, done: false }
  emit()
}

export const started = () => st.running || st.left < (st.steps[st.idx]?.sec ?? 0) || st.idx > 0 || st.round > 1 || st.done

export const fmt = (sec: number) => {
  const s = Math.ceil(sec), m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

/** Re-renders on every change, and every animation frame while running. */
export function useTimer(frames = false) {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    listeners.add(f)
    let raf = 0
    const loop = () => { if (st.running) f(); raf = requestAnimationFrame(loop) }
    if (frames) raf = requestAnimationFrame(loop)
    return () => { listeners.delete(f); cancelAnimationFrame(raf) }
  }, [frames])
  return st
}
