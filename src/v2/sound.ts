/**
 * Sounds that keep playing while you move around the app. One AudioContext for the whole app;
 * each sound can play on its own or layered with others, with its own volume.
 * Settings are remembered on this device.
 */
import { useEffect, useState } from 'preact/hooks'

export type SoundId = 'noise' | 'ocean' | 'fan' | 'heartbeat' | 'binaural' | 'rain' | 'fire' | 'purr' | 'birdsong'

/** credit: title, author, licence and source page of a real recording (they're all CC BY or CC BY-SA, adapted with fades and a loop). */
export interface SoundInfo { id: SoundId; name: string; file?: string; credit?: { title: string; by: string; lic: string; url: string } }

/** Recordings are listed only once their files are in public/sounds (see public/sounds/CREDITS.md). */
export const SOUNDS: SoundInfo[] = [
  { id: 'noise', name: 'Noise' },
  { id: 'rain', name: 'Rain', file: 'rain.m4a', credit: { title: 'Falling Rain SFX 1', by: 'valvalion', lic: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Falling_Rain_SFX_1_2016-11-19.oga' } },
  { id: 'ocean', name: 'Ocean' },
  { id: 'fan', name: 'Fan' },
  { id: 'heartbeat', name: 'Heartbeat' },
  { id: 'purr', name: 'Cat purring', file: 'purr.m4a', credit: { title: 'Cats Purring', by: 'Mrs.Better', lic: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Bachgasse_Wiki_Lina_Gebhardt_and_Anna_Muck_Cats_Purring_-_Katzenschnurren.ogg' } },
  { id: 'fire', name: 'Fire', file: 'fire.m4a', credit: { title: 'Campfire sound ambience', by: 'Glaneur de sons', lic: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Campfire_sound_ambience.ogg' } },
  { id: 'binaural', name: 'Binaural beats' },
]

export interface NoiseSet { color: number; cutoff: number; swell: number }
export interface HeartSet { speed: number; depth: number; softness: number; gap: number; ease: boolean; target: number }
/** Binaural beats: a tone in each ear, beat apart. beat is beats a second; tone is the pitch they sit around, in Hz. */
export interface BeatSet { beat: number; tone: number }
/** The chime when a timer or a routine step ends. */
export interface ChimeSet { on: boolean; vol: number }
export interface Settings { vol: Partial<Record<SoundId, number>>; noise: NoiseSet; heart: HeartSet; beats: BeatSet; chime: ChimeSet }

const KEY = 'tracker-sound'
const DEFAULTS: Settings = {
  vol: {},
  noise: { color: 85, cutoff: 100, swell: 0 },
  heart: { speed: 72, depth: 55, softness: 40, gap: 28, ease: false, target: 55 },
  beats: { beat: 6, tone: 200 },
  chime: { on: true, vol: 0.5 },
}

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...DEFAULTS, ...s, noise: { ...DEFAULTS.noise, ...s.noise }, heart: { ...DEFAULTS.heart, ...s.heart }, beats: { ...DEFAULTS.beats, ...s.beats }, chime: { ...DEFAULTS.chime, ...s.chime } }
  } catch { return DEFAULTS }
}

let settings = loadSettings()
let ac: AudioContext | null = null
interface Live { gain: GainNode; stop: () => void; update?: () => void
  /** After its volume: fades it in and out, and keeps it silent while paused. */
  fade?: GainNode
  /** Its recording hasn't arrived yet. */
  loading?: boolean }
const live = new Map<SoundId, Live>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())
/** Tells the ♪ button and panel something changed (a sound from elsewhere, like Birdsong's loop, changed its name). */
export const soundChanged = () => emit()

/**
 * A sound made somewhere else in the app (Birdsong's loop) that plays app-wide like the others:
 * it shows under ♪, can be stopped from there, and has its own volume. It isn't on the Listen list.
 */
interface Extra { name: () => string; start: (a: AudioContext, out: GainNode) => Live }
const extras = new Map<SoundId, Extra>()
export function defineSound(id: SoundId, x: Extra) { extras.set(id, x) }

/** The heartbeat's current rate and how far its ease-down has gone (0 to 1), for the pulsing dot. */
export const heartState = { bpm: 72, start: 72, beat: 0, reached: false }

/**
 * Where each volume starts, set so they sound about as loud as each other (measured 2027-01-01: all within about 2 dB, but
 * fire, whose crackles are far louder than what's between them, about 4 under).
 */
const START_VOL: Record<SoundId, number> = { noise: 0.25, rain: 0.6, ocean: 0.5, fan: 0.35, heartbeat: 0.8, purr: 1, fire: 1, binaural: 0.25, birdsong: 0.46 }
export const volOf = (id: SoundId) => settings.vol[id] ?? START_VOL[id]
/** A volume that was set by hand, if it ever was. */
export const volSet = (id: SoundId): number | null => settings.vol[id] ?? null
export const getSettings = () => settings
export const playing = () => [...live.keys()]
export const isPlaying = (id: SoundId) => live.has(id)
export const isLoading = (id: SoundId) => !!live.get(id)?.loading
/** Recordings that couldn't be loaded (offline, say), until they're tried again. */
const missing = new Set<SoundId>()
export const isMissing = (id: SoundId) => missing.has(id)

function save() { localStorage.setItem(KEY, JSON.stringify(settings)); emit() }

export function setVolume(id: SoundId, v: number) {
  settings = { ...settings, vol: { ...settings.vol, [id]: v } }
  const l = live.get(id)
  if (l && ac) l.gain.gain.setTargetAtTime(v, ac.currentTime, 0.05)
  save()
}
/** A color played from somewhere else (Sleep's Deep brown, a White noise in Sensory) without changing the one that's saved. */
let noiseNow: number | null = null
const noiseColor = () => noiseNow ?? settings.noise.color
export const colorNow = () => noiseColor()
export function playNoise(color: number) { noiseNow = color; if (live.has('noise')) live.get('noise')!.update?.(); else play('noise'); emit() }
export const setChime = (c: Partial<ChimeSet>) => { settings = { ...settings, chime: { ...settings.chime, ...c } }; save() }
export function setNoise(n: Partial<NoiseSet>) { if (n.color !== undefined) noiseNow = null; settings = { ...settings, noise: { ...settings.noise, ...n } }; live.get('noise')?.update?.(); save() }
export function setBeats(b: Partial<BeatSet>) { settings = { ...settings, beats: { ...settings.beats, ...b } }; live.get('binaural')?.update?.(); save() }
export function setHeart(h: Partial<HeartSet>) {
  settings = { ...settings, heart: { ...settings.heart, ...h } }
  if (h.speed !== undefined || h.ease !== undefined) { heartState.bpm = heartState.start = settings.heart.speed; heartState.reached = false }
  save()
}

/** Puts a sound's volume and options back to how they started. */
export function resetSound(id: SoundId) {
  const { [id]: _, ...vol } = settings.vol
  settings = {
    ...settings, vol,
    ...(id === 'noise' ? { noise: DEFAULTS.noise } : id === 'heartbeat' ? { heart: DEFAULTS.heart } : id === 'binaural' ? { beats: DEFAULTS.beats } : {}),
  }
  if (id === 'noise') noiseNow = null
  const l = live.get(id)
  if (l && ac) l.gain.gain.setTargetAtTime(volOf(id), ac.currentTime, 0.05)
  l?.update?.()
  if (id === 'heartbeat') { heartState.bpm = heartState.start = settings.heart.speed; heartState.reached = false }
  save()
}

/** Must run inside a tap, so iPhone lets the sound start. */
function ctx() {
  if (!ac) { ac = new AudioContext(); watchPhone(ac) }
  if (ac.state !== 'running') ac.resume()
  return ac
}

// ---------- When the phone stops the sound (a call, another app, headphones coming out) ----------

/** The phone stopped the sound. It stays quiet until the person asks for it, or the phone gives it back by itself. */
let paused = false
/** A timer waking the audio for its chime: that alone doesn't bring paused sounds back. */
let forChime = false
export const isPaused = () => paused && live.size > 0

const ramp = (g: GainNode, to: number, secs: number) => {
  if (!ac) return
  const t = ac.currentTime
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(to, t + secs)
}
function hold() {
  if (paused || !live.size) return
  paused = true
  for (const l of live.values()) if (l.fade && ac) { l.fade.gain.cancelScheduledValues(ac.currentTime); l.fade.gain.setValueAtTime(0, ac.currentTime) }
  emit()
}
/** Brings back what was playing before the phone stopped it. */
export function goOn() {
  ctx()
  if (!paused) return
  paused = false
  for (const l of live.values()) if (l.fade && !l.loading) ramp(l.fade, 1, 1)
  emit()
}
function watchPhone(a: AudioContext) {
  let ran = false
  a.onstatechange = () => {
    if (a.state === 'running') {
      if (paused && !forChime) goOn()
      ran = true; forChime = false
    } else if (ran && a.state !== 'closed') hold()
    emit()
  }
  // Where the browser says so, headphones coming out pause the sound rather than play it to the room.
  const md = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
  if (!md?.enumerateDevices || !md.addEventListener) return
  const outs = async () => { try { return (await md.enumerateDevices()).filter((d) => d.kind === 'audiooutput').length } catch { return 0 } }
  let had = 0
  outs().then((n) => { had = n })
  md.addEventListener('devicechange', async () => { const n = await outs(); if (n < had) hold(); had = n })
}
/** The app's one AudioContext, woken up. Call it from a tap so iPhone lets it play. */
export const audioCtx = ctx

function noiseBuffer(a: AudioContext, kind: 'w' | 'p' | 'b') {
  const len = a.sampleRate * 4, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0)
  let l = 0, b0 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'w') d[i] = w * 0.25
    else if (kind === 'p') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.08 }
    else { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5 }
  }
  return b
}
const loop = (a: AudioContext, b: AudioBuffer, dest: AudioNode) => {
  const s = a.createBufferSource(); s.buffer = b; s.loop = true
  const g = a.createGain(); s.connect(g).connect(dest); s.start()
  return { s, g }
}

/** The noise color's name, from White through Pink and Brown to Deep brown. */
export const noiseName = (c: number) => c < 10 ? 'White' : c < 28 ? 'Pinkish white' : c < 40 ? 'Pink' : c < 58 ? 'Pinkish brown' : c < 75 ? 'Brown' : 'Deep brown'

/**
 * The highest sound let through. Deep brown is already cut down to about 250 Hz, so the cutoff slides between there and the
 * bottom: every part of the slider does something, whatever the color.
 */
export function cutoffHz(color: number, cutoff: number): number {
  const top = color > 66 ? 20000 * Math.pow(250 / 20000, (color - 66) / 34) : 20000
  return 40 * Math.pow(top / 40, cutoff / 100)
}

function startNoise(a: AudioContext, out: GainNode): Live {
  const swG = a.createGain(); swG.connect(out)
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.connect(swG)
  const lfo = a.createOscillator(); lfo.frequency.value = 0.09
  const lfoG = a.createGain(); lfo.connect(lfoG).connect(swG.gain); lfo.start()
  const w = loop(a, noiseBuffer(a, 'w'), lp), p = loop(a, noiseBuffer(a, 'p'), lp), b = loop(a, noiseBuffer(a, 'b'), lp)
  const update = () => {
    const { cutoff, swell } = settings.noise, c = noiseColor()
    w.g.gain.value = Math.max(0, 1 - c / 33)
    p.g.gain.value = c < 33 ? c / 33 : c < 66 ? 1 - (c - 33) / 33 : 0
    b.g.gain.value = (c < 33 ? 0 : Math.min(1, (c - 33) / 33)) * (c > 66 ? 1 + (c - 66) / 34 : 1)
    lp.frequency.value = cutoffHz(c, cutoff)
    const s = swell / 100
    lfoG.gain.value = 0.45 * s; swG.gain.value = 1 - 0.45 * s
  }
  update()
  return { gain: out, update, stop: () => { [w, p, b].forEach((x) => x.s.stop()); lfo.stop() } }
}

function startOcean(a: AudioContext, out: GainNode): Live {
  const sw = a.createGain(); sw.gain.value = 0.55; sw.connect(out)
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.connect(sw)
  const n = loop(a, noiseBuffer(a, 'b'), lp)
  const lfo = a.createOscillator(); lfo.frequency.value = 0.1
  const lg = a.createGain(); lg.gain.value = 0.45; lfo.connect(lg).connect(sw.gain); lfo.start()
  return { gain: out, stop: () => { n.s.stop(); lfo.stop() } }
}

function startFan(a: AudioContext, out: GainNode): Live {
  const n = loop(a, noiseBuffer(a, 'b'), out)
  const o = a.createOscillator(); o.frequency.value = 60
  const og = a.createGain(); og.gain.value = 0.05; o.connect(og).connect(out); o.start()
  return { gain: out, stop: () => { n.s.stop(); o.stop() } }
}

/** One tone in the left ear and a slightly higher one in the right; the difference is heard as a slow beat. Needs headphones. */
function startBinaural(a: AudioContext, out: GainNode): Live {
  const soft = a.createGain(); soft.gain.value = 0.35; soft.connect(out)
  const side = (pan: number) => {
    const o = a.createOscillator(), p = a.createStereoPanner()
    p.pan.value = pan; o.connect(p).connect(soft); o.start()
    return o
  }
  const l = side(-1), r = side(1)
  const update = () => {
    const { beat, tone } = settings.beats
    l.frequency.setTargetAtTime(tone - beat / 2, a.currentTime, 0.1)
    r.frequency.setTargetAtTime(tone + beat / 2, a.currentTime, 0.1)
  }
  update()
  return { gain: out, update, stop: () => { l.stop(); r.stop() } }
}

function startHeart(a: AudioContext, out: GainNode): Live {
  let on = true, timer = 0
  heartState.bpm = heartState.start = settings.heart.speed
  heartState.reached = false
  const thump = (t: number, amp: number) => {
    const h = settings.heart
    const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter()
    f.type = 'lowpass'; f.frequency.value = 180
    o.frequency.setValueAtTime(h.depth, t); o.frequency.exponentialRampToValueAtTime(h.depth * 0.7, t + 0.15)
    const atk = 0.005 + (h.softness / 100) * 0.06
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + atk); g.gain.exponentialRampToValueAtTime(0.001, t + atk + 0.22)
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 0.4)
  }
  const beat = () => {
    if (!on) return
    const h = settings.heart
    if (h.ease) {
      if (heartState.bpm > h.target) heartState.bpm = Math.max(h.target, heartState.bpm - 0.5)
      if (heartState.bpm <= h.target) heartState.reached = true
    } else { heartState.bpm = heartState.start = h.speed; heartState.reached = false }
    const t = a.currentTime + 0.02
    thump(t, 1); thump(t + h.gap / 100, 0.6)
    heartState.beat = performance.now()
    emit()
    timer = window.setTimeout(beat, 60000 / heartState.bpm)
  }
  beat()
  return { gain: out, stop: () => { on = false; clearTimeout(timer) } }
}

/** How long a sound takes to come in and go out, in seconds, so neither is a jolt. Birdsong's notes come in by themselves. */
const IN = 2, OUT = 0.5

export function play(id: SoundId) {
  if (live.has(id)) return
  missing.delete(id)
  goOn()
  const a = ctx()
  const out = a.createGain(), fade = a.createGain()
  out.gain.value = volOf(id)
  const x = extras.get(id)
  fade.gain.value = x ? 1 : 0
  out.connect(fade).connect(a.destination)
  const l = x ? x.start(a, out) : id === 'noise' ? startNoise(a, out) : id === 'ocean' ? startOcean(a, out) : id === 'fan' ? startFan(a, out)
    : id === 'heartbeat' ? startHeart(a, out) : id === 'binaural' ? startBinaural(a, out) : startFile(a, out, id)
  l.fade = fade
  live.set(id, l)
  if (!x && !l.loading) ramp(fade, 1, IN)
  emit()
}

function startFile(a: AudioContext, out: GainNode, id: SoundId): Live {
  const info = SOUNDS.find((s) => s.id === id)
  let src: AudioBufferSourceNode | null = null, stopped = false
  const l: Live = { gain: out, loading: true, stop: () => { stopped = true; src?.stop() } }
  fetch(`${import.meta.env.BASE_URL}sounds/${info?.file}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() }).then((b) => a.decodeAudioData(b)).then((buf) => {
    if (stopped) return
    src = a.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(out); src.start()
    l.loading = false
    if (!paused && l.fade) ramp(l.fade, 1, IN)
    emit()
  }).catch(() => { if (!stopped) { missing.add(id); stop(id) } })
  return l
}

/** Lets it fade, then takes it apart. It counts as stopped straight away. */
export function stop(id: SoundId) {
  const l = live.get(id)
  if (!l) return
  live.delete(id)
  if (!live.size) paused = false
  if (id === 'noise') noiseNow = null
  const end = () => { l.gain.disconnect(); l.fade?.disconnect() }
  if (l.fade) ramp(l.fade, 0, OUT)
  // Birdsong's loop stops sending notes at once; the others go quiet first
  if (extras.has(id)) { l.stop(); setTimeout(end, OUT * 1000 + 50) } else setTimeout(() => { l.stop(); end() }, OUT * 1000 + 50)
  emit()
}
/** Plays or stops a sound something else names, in its own color when it has one. */
export const toggleNamed = (p: { sound: SoundId; color?: number }) => (live.has(p.sound) ? stop(p.sound) : p.color !== undefined ? playNoise(p.color) : play(p.sound))
export const toggle = (id: SoundId) => (live.has(id) ? stop(id) : play(id))
export function stopAll() { [...live.keys()].forEach(stop) }

export const nameOf = (id: SoundId) => (id === 'noise' ? noiseName(noiseColor()) : extras.get(id)?.name() ?? SOUNDS.find((s) => s.id === id)?.name ?? id)

/** Re-renders when anything about the sounds changes. */
export function useSound() {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  return { playing: playing(), settings }
}

/** Call inside a tap so iPhone allows the timer's chime later. */
export function unlockAudio() {
  forChime = paused
  const a = ctx()
  const b = a.createBuffer(1, 1, 22050), s = a.createBufferSource()
  s.buffer = b; s.connect(a.destination); s.start(0)
}

/** Soft rising chime: two notes between steps, four at the end, at the chime's own volume (part turns it down further). A phone that can buzz does, chime or not. */
export function chime(notes: number[], part = 1) {
  navigator.vibrate?.(notes.length > 2 ? [200, 100, 200] : 200)
  const { on, vol } = settings.chime
  if (!ac || !on || vol <= 0) return
  const a = ac, top = vol * part
  notes.forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain()
    o.frequency.value = f
    const t = a.currentTime + 0.05 + i * 0.3
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6)
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1.7)
  })
}
export const CHIME_END = [523, 659, 784, 1047]
export const CHIME_STEP = [659, 784]
/** To hear how loud it is before it matters. Call it from a tap. */
export function tryChime() { unlockAudio(); chime(CHIME_STEP) }
