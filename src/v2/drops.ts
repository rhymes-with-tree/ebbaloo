/**
 * Birdsong (id 'drops'; it began as Raindrops): songbirds on the wires of a staff, already out to tap. Tap one and it
 * sings its note, then again every loop (6 seconds to start) from when you tapped it, so taps layer into a little tune;
 * tap it again to stop it. A bird sitting on a wire is a line note, a bird flying between wires is a space note, and
 * above and below the staff they sit on short twigs where ledger lines go. There's no clef: musical people can read
 * the notes, and nobody else has to.
 * Birds stay gray until they're on; then they turn pale with a chest in their instrument's color.
 * The Scale dropdown changes what the birds sing, all on C: major, minor, the modes or a pentatonic (birds a
 * pentatonic leaves out fly off). A flat or sharp note shows a small faint ♭ or ♯ beside its bird.
 * The sounds are made here (no recordings), through a soft room echo.
 * The loop keeps playing on any page, like the sounds under ♪ (where it can be stopped, turned down, or switched to a
 * saved melody), so you can listen while watching another stim.
 */
import { audioCtx, defineSound, isPlaying, play, soundChanged, stop, volOf } from './sound'
import type { Opts, SavedNote, Stim } from './stims'


export interface Instrument { id: string; name: string; color: string }
export const INSTRUMENTS: Instrument[] = [
  { id: 'drop', name: 'Drop', color: '#7FC8F8' },
  { id: 'bell', name: 'Bell', color: '#F2C46D' },
  { id: 'wood', name: 'Marimba', color: '#E59A8C' },
  { id: 'soft', name: 'Flute', color: '#C7B8F0' },
  // added last so saved melodies keep their instruments
  { id: 'tongue', name: 'Steel drum', color: '#9BD88A' },
]


/* ---------- notes and scales ---------- */

/** Staff steps count white keys from middle C (0 = C4, 2 = E4 bottom line, 10 = F5 top line). */
const LETTERS = 'CDEFGAB'
const mod7 = (n: number) => ((n % 7) + 7) % 7
export const letterOf = (step: number) => LETTERS[mod7(step)]
/** The birds run from the A below the staff to the C two ledger lines above it. */
export const LOW = -2, HIGH = 14
export const STEPS = [...Array(HIGH - LOW + 1)].map((_, i) => LOW + i)

/**
 * Each scale is on C. shift: semitones to move each letter (C D E F G A B) from the white key; null leaves that
 * letter out (a pentatonic's gaps).
 */
export const SCALES: Record<string, (number | null)[]> = {
  Major: [0, 0, 0, 0, 0, 0, 0],
  Minor: [0, 0, -1, 0, 0, -1, -1],
  Dorian: [0, 0, -1, 0, 0, 0, -1],
  Phrygian: [0, -1, -1, 0, 0, -1, -1],
  Lydian: [0, 0, 0, 1, 0, 0, 0],
  Mixolydian: [0, 0, 0, 0, 0, 0, -1],
  Locrian: [0, -1, -1, 0, -1, -1, -1],
  'Major pentatonic': [0, 0, 0, null, 0, 0, null],
  'Minor pentatonic': [0, null, -1, 0, 0, null, -1],
}
export const SCALE_NAMES = Object.keys(SCALES)
/** Dorian to Locrian are modes; Major, Minor and the pentatonics are scales (for labels). */
export const isMode = (name: string) => ['Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Locrian'].includes(name)
const shiftOf = (scale: string, step: number) => (SCALES[scale] ?? SCALES.Major)[mod7(step)]
/** Whether a bird is in the scale (pentatonics leave two letters out). */
export const inScale = (scale: string, step: number) => shiftOf(scale, step) !== null
/** ♭, ♯ or nothing for a bird in this scale. */
export const markOf = (scale: string, step: number) => { const s = shiftOf(scale, step); return s === -1 ? '♭' : s === 1 ? '♯' : '' }
/** Pitch of a bird in Hz. */
export const freqOf = (step: number, scale = 'Major') => {
  const midi = 60 + Math.floor(step / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][mod7(step)] + (shiftOf(scale, step) ?? 0)
  return 440 * 2 ** ((midi - 69) / 12)
}

/* ---------- the instruments ---------- */

export interface Voices { a: BaseAudioContext; out: GainNode }

/** A room echo made from fading noise, so the notes ring softly instead of stopping dead. */
function echo(a: BaseAudioContext) {
  const len = Math.round(a.sampleRate * 2.2), b = a.createBuffer(2, len, a.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  }
  const cv = a.createConvolver(); cv.buffer = b
  return cv
}

export function voices(a: BaseAudioContext, dest: AudioNode = a.destination): Voices {
  const out = a.createGain(), wet = a.createGain(), rv = echo(a)
  out.connect(dest)
  out.connect(rv); rv.connect(wet); wet.gain.value = 0.22; wet.connect(dest)
  return { a, out }
}

function env(a: BaseAudioContext, t: number, peak: number, attack: number, decay: number, dest: AudioNode) {
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  g.connect(dest)
  return g
}
function osc(a: BaseAudioContext, type: OscillatorType, f: number, t: number, len: number, dest: AudioNode) {
  const o = a.createOscillator(); o.type = type; o.frequency.value = f
  o.connect(dest); o.start(t); o.stop(t + len)
  return o
}

/** Plays one note of an instrument at audio time t. */
/** What a held note needs: when to let go (audio time). Taps let go right away and ring out on their own. */
export interface Held { release: (at: number) => void }
/** Struck instruments can't hold a tone: holding one plays it once, just like a tap. */
export const STRUCK = new Set(['drop', 'wood', 'tongue'])

/** One strike of a struck instrument at audio time t. soft is the volume (1 = a normal tap). */
function strike(v: Voices, inst: string, f: number, t: number, soft = 1) {
  const { a, out } = v
  if (inst === 'drop') {
    // a water drop: the pitch jumps up into the note, quick and round
    const g = env(a, t, 0.5 * soft, 0.004, 0.45, out), o = osc(a, 'sine', f * 0.55, t, 0.6, g)
    o.frequency.setValueAtTime(f * 0.55, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05)
    o.frequency.exponentialRampToValueAtTime(f * 1.015, t + 0.45)
  } else if (inst === 'tongue') {
    // steel tongue drum: a round tone that rings a long time, a soft octave above it, and a slow shimmer
    // from a second tone a hair out of tune; the soft knock of a finger or mallet at the start
    osc(a, 'sine', f, t, 7.2, env(a, t, 0.42 * soft, 0.006, 7, out))
    osc(a, 'sine', f * 1.004, t, 5.2, env(a, t, 0.1 * soft, 0.01, 5, out))
    osc(a, 'sine', f * 2.01, t, 2.6, env(a, t, 0.1 * soft, 0.004, 2.4, out))
    osc(a, 'sine', f * 3.03, t, 0.5, env(a, t, 0.03 * soft, 0.003, 0.4, out))
    osc(a, 'triangle', f * 0.5, t, 0.08, env(a, t, 0.08 * soft, 0.002, 0.06, out))
  } else {
    // marimba: warm tone plus a short knock from the mallet
    osc(a, 'sine', f, t, 1.2, env(a, t, 0.55 * soft, 0.002, 1, out))
    osc(a, 'sine', f * 4, t, 0.2, env(a, t, 0.12 * soft, 0.001, 0.12, out))
    osc(a, 'sine', f * 9.9, t, 0.05, env(a, t, 0.04 * soft, 0.001, 0.03, out))
  }
}

/**
 * Starts a note at audio time t that keeps sounding until release(at). Bell and flute hold their tone;
 * struck instruments just strike once.
 */
export function start(v: Voices, inst: string, f: number, t: number): Held {
  const { a, out } = v
  if (STRUCK.has(inst)) { strike(v, inst, f, t); return { release: () => {} } }
  const g = a.createGain(), stops: OscillatorNode[] = []
  g.connect(out)
  if (inst === 'bell') {
    // a soft glass bell: one tone bending another; held, it hums on quietly
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.003)
    g.gain.setTargetAtTime(0.12, t + 0.01, 0.5)
    const o = osc(a, 'sine', f, t, 600, g)
    const m = a.createOscillator(), mg = a.createGain()
    m.frequency.value = f * 3.5
    mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.01, t + 1.6)
    m.connect(mg); mg.connect(o.frequency); m.start(t)
    osc(a, 'sine', f * 2, t, 1.2, env(a, t, 0.06, 0.003, 1, out))
    stops.push(o, m)
    return { release: (at) => { const r = Math.max(at, t + 0.02); g.gain.cancelScheduledValues(r); g.gain.setTargetAtTime(0, r, 0.8); stops.forEach((x) => x.stop(r + 5)) } }
  }
  // flute: breathy rise, a little wobble, held as long as you like, soft fade
  const lp = a.createBiquadFilter()
  g.disconnect(); lp.connect(g); g.connect(out)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.12)
  lp.type = 'lowpass'; lp.frequency.value = f * 4
  const o = osc(a, 'triangle', f, t, 600, lp)
  const o2 = a.createOscillator(), g2 = a.createGain()
  o2.frequency.value = f * 2; g2.gain.value = 0.04; o2.connect(g2); g2.connect(lp); o2.start(t)
  const vib = a.createOscillator(), vg = a.createGain()
  vib.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.005, t + 0.5)
  vib.connect(vg); vg.connect(o.frequency); vib.start(t)
  stops.push(o, o2, vib)
  return { release: (at) => { const r = Math.max(at, t + 0.3); g.gain.cancelScheduledValues(r); g.gain.setTargetAtTime(0, r, 0.3); stops.forEach((x) => x.stop(r + 2.5)) } }
}

/** Plays a note at audio time t, held for dur seconds (0 = a tap). Struck instruments play once either way. */
export function note(v: Voices, inst: string, f: number, t: number, dur = 0) {
  start(v, inst, f, t).release(t + dur)
}

/* ---------- the stim ---------- */

const OFF = '#5B6F80', OFF_CHEST = '#6E8293', PALE = '#EEF2F4', BEAK = '#E8A95A'

/** A songbird. Perched: its feet touch y = 0 (the wire). Flying: centered on y = 0. k scales it; facing right. */
function bird(x: CanvasRenderingContext2D, perched: boolean, k: number, on: string | null, glow: number) {
  const body = on ? PALE : OFF
  x.save()
  if (on && glow) { x.shadowColor = on; x.shadowBlur = glow }
  x.fillStyle = body
  if (perched) {
    x.translate(0, -10 * k)
    x.beginPath(); x.ellipse(0, 0, 11 * k, 8 * k, -0.25, 0, 7); x.fill()
    x.beginPath(); x.moveTo(-8 * k, 3 * k); x.lineTo(-26 * k, 9 * k); x.lineTo(-24 * k, 12 * k); x.lineTo(-6 * k, 7 * k); x.fill()
    x.beginPath(); x.arc(9 * k, -7 * k, 5.5 * k, 0, 7); x.fill()
    x.shadowBlur = 0
    x.fillStyle = on ?? OFF_CHEST; x.beginPath(); x.ellipse(5 * k, 2 * k, 6 * k, 5.5 * k, -0.4, 0, 7); x.fill()
    x.fillStyle = on ? BEAK : body; x.beginPath(); x.moveTo(13.5 * k, -8 * k); x.lineTo(19 * k, -6.5 * k); x.lineTo(13.5 * k, -5 * k); x.fill()
    x.fillStyle = '#1d2a33'; x.beginPath(); x.arc(10.5 * k, -8 * k, 1.1 * k, 0, 7); x.fill()
    x.strokeStyle = body; x.lineWidth = 1.2 * k
    x.beginPath(); x.moveTo(-1 * k, 7 * k); x.lineTo(-1 * k, 10 * k); x.moveTo(3 * k, 7 * k); x.lineTo(3 * k, 10 * k); x.stroke()
  } else {
    x.beginPath(); x.ellipse(0, 0, 11 * k, 6 * k, 0, 0, 7); x.fill()
    x.beginPath(); x.moveTo(-8 * k, 0); x.lineTo(-24 * k, -3 * k); x.lineTo(-24 * k, 3 * k); x.fill()
    x.beginPath(); x.arc(11 * k, -2 * k, 5 * k, 0, 7); x.fill()
    x.beginPath(); x.moveTo(-2 * k, -3 * k); x.quadraticCurveTo(-10 * k, -20 * k, 4 * k, -22 * k); x.quadraticCurveTo(2 * k, -10 * k, 6 * k, -3 * k); x.fill()
    x.shadowBlur = 0
    x.fillStyle = on ?? OFF_CHEST; x.beginPath(); x.ellipse(5 * k, 2 * k, 6 * k, 3.5 * k, 0, 0, 7); x.fill()
    x.fillStyle = on ? BEAK : body; x.beginPath(); x.moveTo(15.5 * k, -3 * k); x.lineTo(21 * k, -1.5 * k); x.lineTo(15.5 * k, 0); x.fill()
    x.fillStyle = '#1d2a33'; x.beginPath(); x.arc(12.5 * k, -3 * k, 1 * k, 0, 7); x.fill()
  }
  x.restore()
}

/** Birds are mixed up across the screen, so neighbors in pitch aren't neighbors on screen. */
const COUNT = STEPS.length
const COL = STEPS.map((_, i) => (i * 7) % COUNT)

/** A plain feeling word for each scale, shown beside its name. A common description, not a claim about what it does. */
export const SCALE_FEEL: Record<string, string> = {
  Major: 'bright', Minor: 'sad', Dorian: 'wistful', Phrygian: 'dark', Lydian: 'dreamy', Mixolydian: 'easygoing',
  Locrian: 'uneasy', 'Major pentatonic': 'open', 'Minor pentatonic': 'bluesy',
}

/** The mood word for a scale: yours if you've changed it (kept in moods), otherwise the one it starts with. */
export const moodOf = (o: Opts, scale: string) => {
  try { const m = JSON.parse(String(o.moods ?? '{}')); if (typeof m[scale] === 'string') return m[scale] as string } catch { /* starts fresh */ }
  return SCALE_FEEL[scale] ?? ''
}

/**
 * One note in the loop: which bird, which instrument, how long it's held
 * (0 = a tap), and the audio time it next plays.
 */
interface Note { bird: number; inst: number; dur: number; next: number
  /** Its place in the loop, in seconds from the top. Stays the same when the loop's length changes. */
  at: number }
/** A note sent to the speakers, so a bird on screen can light up when it sounds. k counts up forever. */
interface Heard { k: number; bird: number; inst: number; at: number; dur: number }

/** The one volume that sounds the same as Birdsong's own 1 to 10 and the one under the bird did together. */
export const foldVolume = (own: number, under: number | null) => ((Number.isFinite(own) ? own : 6) / 10) ** 1.5 * (under ?? 1)

const num = (o: Opts, k: string) => Number(o[k])

/* ---------- the loop: it keeps playing anywhere in the app, like the other sounds under ♪ ---------- */

/** The one Birdsong loop. The screen draws it and adds to it; it plays on its own through the app's sound player. */
export const loop = {
  notes: [] as Note[], scale: 'Major', L: 6,
  /** The audio time of a top of the loop: when its first note was put in, or any whole number of loops on. */
  top: 0,
  /** The note being held down right now (it isn't scheduled again until it's let go). */
  held: null as Note | null,
  /** The newest notes sent to the speakers. */
  heard: [] as Heard[], k: 0,
  /** The saved melody playing, until a note is added or taken away. */
  name: '',
}
let lv: Voices | null = null, timer = 0

/** Schedules every note that falls in the next moment, a little ahead on the audio clock so each lands on time. */
function tick() {
  if (!lv) return
  const now = lv.a.currentTime, ahead = typeof document !== 'undefined' && document.hidden ? 1.5 : 0.25
  for (const n of loop.notes) {
    if (n === loop.held) continue
    while (n.next <= now + ahead) {
      if (inScale(loop.scale, STEPS[n.bird])) {
        note(lv, INSTRUMENTS[n.inst].id, freqOf(STEPS[n.bird], loop.scale), Math.max(now, n.next), n.dur)
        loop.heard.push({ k: ++loop.k, bird: n.bird, inst: n.inst, at: n.next, dur: n.dur })
      }
      n.next += loop.L
    }
  }
  if (loop.heard.length > 64) loop.heard.splice(0, loop.heard.length - 64)
}
/**
 * Keeps the loop in step with Birdsong's options (scale and loop length), wherever they're changed. When the loop gets
 * longer or shorter, each note keeps its own place in it, counted from the top: the order and the spacing stay.
 */
export function loopOpts(o: Opts) {
  loop.scale = String(o.scale ?? 'Major')
  const L = num(o, 'Loop') || 6
  if (L === loop.L) return
  const now = lv?.a.currentTime ?? 0
  loop.L = L
  if (loop.notes.length) spread(now + 0.05)
}
/** The next time each note plays from here on, from its place in the loop. Notes past the end of a short loop wrap round. */
function spread(now: number) {
  const L = loop.L, into = ((now - loop.top) % L + L) % L
  // keeps where the loop is now, so a change doesn't jump back to its start
  loop.top = now - into
  for (const n of loop.notes) { const o = n.at % L; n.next = loop.top + o + (o < into ? L : 0) }
}

defineSound('birdsong', {
  name: () => (loop.name ? `Birdsong · ${loop.name}` : 'Birdsong'),
  start(a, out) {
    lv = voices(a, out)
    // after a stop, notes come back in the same places in the loop, from the first one placed
    loop.top = a.currentTime + 0.05
    spread(loop.top)
    clearInterval(timer); timer = window.setInterval(tick, 50); tick()
    return { gain: out, stop: () => { clearInterval(timer); lv = null; loop.held = null } }
  },
})

/** The loop's voices, starting it playing if it isn't (call from a tap). */
function playing(): Voices {
  if (!lv) play('birdsong')
  return lv!
}
/** Each note's place in the loop, so it comes back in the same order and spacing. */
export function loopNotes(): SavedNote[] {
  // from the first note that was placed, wherever the loop is when it's saved
  const L = loop.L, first = loop.notes[0]?.at ?? 0
  return loop.notes.map((n) => ({ b: n.bird, i: n.inst, o: Math.round((((n.at - first) % L) + L) % L * 1000) / 1000, d: n.dur }))
}
/** Puts saved notes in the loop and plays them (name = the saved melody's name, if it is one). */
export function loopLoad(saved: SavedNote[], name = '') {
  keepTune()
  const v = playing(), now = v.a.currentTime + 0.05
  loop.held = null
  loop.top = now
  loop.notes = saved.filter((n) => n.b >= 0 && n.b < COUNT && n.i >= 0 && n.i < INSTRUMENTS.length)
    .map((n) => ({ bird: n.b, inst: n.i, dur: n.d || 0, next: now + n.o, at: n.o }))
  loop.name = name
  if (!loop.notes.length) stop('birdsong')
  soundChanged()
}
// ---------- the last tune ----------

/** A tune that was never saved, from before it was cleared or something else played. On this device only. */
export interface Tune { notes: SavedNote[]; scale: string; Loop: number }
/** now is the one being made, kept as it changes in case the app closes. last is the one that can be brought back. */
const TUNE = { now: 'ebbaloo-tune-now', last: 'ebbaloo-tune-last' }
const put = (k: keyof typeof TUNE, t: Tune | null) => { try { if (t) localStorage.setItem(TUNE[k], JSON.stringify(t)); else localStorage.removeItem(TUNE[k]) } catch { /* only the loop itself, then */ } }
const read = (k: keyof typeof TUNE): Tune | null => { try { const t = JSON.parse(localStorage.getItem(TUNE[k]) ?? 'null'); return Array.isArray(t?.notes) && t.notes.length ? t : null } catch { return null } }
export const lastTune = () => read('last')
const unsaved = (): Tune | null => (loop.name || !loop.notes.length ? null : { notes: loopNotes(), scale: loop.scale, Loop: loop.L })
/** Keeps what's in the loop when it isn't a saved melody, before something takes its place. */
function keepTune() { const t = unsaved(); if (t) put('last', t); put('now', null) }
/** The loop was saved with a name, so it's no longer one to lose. */
export function tuneSaved(name: string) { loop.name = name; put('now', null); soundChanged() }
// the app closed on an unsaved tune: that's the one to bring back
{ const t = read('now'); if (t) { put('last', t); put('now', null) } }
/** Remembers the loop as it is now. Gives a way to put it back, playing if it was playing. */
export function loopKeep(): () => void {
  const was = { notes: loop.notes.map((n) => ({ ...n })), name: loop.name, L: loop.L, scale: loop.scale, on: !!lv }
  return () => {
    loop.L = was.L; loop.scale = was.scale
    if (was.on && was.notes.length) { const { notes, name } = was; loopLoad(notes.map((n) => ({ b: n.bird, i: n.inst, o: n.at, d: n.dur })), name); return }
    if (lv) stop('birdsong')
    loop.held = null; loop.notes = was.notes; loop.name = was.name
    soundChanged()
  }
}

/** Empties the loop and stops it. */
export function loopClear() { keepTune(); loop.notes = []; loop.held = null; loop.name = ''; stop('birdsong') }
const edited = () => { if (loop.name) { loop.name = ''; soundChanged() } put('now', unsaved()) }

export const drops: Stim = {
  id: 'drops', name: 'Birdsong', group: 'DO',
  options: [
    { kind: 'pick', key: 'scale', label: 'Scale', choices: SCALE_NAMES, labelOf: (n, o) => { const w = moodOf(o, n); return w ? `${n} · ${w}` : n } },
    { kind: 'word', key: 'moods', label: 'Mood', of: 'scale', start: (n) => SCALE_FEEL[n] ?? '' },
    { kind: 'step', key: 'Loop', label: 'Loop', min: 2, max: 16, unit: 's' },
    { kind: 'check', key: 'names', label: 'Note names' },
    { kind: 'swatches', key: 'bg', label: 'Background', choices: ['#24384A', '#16242A', '#000000', '#2C4A55', '#4E7A80', '#3B3550'] },
    { kind: 'swatches', key: 'fg', label: 'Wires', choices: ['#C9D6DE', '#FFFFFF', '#F2C46D', '#C7B8F0', '#9FD3A8', '#8FA3B3'] },
  ],
  defaults: { scale: 'Major', Loop: 6, names: false, bg: '#24384A', fg: '#C9D6DE' },
  variant: 'scale',
  make(x, W, H, o, tile) {
    const u = tile ? Math.min(W / 180, H / 128) : Math.min(W / 390, H / 700)
    let inst = 0, t = 0, erasing = false
    /** The tile's own pretend notes; full screen draws and plays the app-wide loop. */
    const tnotes: Note[] = []
    const notes = () => (tile ? tnotes : loop.notes)
    /** Per bird: the instrument it last sang with, how bright it is, and when its current note ends (audio time). */
    const birds = STEPS.map(() => ({ inst: -1, lit: 0, until: 0 }))
    /** Notes waiting to be heard, so the bird lights up exactly when its note sounds. */
    let pending: Heard[] = []
    /** The newest loop note this screen has seen (so opening it doesn't light up old ones). */
    let seen = loop.k
    /** The note being held down right now. */
    let hold: { n: Note; h: Held; from: number } | null = null
    if (tile) [[4, 0], [8, 1], [11, 2], [14, 3], [6, 1]].forEach(([b, i], k) => tnotes.push({ bird: b, inst: i, dur: 0, next: k * 0.7, at: 0 }))

    // where things go
    const pickY = H - (tile ? 0 : 150 * u)
    const top = tile ? 4 * u : 70 * u, bottom = tile ? H - 4 * u : pickY - 50 * u
    const half = Math.min((bottom - top) / (COUNT + 3), 20 * u)
    const mid = (top + bottom) / 2, center = (LOW + HIGH) / 2
    const yOf = (s: number) => mid - (s - center) * half
    const k = half / 16
    // room for a tail on the left and a beak on the right
    const xL = (tile ? 4 : 14) * u + 26 * k, xR = W - (tile ? 4 : 14) * u - 22 * k
    const colX = (i: number) => xL + (COL[i] * (xR - xL)) / (COUNT - 1)
    // instruments, then Erase (tap it, then a bird, to take that bird's newest note away) and Clear (everything)
    const picks = INSTRUMENTS.length + 2, gap = Math.min(60 * u, (W - 20 * u) / picks)
    const pickX = (i: number) => W / 2 + (i - (picks - 1) / 2) * gap
    const PR = Math.min(20 * u, gap * 0.34)
    /** Where a bird's body is, for tapping and its ring. */
    const bodyY = (s: number) => yOf(s) - (s % 2 === 0 ? 10 * k : 0)

    /** A sound that isn't part of the loop (trying an instrument) plays straight out, at Birdsong's volume. */
    let pv: Voices | null = null
    const preview = () => {
      const a = audioCtx()
      if (!pv || pv.a !== a) pv = voices(a)
      pv.out.gain.value = volOf('birdsong')
      return pv
    }
    // a loop stopped from ♪ stays quiet when Birdsong opens: ♪, or a new note, starts it again
    const letGo = () => {
      if (!hold) return
      const now = audioCtx().currentTime, L = num(o(), 'Loop') || 6
      const held = now - hold.from
      hold.n.dur = held < 0.3 || STRUCK.has(INSTRUMENTS[hold.n.inst].id) ? 0 : Math.min(held, L * 0.9)
      hold.n.next = hold.from + L
      hold.h.release(now)
      birds[hold.n.bird].until = now + 0.2
      if (loop.held === hold.n) loop.held = null
      put('now', unsaved())
      hold = null
    }

    return {
      frame(dt) {
        const P = o(), L = num(P, 'Loop') || 6, fg = String(P.fg), bg = String(P.bg), scale = String(P.scale)
        t += dt
        if (tile) {
          tnotes.forEach((n) => { if (t >= n.next) { birds[n.bird].inst = n.inst; birds[n.bird].lit = 1; n.next += 3.5 } })
        } else {
          loopOpts(P)
          const now = audioCtx().currentTime
          if (hold) {
            if (!isPlaying('birdsong')) hold = null
            else {
              if (!STRUCK.has(INSTRUMENTS[hold.n.inst].id)) { birds[hold.n.bird].lit = 1; birds[hold.n.bird].until = now + 0.2 }
              if (now - hold.from > L * 0.9) letGo()
            }
          }
          // light each bird when its note sounds
          tick()
          for (const h of loop.heard) if (h.k > seen) pending.push(h)
          seen = loop.k
          pending = pending.filter((p) => {
            if (p.at > now) return true
            const b = birds[p.bird]
            b.inst = p.inst; b.lit = 1; b.until = Math.max(b.until, p.at + p.dur)
            return false
          })
          birds.forEach((b) => { if (now < b.until) b.lit = 1 })
        }
        birds.forEach((b) => (b.lit = Math.max(0, b.lit - dt * 1.3)))
        const has = STEPS.map(() => false)
        notes().forEach((n) => (has[n.bird] = true))

        x.fillStyle = bg; x.fillRect(0, 0, W, H)
        // the wires (a staff, though nothing says so)
        x.strokeStyle = fg; x.lineWidth = Math.max(1, 1.3 * u); x.globalAlpha = 0.4
        for (let s = 2; s <= 10; s += 2) { x.beginPath(); x.moveTo(0, yOf(s)); x.lineTo(W, yOf(s)); x.stroke() }
        x.font = `700 ${Math.max(9, 12 * k)}px 'Baloo 2', system-ui, sans-serif`
        x.textAlign = 'center'; x.textBaseline = 'middle'
        STEPS.forEach((s, i) => {
          if (!inScale(scale, s)) return
          const b = birds[i], cx = colX(i), cy = yOf(s), perched = s % 2 === 0
          // twigs where ledger lines go, under a perched bird and for the lines between it and the staff
          x.strokeStyle = fg; x.globalAlpha = 0.45; x.lineWidth = Math.max(1, 1.3 * u)
          if (s < 2 || s > 10) for (let l = s < 2 ? (perched ? s : s + 1) : (perched ? s : s - 1); s < 2 ? l < 2 : l > 10; l += s < 2 ? 2 : -2) {
            x.beginPath(); x.moveTo(cx - 17 * k, yOf(l)); x.lineTo(cx + 17 * k, yOf(l)); x.stroke()
          }
          // a bird with notes in the loop is pale; its chest shows the instrument it last sang with
          const held = hold?.n.bird === i
          const instNow = held ? hold!.n.inst : b.inst >= 0 ? b.inst : notes().find((n) => n.bird === i)?.inst ?? -1
          const c = (has[i] || held) && instNow >= 0 ? INSTRUMENTS[instNow].color : null
          const by = bodyY(s)
          if (b.lit > 0 && c) {
            x.strokeStyle = c; x.globalAlpha = b.lit * 0.8; x.lineWidth = 2 * u
            x.beginPath(); x.arc(cx, by, 14 * k * (1 + (1 - b.lit) * 1.4), 0, 7); x.stroke()
          }
          x.globalAlpha = 1
          x.save(); x.translate(cx, cy + (perched ? 0 : -0.5 * k))
          x.translate(0, -(b.lit > 0 ? Math.sin(b.lit * Math.PI) * 3 * k : 0))
          bird(x, perched, k, c, tile ? 0 : (6 + 14 * b.lit) * u)
          x.restore()
          // a faint ♭ or ♯ just left of the bird, for musical eyes
          const m = markOf(scale, s)
          if (m && !tile && !P.names) { x.globalAlpha = 0.5; x.fillStyle = fg; x.fillText(m, cx - 30 * k, by) }
          if (P.names && !tile) { x.globalAlpha = 0.75; x.fillStyle = fg; x.fillText(letterOf(s) + m, cx, by + 19 * k) }
        })
        // instrument circles, then Erase and Clear
        if (!tile) {
          x.font = `700 ${12 * u}px 'Baloo 2', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top'
          INSTRUMENTS.forEach((ins, i) => {
            const cx = pickX(i)
            x.globalAlpha = 1; x.fillStyle = ins.color
            x.beginPath(); x.arc(cx, pickY, PR * (i === inst ? 1.1 : 0.9), 0, 7); x.fill()
            if (i === inst && !erasing) { x.strokeStyle = fg; x.lineWidth = 3 * u; x.beginPath(); x.arc(cx, pickY, PR * 1.1 + 5 * u, 0, 7); x.stroke() }
            x.fillStyle = fg; x.globalAlpha = i === inst && !erasing ? 1 : 0.65
            x.fillText(ins.name, cx, pickY + PR + 9 * u)
          });
          [['Erase', '−'], ['Clear', '✕']].forEach(([name, sym], j) => {
            const cx = pickX(INSTRUMENTS.length + j), on = j === 0 && erasing
            x.globalAlpha = notes().length || on ? 0.85 : 0.3; x.strokeStyle = fg; x.lineWidth = 2 * u
            if (!on) x.setLineDash([4 * u, 4 * u])
            x.beginPath(); x.arc(cx, pickY, PR * (on ? 1.1 : 0.9), 0, 7); x.stroke(); x.setLineDash([])
            if (on) { x.strokeStyle = fg; x.lineWidth = 3 * u; x.beginPath(); x.arc(cx, pickY, PR * 1.1 + 5 * u, 0, 7); x.stroke() }
            x.fillStyle = fg; x.textBaseline = 'top'; x.font = `700 ${12 * u}px 'Baloo 2', system-ui, sans-serif`; x.fillText(name, cx, pickY + PR + 9 * u)
            x.font = `700 ${18 * u}px system-ui, sans-serif`; x.textBaseline = 'middle'; x.fillText(sym, cx, pickY + u)
          })
        }
        x.globalAlpha = 1
      },
      down(px, py) {
        const P = o(), scale = String(P.scale), L = num(P, 'Loop') || 6
        // instrument circles, Erase, Clear
        if (Math.abs(py - pickY) < PR + 22 * u) {
          for (let i = 0; i < picks; i++) if (Math.abs(px - pickX(i)) < gap / 2) {
            navigator.vibrate?.(8)
            if (i < INSTRUMENTS.length) { inst = i; erasing = false; const s = preview(); note(s, INSTRUMENTS[i].id, freqOf(0, scale), s.a.currentTime + 0.01) }
            else if (i === INSTRUMENTS.length) erasing = !erasing
            else { loopClear(); hold = null; pending = []; erasing = false; birds.forEach((b) => { b.inst = -1; b.until = 0 }) }
            return
          }
          return
        }
        // the nearest bird to the finger, if it's close enough: it sings now, and again every loop from now
        let best = -1, bd = Math.max(26 * k, 24 * u)
        STEPS.forEach((s, i) => {
          if (!inScale(scale, s)) return
          const d = Math.hypot(colX(i) - px, bodyY(s) - py)
          if (d < bd) { bd = d; best = i }
        })
        if (best < 0) return
        navigator.vibrate?.(8)
        letGo()
        if (erasing) {
          // Erase takes away this bird's newest note; tap again for the one before
          const j = loop.notes.map((n) => n.bird).lastIndexOf(best)
          if (j >= 0) {
            const [n] = loop.notes.splice(j, 1)
            pending = pending.filter((p) => !(p.bird === n.bird && p.inst === n.inst))
            birds[best].inst = loop.notes.filter((m) => m.bird === best).pop()?.inst ?? -1
            edited()
            if (!loop.notes.length) loopClear()
          }
          return
        }
        loopOpts(P)
        const s = playing(), now = s.a.currentTime + 0.01
        // the first note is the top of the loop; each one after is placed from it
        if (!loop.notes.length) loop.top = now
        const n: Note = { bird: best, inst, dur: 0, next: now + L, at: (((now - loop.top) % L) + L) % L }
        loop.notes.push(n); loop.held = n
        edited()
        birds[best].inst = inst; birds[best].lit = 1
        hold = { n, h: start(s, INSTRUMENTS[inst].id, freqOf(STEPS[best], scale), now), from: now }
      },
      up() { letGo() },
    }
  },
}
