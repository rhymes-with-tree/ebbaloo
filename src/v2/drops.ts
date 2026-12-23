/**
 * Raindrops: shapes already laid out to tap. Tap one and it plays its note, then again every loop (6 seconds to start)
 * from when you tapped it, so taps layer into a little tune; tap it again to stop it. Each shape sits at its note's
 * height on faint staff lines (no clef), so musical people can read the notes and nobody else has to.
 * The Scale dropdown picks major, minor, a mode or a pentatonic. Modes use the white keys from their own starting
 * note (Dorian from D, and so on), so the staff stays true without sharps or flats.
 * The colored circles along the bottom choose the instrument a shape plays when you turn it on.
 * The sounds are made here (no recordings), through a soft room echo.
 */
import { audioCtx } from './sound'
import type { Opts, Stim } from './stims'

export interface Instrument { id: string; name: string; color: string }
export const INSTRUMENTS: Instrument[] = [
  { id: 'drop', name: 'Drop', color: '#7FC8F8' },
  { id: 'bell', name: 'Bell', color: '#F2C46D' },
  { id: 'wood', name: 'Marimba', color: '#E59A8C' },
  { id: 'harp', name: 'Harp', color: '#9FD3A8' },
  { id: 'soft', name: 'Flute', color: '#C7B8F0' },
]

/* ---------- notes and scales ---------- */

/** Staff steps count white keys from middle C (0 = C4, 2 = E4 bottom line, 10 = F5 top line, -2 = A3). */
const LETTERS = 'CDEFGAB'
const mod7 = (n: number) => ((n % 7) + 7) % 7
export const letterOf = (step: number) => LETTERS[mod7(step)]
/** Pitch of a staff step in Hz (white keys). */
export const freqOf = (step: number) => {
  const midi = 60 + Math.floor(step / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][mod7(step)]
  return 440 * 2 ** ((midi - 69) / 12)
}

/** Each scale: the staff step it starts on (kept near the staff) and which white-key steps it uses in an octave. */
export const SCALES: Record<string, { from: number; use: number[] }> = {
  Major: { from: 0, use: [0, 1, 2, 3, 4, 5, 6] },
  Minor: { from: -2, use: [0, 1, 2, 3, 4, 5, 6] },
  Dorian: { from: 1, use: [0, 1, 2, 3, 4, 5, 6] },
  Phrygian: { from: 2, use: [0, 1, 2, 3, 4, 5, 6] },
  Lydian: { from: -4, use: [0, 1, 2, 3, 4, 5, 6] },
  Mixolydian: { from: -3, use: [0, 1, 2, 3, 4, 5, 6] },
  Locrian: { from: -1, use: [0, 1, 2, 3, 4, 5, 6] },
  'Major pentatonic': { from: 0, use: [0, 1, 2, 4, 5] },
  'Minor pentatonic': { from: -2, use: [0, 2, 3, 4, 6] },
}
export const SCALE_NAMES = Object.keys(SCALES)
/** How many shapes there are: a whole octave of a seven-note scale, home note to home note. */
export const COUNT = 8
/** The staff steps of the shapes, low to high. */
export function stepsOf(scale: string) {
  const s = SCALES[scale] ?? SCALES.Major, out: number[] = []
  for (let oct = 0; out.length < COUNT; oct++) for (const k of s.use) if (out.length < COUNT) out.push(s.from + oct * 7 + k)
  return out
}

/* ---------- the instruments ---------- */

export interface Voices { a: BaseAudioContext; out: GainNode; harp?: { buf: AudioBuffer; f0: number } }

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

export function voices(a: BaseAudioContext): Voices {
  const out = a.createGain(), wet = a.createGain(), rv = echo(a)
  out.connect(a.destination)
  out.connect(rv); rv.connect(wet); wet.gain.value = 0.22; wet.connect(a.destination)
  return { a, out }
}

/** A plucked string (Karplus-Strong), made once at a low pitch and sped up for each note, so every note is in tune. */
function harpBuf(a: BaseAudioContext) {
  const N = 200, f0 = a.sampleRate / (N + 0.5), len = Math.round(a.sampleRate * 2.5)
  const b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0)
  let lp = 0
  for (let i = 0; i < N; i++) { lp = lp * 0.5 + (Math.random() * 2 - 1) * 0.5; d[i] = lp }
  for (let i = N + 1; i < len; i++) d[i] = 0.4985 * (d[i - N] + d[i - N - 1])
  return { buf: b, f0 }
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
export function note(v: Voices, inst: string, f: number, t: number) {
  const { a, out } = v
  if (inst === 'drop') {
    // a water drop: the pitch jumps up into the note, quick and round
    const g = env(a, t, 0.5, 0.004, 0.45, out), o = osc(a, 'sine', f * 0.55, t, 0.6, g)
    o.frequency.setValueAtTime(f * 0.55, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05)
    o.frequency.exponentialRampToValueAtTime(f * 1.015, t + 0.45)
  } else if (inst === 'bell') {
    // a soft glass bell: one tone bending another
    const g = env(a, t, 0.3, 0.003, 2.6, out), o = osc(a, 'sine', f, t, 3, g)
    const m = a.createOscillator(), mg = a.createGain()
    m.frequency.value = f * 3.5
    mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.01, t + 1.6)
    m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(t + 3)
    osc(a, 'sine', f * 2, t, 1.2, env(a, t, 0.06, 0.003, 1, out))
  } else if (inst === 'wood') {
    // marimba: warm tone plus a short knock from the mallet
    osc(a, 'sine', f, t, 1.2, env(a, t, 0.55, 0.002, 1, out))
    osc(a, 'sine', f * 4, t, 0.2, env(a, t, 0.12, 0.001, 0.12, out))
    osc(a, 'sine', f * 9.9, t, 0.05, env(a, t, 0.04, 0.001, 0.03, out))
  } else if (inst === 'harp') {
    v.harp ??= harpBuf(a)
    const s = a.createBufferSource(), g = a.createGain(), lp = a.createBiquadFilter()
    s.buffer = v.harp.buf; s.playbackRate.value = f / v.harp.f0
    lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 8)
    g.gain.value = 0.9
    s.connect(lp); lp.connect(g); g.connect(out); s.start(t)
  } else {
    // flute: breathy rise, a little wobble, soft fade
    const g = a.createGain(), lp = a.createBiquadFilter()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.12)
    g.gain.setValueAtTime(0.32, t + 0.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
    lp.type = 'lowpass'; lp.frequency.value = f * 4
    lp.connect(g); g.connect(out)
    const o = osc(a, 'triangle', f, t, 1.7, lp)
    osc(a, 'sine', f * 2, t, 1.7, env(a, t, 0.04, 0.12, 1.2, lp))
    const vib = a.createOscillator(), vg = a.createGain()
    vib.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.005, t + 0.5)
    vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + 1.7)
  }
}

/* ---------- the stim ---------- */

/** A raindrop shape, round at the bottom with a point on top, centered on its line or space. */
function drop(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath()
  x.moveTo(cx, cy - r * 1.9)
  x.bezierCurveTo(cx + r * 0.35, cy - r * 1.25, cx + r, cy - r * 0.75, cx + r, cy)
  x.arc(cx, cy, r, 0, Math.PI)
  x.bezierCurveTo(cx - r, cy - r * 0.75, cx - r * 0.35, cy - r * 1.25, cx, cy - r * 1.9)
  x.fill()
}

/** Shapes are mixed up across the screen, so neighbors in pitch aren't neighbors on screen. */
const COLS = [0, 4, 1, 6, 2, 5, 3, 7]

/** One shape. on: playing, with the instrument it plays, and the audio time of its next play. */
interface Item { on: boolean; inst: number; next: number; lit: number; plays: number[] }

const num = (o: Opts, k: string) => Number(o[k])

export const drops: Stim = {
  id: 'drops', name: 'Raindrops', group: 'DO',
  options: [
    { kind: 'pick', key: 'scale', label: 'Scale', choices: SCALE_NAMES },
    { kind: 'step', key: 'Loop', label: 'Loop', min: 2, max: 16, unit: 's' },
    { kind: 'step', key: 'Volume', label: 'Volume', min: 1, max: 10 },
    { kind: 'check', key: 'names', label: 'Note names' },
    { kind: 'swatches', key: 'bg', label: 'Background', choices: ['#1B2A38', '#16242A', '#000000', '#2C4A55', '#4E7A80', '#F1F0EC'] },
    { kind: 'swatches', key: 'fg', label: 'Lines', choices: ['#A9CBD0', '#FFFFFF', '#F2C46D', '#C7B8F0', '#56705F', '#1E2A30'] },
  ],
  defaults: { scale: 'Major', Loop: 6, Volume: 6, names: false, bg: '#1B2A38', fg: '#A9CBD0' },
  make(x, W, H, o, tile) {
    const u = tile ? Math.min(W / 180, H / 128) : Math.min(W / 390, H / 700)
    let inst = 0, t = 0, v: Voices | null = null
    const items: Item[] = [...Array(COUNT)].map(() => ({ on: false, inst: 0, next: 0, lit: 0, plays: [] }))
    if (tile) [1, 4, 6].forEach((i, k) => { items[i].on = true; items[i].inst = k; items[i].next = k * 0.9 })

    // where things go
    const pickY = H - (tile ? 0 : 150 * u)
    const top = tile ? 8 * u : 80 * u, bottom = tile ? H - 8 * u : pickY - 50 * u
    const xL = (tile ? 16 : 40) * u, xR = W - (tile ? 16 : 40) * u
    const colX = (i: number) => xL + (COLS[i] * (xR - xL)) / (COUNT - 1)
    const picks = INSTRUMENTS.length + 1, gap = Math.min(60 * u, (W - 20 * u) / picks)
    const pickX = (i: number) => W / 2 + (i - (picks - 1) / 2) * gap
    const PR = Math.min(20 * u, gap * 0.34)
    /** Fits the scale's lowest and highest notes and the five staff lines in the space, centered. */
    const layout = (steps: number[]) => {
      const lo = Math.min(steps[0], 2) - 1.5, hi = Math.max(steps[steps.length - 1], 10) + 1.5
      const half = Math.min((bottom - top) / (hi - lo), 26 * u)
      const mid = (top + bottom) / 2, c = (lo + hi) / 2
      return { half, yOf: (s: number) => mid - (s - c) * half }
    }

    const sound = () => {
      const a = audioCtx()
      if (!v || v.a !== a) v = voices(a)
      v.out.gain.value = (num(o(), 'Volume') / 10) ** 1.5
      return v
    }

    return {
      frame(dt) {
        const P = o(), L = num(P, 'Loop') || 6, fg = String(P.fg), bg = String(P.bg)
        const steps = stepsOf(String(P.scale)), { half, yOf } = layout(steps)
        const R = Math.min(half * 0.95, ((xR - xL) / (COUNT - 1)) * 0.42)
        t += dt
        // sound: each playing shape is scheduled a little ahead on the audio clock, so it lands on time
        if (tile) {
          items.forEach((it) => { if (it.on && t >= it.next) { it.lit = 1; it.next += 3.2 } })
        } else if (v) {
          const now = v.a.currentTime
          items.forEach((it, i) => {
            if (!it.on) return
            while (it.next <= now + 0.1) { note(v!, INSTRUMENTS[it.inst].id, freqOf(steps[i]), Math.max(now, it.next)); it.plays.push(it.next); it.next += L }
            while (it.plays.length && it.plays[0] <= now) { it.plays.shift(); it.lit = 1 }
          })
        }
        items.forEach((it) => (it.lit = Math.max(0, it.lit - dt * 1.3)))

        x.fillStyle = bg; x.fillRect(0, 0, W, H)
        // faint staff lines, no clef
        x.strokeStyle = fg; x.lineWidth = Math.max(1, 1.4 * u); x.globalAlpha = 0.3
        for (let s = 2; s <= 10; s += 2) { x.beginPath(); x.moveTo(0, yOf(s)); x.lineTo(W, yOf(s)); x.stroke() }
        // note names down the right edge, for those who want them
        if (P.names && !tile) {
          x.globalAlpha = 0.7; x.fillStyle = fg
          x.font = `700 ${Math.min(14 * u, half * 0.9)}px 'Baloo 2', system-ui, sans-serif`
          x.textAlign = 'center'; x.textBaseline = 'middle'
          steps.forEach((s, i) => x.fillText(letterOf(s), colX(i), yOf(s) + R * 1.55))
        }
        steps.forEach((s, i) => {
          const it = items[i], cx = colX(i), cy = yOf(s)
          // short ledger lines for notes above or below the staff
          x.globalAlpha = 0.3; x.strokeStyle = fg; x.lineWidth = Math.max(1, 1.4 * u)
          for (let l = s % 2 === 0 ? s : s + (s < 2 ? 1 : -1); s < 2 ? l < 2 : l > 10; l += s < 2 ? 2 : -2) {
            x.beginPath(); x.moveTo(cx - R * 1.5, yOf(l)); x.lineTo(cx + R * 1.5, yOf(l)); x.stroke()
          }
          const c = it.on ? INSTRUMENTS[it.inst].color : fg
          if (it.lit > 0) {
            x.strokeStyle = c; x.globalAlpha = it.lit * 0.8; x.lineWidth = 2 * u
            x.beginPath(); x.ellipse(cx, cy, R * (1 + (1 - it.lit) * 2), R * (0.5 + (1 - it.lit)), 0, 0, 7); x.stroke()
          }
          x.globalAlpha = it.on ? 1 : 0.35; x.fillStyle = c
          x.shadowColor = c; x.shadowBlur = tile || !it.on ? 0 : (6 + 18 * it.lit) * u
          drop(x, cx, cy, R * (1 + 0.15 * it.lit))
          x.shadowBlur = 0
          if (it.on) {
            x.fillStyle = 'rgba(255,255,255,0.55)'
            x.beginPath(); x.ellipse(cx - R * 0.35, cy - R * 0.2, R * 0.16, R * 0.26, -0.4, 0, 7); x.fill()
          }
        })
        // instrument circles, then Clear
        if (!tile) {
          x.font = `700 ${13 * u}px 'Baloo 2', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top'
          const anyOn = items.some((it) => it.on)
          INSTRUMENTS.forEach((ins, i) => {
            const cx = pickX(i)
            x.globalAlpha = 1; x.fillStyle = ins.color
            x.beginPath(); x.arc(cx, pickY, PR * (i === inst ? 1.1 : 0.9), 0, 7); x.fill()
            if (i === inst) { x.strokeStyle = fg; x.lineWidth = 3 * u; x.beginPath(); x.arc(cx, pickY, PR * 1.1 + 5 * u, 0, 7); x.stroke() }
            x.fillStyle = fg; x.globalAlpha = i === inst ? 1 : 0.65
            x.fillText(ins.name, cx, pickY + PR + 9 * u)
          })
          const cx = pickX(INSTRUMENTS.length)
          x.globalAlpha = anyOn ? 0.8 : 0.3; x.strokeStyle = fg; x.lineWidth = 2 * u; x.setLineDash([4 * u, 4 * u])
          x.beginPath(); x.arc(cx, pickY, PR * 0.9, 0, 7); x.stroke(); x.setLineDash([])
          x.fillStyle = fg; x.fillText('Clear', cx, pickY + PR + 9 * u)
          x.font = `700 ${18 * u}px system-ui, sans-serif`; x.textBaseline = 'middle'; x.fillText('✕', cx, pickY + u)
        }
        x.globalAlpha = 1
      },
      down(px, py) {
        // instrument circles and Clear
        if (Math.abs(py - pickY) < PR + 22 * u) {
          for (let i = 0; i < picks; i++) if (Math.abs(px - pickX(i)) < gap / 2) {
            if (i < INSTRUMENTS.length) { inst = i; navigator.vibrate?.(8); const s = sound(); note(s, INSTRUMENTS[i].id, freqOf(stepsOf(String(o().scale))[0]), s.a.currentTime + 0.01) }
            else items.forEach((it) => { it.on = false; it.plays = [] })
            return
          }
          return
        }
        // tap a shape to start it looping, tap again to stop it
        const steps = stepsOf(String(o().scale)), { half, yOf } = layout(steps)
        const R = Math.min(half * 0.95, ((xR - xL) / (COUNT - 1)) * 0.42)
        let best = -1, bd = R * 1.6
        steps.forEach((s, i) => { const d = Math.hypot(colX(i) - px, yOf(s) - R * 0.4 - py); if (d < bd) { bd = d; best = i } })
        if (best < 0) return
        const it = items[best]
        navigator.vibrate?.(8)
        if (it.on) { it.on = false; it.plays = []; return }
        const s = sound()
        it.on = true; it.inst = inst; it.next = s.a.currentTime + 0.01
      },
    }
  },
}
