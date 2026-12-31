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
  /** What to call it on other pages ("Morning"). */
  label: string
  /** How many of a routine's steps have been handed over to be saved as done today. */
  handed: number
  /** Brought back after the app closed: only the times are known until its page fills in the names. */
  bare?: boolean
}

const IDLE: State = { steps: [{ name: '', sec: 300, color: '#6E6A86' }], rounds: 1, idx: 0, round: 1, running: false, endAt: 0, left: 300, done: false, owner: '', label: '', handed: 0 }

/**
 * A run that's going is kept on the device, so closing the app (or its password lock) doesn't lose the place. Only the
 * times and the routine's id: no names, since this sits outside the password.
 */
const KEY = 'ebbaloo-run'
const dayNow = () => new Date().toLocaleDateString('en-CA')
const isRoutine = (owner: string) => !!owner && owner !== 'timer' && owner !== 'sets'
/** Steps finished so far. */
const passed = () => (st.done ? st.steps.length : st.idx)
function keep() {
  try {
    if (busy() || (st.done && isRoutine(st.owner) && st.handed < passed())) {
      const { owner, rounds, idx, round, running, endAt, left, done, handed } = st
      localStorage.setItem(KEY, JSON.stringify({ owner, rounds, idx, round, running, endAt, left, done, handed, secs: st.steps.map((s) => s.sec), day: dayNow() }))
    } else localStorage.removeItem(KEY)
  } catch { /* it still runs, just not past closing the app */ }
}
function kept(): State {
  try {
    const { secs, day, ...x } = JSON.parse(localStorage.getItem(KEY) ?? '')
    if (day !== dayNow() || !Array.isArray(secs) || !secs.length || !secs.every((n) => Number.isFinite(n) && n > 0) || !(x.idx in secs)) return IDLE
    return { ...IDLE, ...x, steps: secs.map((sec: number) => ({ ...IDLE.steps[0], sec })), bare: true }
  } catch { return IDLE }
}

let timeout = 0
const listeners = new Set<() => void>()
let st: State = kept()
const emit = () => { keep(); stayAwake(); listeners.forEach((f) => f()) }

export const leftNow = () => (st.running ? Math.max(0, (st.endAt - Date.now()) / 1000) : st.left)
export const timerState = () => st

// ---------- Keeping the screen on ----------

/** Whether this browser can keep the screen on while a run goes. */
export const canStayAwake = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
let lock: WakeLockSentinel | null = null
let asking = false
function stayAwake() {
  if (!canStayAwake()) return
  if (!st.running) { lock?.release().catch(() => {}); lock = null; return }
  if (lock || asking || document.hidden) return
  asking = true
  navigator.wakeLock.request('screen').then((l) => {
    lock = l
    l.addEventListener('release', () => { if (lock === l) lock = null })
    if (!st.running) stayAwake()
  }).catch(() => { /* low battery, say: the screen sleeps as usual */ }).finally(() => { asking = false })
}

// ---------- Running ----------

function schedule() {
  clearTimeout(timeout)
  if (!st.running) return
  timeout = window.setTimeout(catchUp, Math.max(0, st.endAt - Date.now()))
}

const enter = () => st.steps[st.idx]?.onStart?.()
const leave = () => st.steps[st.idx]?.onEnd?.()

/** The place after the one now, or null at the end. */
const after = (idx: number, round: number) => (idx < st.steps.length - 1 ? { idx: idx + 1, round } : round < st.rounds ? { idx: 0, round: round + 1 } : null)
function finish() { st = { ...st, running: false, left: 0, done: true }; chime(CHIME_END); emit() }

/**
 * Moves on when the time's up. A locked phone stops timers, so it goes by the clock: it lands on the step the run would be
 * on by now, with the time that step has left, however many steps went by.
 */
function catchUp() {
  if (!st.running) return
  const now = Date.now()
  if (st.endAt > now) { schedule(); return }
  leave()
  let at: { idx: number; round: number } | null = st, endAt = st.endAt
  while (endAt <= now) {
    at = after(at.idx, at.round)
    if (!at) { finish(); return }
    endAt += st.steps[at.idx].sec * 1000
  }
  st = { ...st, idx: at.idx, round: at.round, endAt }
  chime(CHIME_STEP, 0.4)
  enter()
  schedule(); emit()
}

const fresh = (owner: string, steps: Step[], rounds: number, label: string): State =>
  ({ ...IDLE, steps, rounds, left: steps[0]?.sec ?? 0, owner, label })

/** Going or paused partway: only Start (begin) or Reset takes its place. */
export const busy = () => started() && !st.done

/** Sets up a run without starting it, unless one is going or paused. */
export function prepare(owner: string, steps: Step[], rounds = 1, label = '') {
  if (busy()) {
    if (st.owner !== owner || !st.bare) return
    // The run from before the app closed: its page knows the names again. If the steps changed since, it can't go on.
    if (st.steps.length === steps.length) { st = { ...st, steps: steps.map((s, i) => ({ ...s, sec: st.steps[i].sec })), label, bare: false }; emit(); return }
    clearTimeout(timeout)
  }
  st = fresh(owner, steps, rounds, label)
  emit()
}

/** Starts this page's run, in place of any other one. */
export function begin(owner: string, steps: Step[], rounds = 1, label = '') {
  clearTimeout(timeout)
  if (st.running) leave()
  st = fresh(owner, steps, rounds, label)
  startPause()
}

export function startPause() {
  unlockAudio()
  if (st.running) { st = { ...st, running: false, left: leftNow() }; clearTimeout(timeout); leave() }
  else {
    if (st.done) st = { ...st, idx: 0, round: 1, left: st.steps[0].sec, done: false, handed: 0 }
    st = { ...st, running: true, endAt: Date.now() + st.left * 1000 }
    enter()
    schedule()
  }
  emit()
}

/** On to the next step now, going or paused as it was. After the last one, it's done. */
export function skip() {
  if (st.done) return
  clearTimeout(timeout)
  if (st.running) leave()
  const at = after(st.idx, st.round)
  if (!at) { finish(); return }
  const { sec } = st.steps[at.idx]
  st = { ...st, ...at, left: sec, endAt: Date.now() + sec * 1000 }
  if (st.running) { enter(); schedule() }
  emit()
}

export function reset() {
  clearTimeout(timeout)
  if (st.running) leave()
  st = { ...st, idx: 0, round: 1, running: false, left: st.steps[0]?.sec ?? 0, done: false, handed: 0 }
  emit()
}

export const started = () => st.running || st.left < (st.steps[st.idx]?.sec ?? 0) || st.idx > 0 || st.round > 1 || st.done

/** A routine's steps finished since last asked (by place), so they're saved as done one at a time, whatever page is open. */
export function takeFinished(): { owner: string; steps: number[] } | null {
  const n = passed()
  if (!isRoutine(st.owner) || st.handed >= n) return null
  const steps = Array.from({ length: n - st.handed }, (_, i) => st.handed + i)
  st = { ...st, handed: n }
  keep()
  return { owner: st.owner, steps }
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) { catchUp(); stayAwake() } })
// A run from before the app closed goes on by the clock.
if (st.running) schedule()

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
