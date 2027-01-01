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
  /** Brought back after the app closed: only the times are known until the app fills in the names. */
  bare?: boolean
  /** Lights out: no chime, no buzz, and the screen may sleep. */
  quiet?: boolean
  /** When it ended by itself. */
  doneAt?: number
}

/** The last run that ended by itself, until the person closes the note about it. No names: it's kept outside the password. */
export interface Ended { owner: string; at: number }

const IDLE: State = { steps: [{ name: '', sec: 300, color: '#6E6A86' }], rounds: 1, idx: 0, round: 1, running: false, endAt: 0, left: 300, done: false, owner: '', label: '', handed: 0 }

/**
 * A run that's going is kept on the device, so closing the app (or its password lock) doesn't lose the place. Only the
 * times and the routine's id: no names, since this sits outside the password.
 */
const KEY = 'ebbaloo-run'
const dayNow = () => new Date().toLocaleDateString('en-CA')
/** The runs that aren't a routine's. */
const PLAIN = ['timer', 'sets', 'lights']
const isRoutine = (owner: string) => !!owner && !PLAIN.includes(owner)
/** Steps finished so far. */
const passed = () => (st.done ? st.steps.length : st.idx)
function keep() {
  try {
    if (busy() || (st.done && isRoutine(st.owner) && st.handed < passed())) {
      const { owner, rounds, idx, round, running, endAt, left, done, handed, quiet, doneAt } = st
      localStorage.setItem(KEY, JSON.stringify({ owner, rounds, idx, round, running, endAt, left, done, handed, quiet, doneAt, secs: st.steps.map((s) => s.sec), day: dayNow(), at: Date.now() }))
    } else localStorage.removeItem(KEY)
  } catch { /* it still runs, just not past closing the app */ }
}
/** How long a run that's paused is kept once the day changes. One that's going is kept by the clock. */
const HOLD = 12 * 3600_000
function kept(): State {
  try {
    const { secs, day, at, ...x } = JSON.parse(localStorage.getItem(KEY) ?? '')
    if ((day !== dayNow() && !(at > Date.now() - HOLD) && !(x.running && x.endAt > Date.now())) || !Array.isArray(secs) || !secs.length || !secs.every((n) => Number.isFinite(n) && n > 0) || !(x.idx in secs)) return IDLE
    return { ...IDLE, ...x, steps: secs.map((sec: number) => ({ ...IDLE.steps[0], sec })), bare: true }
  } catch { return IDLE }
}

const ENDED = 'ebbaloo-run-ended'
function readEnded(): Ended | null {
  try { const e = JSON.parse(localStorage.getItem(ENDED) ?? 'null'); return typeof e?.owner === 'string' && Number.isFinite(e.at) ? e : null } catch { return null }
}
let over: Ended | null = readEnded()
function setEnded(e: Ended | null) {
  over = e
  try { if (e) localStorage.setItem(ENDED, JSON.stringify(e)); else localStorage.removeItem(ENDED) } catch { /* shown until the app closes */ }
}
/** The run that ended and hasn't been seen to yet. */
export const ended = () => over
export function closeEnded() { setEnded(null); emit() }

let timeout = 0
const listeners = new Set<() => void>()
let st: State = kept()
const emit = () => { keep(); stayAwake(); listeners.forEach((f) => f()) }

export const leftNow = () => (st.running ? Math.max(0, (st.endAt - Date.now()) / 1000) : st.left)
export const timerState = () => st

// ---------- Keeping the screen on ----------

/** Whether this browser can keep the screen on while a run goes. */
export const canStayAwake = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
let stayAwakeRefused = false
/** Whether the screen really stays on now. */
export const staysAwake = () => canStayAwake() && !stayAwakeRefused && !st.quiet
let lock: WakeLockSentinel | null = null
let asking = false
function stayAwake() {
  if (!canStayAwake()) return
  if (!st.running || st.quiet) { lock?.release().catch(() => {}); lock = null; return }
  if (lock || asking || document.hidden) return
  asking = true
  navigator.wakeLock.request('screen').then((l) => {
    lock = l
    l.addEventListener('release', () => { if (lock === l) lock = null })
    stayAwakeRefused = false
    if (!st.running || st.quiet) stayAwake()
    listeners.forEach((f) => f())
  }).catch(() => { /* low battery, say: the screen sleeps as usual */ stayAwakeRefused = true; listeners.forEach((f) => f()) }).finally(() => { asking = false })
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
/** at is when its time was up, which can be a while ago on a phone that slept. */
function finish(at = Date.now()) {
  st = { ...st, running: false, left: 0, done: true, doneAt: at }
  if (!st.quiet) { chime(CHIME_END); setEnded({ owner: st.owner, at }) }
  emit()
}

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
    if (!at) { finish(endAt); return }
    endAt += st.steps[at.idx].sec * 1000
  }
  st = { ...st, idx: at.idx, round: at.round, endAt }
  if (!st.quiet) chime(CHIME_STEP, 0.8)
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
    if (st.steps.length === steps.length) { st = { ...st, steps: steps.map((s, i) => ({ ...s, sec: st.steps[i].sec })), label, bare: false }; if (st.running && silent && woken) { silent = false; enter() } emit(); return }
    clearTimeout(timeout)
  }
  st = fresh(owner, steps, rounds, label)
  emit()
}

/** Starts this page's run, in place of any other one. */
export function begin(owner: string, steps: Step[], rounds = 1, label = '', quiet = false) {
  clearTimeout(timeout)
  if (st.running) leave()
  st = { ...fresh(owner, steps, rounds, label), ...(quiet ? { quiet } : {}) }
  startPause()
}

/** Lights out, from Sleep: half an hour with no chime, and the screen may sleep. The timer's own length stays as it was. */
export const lightsOut = () => begin('lights', [{ name: '', sec: 30 * 60, color: '#6E6A86' }], 1, 'Lights out', true)

export function startPause() {
  unlockAudio()
  setEnded(null)
  silent = false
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
  // ended by hand, so there's nothing to be told about later
  if (!at) { finish(); setEnded(null); emit(); return }
  const { sec } = st.steps[at.idx]
  st = { ...st, ...at, left: sec, endAt: Date.now() + sec * 1000 }
  if (st.running) { enter(); schedule() }
  emit()
}

/** Back to the start. Gives a way to take that back: a run that was going picks up where the clock says it would be. */
export function reset(): () => void {
  clearTimeout(timeout)
  const was = st
  if (st.running) leave()
  st = { ...st, idx: 0, round: 1, running: false, left: st.steps[0]?.sec ?? 0, done: false, handed: 0 }
  emit()
  return () => {
    clearTimeout(timeout)
    if (st.running) leave()
    st = was
    if (st.running) { if (st.endAt > Date.now()) enter(); catchUp() }
    emit()
  }
}

export const started = () => st.running || st.left < (st.steps[st.idx]?.sec ?? 0) || st.idx > 0 || st.round > 1 || st.done

/** A routine's steps finished since last asked (by place), so they're saved as done one at a time, whatever page is open. */
export function takeFinished(): { owner: string; steps: number[] } | null {
  const n = passed()
  if (!isRoutine(st.owner) || st.handed >= n) return null
  const steps = Array.from({ length: n - st.handed }, (_, i) => st.handed + i)
  st = { ...st, handed: n }
  keep()
  // ended before midnight and found today: those ticks were yesterday's
  if (st.done && st.doneAt && new Date(st.doneAt).toLocaleDateString('en-CA') !== dayNow()) return null
  return { owner: st.owner, steps }
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) { catchUp(); stayAwake() } })
// A run from before the app closed goes on by the clock. Phones only let sound start from a tap, so the first tap anywhere
// wakes it: the chime works again, and a step that plays something starts playing.
let silent = st.running, woken = false
if (st.running) {
  schedule()
  if (typeof addEventListener !== 'undefined') {
    const wake = () => {
      removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true)
      if (!st.running) return
      unlockAudio()
      woken = true
      if (silent && !st.bare) { silent = false; enter() }
    }
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true)
  }
}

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
