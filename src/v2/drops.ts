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

/** One bird. on: singing, with its instrument and the audio time of its next note. */
interface Item { on: boolean; inst: number; next: number; lit: number; plays: number[] }

const num = (o: Opts, k: string) => Number(o[k])

export const drops: Stim = {
  id: 'drops', name: 'Birdsong', group: 'DO',
  options: [
    { kind: 'pick', key: 'scale', label: 'Scale', choices: SCALE_NAMES },
    { kind: 'step', key: 'Loop', label: 'Loop', min: 2, max: 16, unit: 's' },
    { kind: 'step', key: 'Volume', label: 'Volume', min: 1, max: 10 },
    { kind: 'check', key: 'names', label: 'Note names' },
    { kind: 'swatches', key: 'bg', label: 'Background', choices: ['#24384A', '#16242A', '#000000', '#2C4A55', '#4E7A80', '#3B3550'] },
    { kind: 'swatches', key: 'fg', label: 'Wires', choices: ['#C9D6DE', '#FFFFFF', '#F2C46D', '#C7B8F0', '#9FD3A8', '#8FA3B3'] },
  ],
  defaults: { scale: 'Major', Loop: 6, Volume: 6, names: false, bg: '#24384A', fg: '#C9D6DE' },
  make(x, W, H, o, tile) {
    const u = tile ? Math.min(W / 180, H / 128) : Math.min(W / 390, H / 700)
    let inst = 0, t = 0, v: Voices | null = null
    const items: Item[] = STEPS.map(() => ({ on: false, inst: 0, next: 0, lit: 0, plays: [] }))
    if (tile) [4, 8, 11, 14].forEach((i, k) => { items[i].on = true; items[i].inst = k; items[i].next = k * 0.8 })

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
    const picks = INSTRUMENTS.length + 1, gap = Math.min(60 * u, (W - 20 * u) / picks)
    const pickX = (i: number) => W / 2 + (i - (picks - 1) / 2) * gap
    const PR = Math.min(20 * u, gap * 0.34)
    /** Where a bird's body is, for tapping and its ring. */
    const bodyY = (s: number) => yOf(s) - (s % 2 === 0 ? 10 * k : 0)

    const sound = () => {
      const a = audioCtx()
      if (!v || v.a !== a) v = voices(a)
      v.out.gain.value = (num(o(), 'Volume') / 10) ** 1.5
      return v
    }

    return {
      frame(dt) {
        const P = o(), L = num(P, 'Loop') || 6, fg = String(P.fg), bg = String(P.bg), scale = String(P.scale)
        t += dt
        // a bird a pentatonic leaves out stops singing
        items.forEach((it, i) => { if (it.on && !inScale(scale, STEPS[i])) { it.on = false; it.plays = [] } })
        // each singing bird is scheduled a little ahead on the audio clock, so it lands on time
        if (tile) {
          items.forEach((it) => { if (it.on && t >= it.next) { it.lit = 1; it.next += 3.2 } })
        } else if (v) {
          const now = v.a.currentTime
          items.forEach((it, i) => {
            if (!it.on) return
            while (it.next <= now + 0.1) { note(v!, INSTRUMENTS[it.inst].id, freqOf(STEPS[i], scale), Math.max(now, it.next)); it.plays.push(it.next); it.next += L }
            while (it.plays.length && it.plays[0] <= now) { it.plays.shift(); it.lit = 1 }
          })
        }
        items.forEach((it) => (it.lit = Math.max(0, it.lit - dt * 1.3)))

        x.fillStyle = bg; x.fillRect(0, 0, W, H)
        // the wires (a staff, though nothing says so)
        x.strokeStyle = fg; x.lineWidth = Math.max(1, 1.3 * u); x.globalAlpha = 0.4
        for (let s = 2; s <= 10; s += 2) { x.beginPath(); x.moveTo(0, yOf(s)); x.lineTo(W, yOf(s)); x.stroke() }
        x.font = `700 ${Math.max(9, 12 * k)}px 'Baloo 2', system-ui, sans-serif`
        x.textAlign = 'center'; x.textBaseline = 'middle'
        STEPS.forEach((s, i) => {
          if (!inScale(scale, s)) return
          const it = items[i], cx = colX(i), cy = yOf(s), perched = s % 2 === 0
          // twigs where ledger lines go, under a perched bird and for the lines between it and the staff
          x.strokeStyle = fg; x.globalAlpha = 0.45; x.lineWidth = Math.max(1, 1.3 * u)
          if (s < 2 || s > 10) for (let l = s < 2 ? (perched ? s : s + 1) : (perched ? s : s - 1); s < 2 ? l < 2 : l > 10; l += s < 2 ? 2 : -2) {
            x.beginPath(); x.moveTo(cx - 17 * k, yOf(l)); x.lineTo(cx + 17 * k, yOf(l)); x.stroke()
          }
          const c = it.on ? INSTRUMENTS[it.inst].color : null
          const by = bodyY(s)
          if (it.lit > 0 && c) {
            x.strokeStyle = c; x.globalAlpha = it.lit * 0.8; x.lineWidth = 2 * u
            x.beginPath(); x.arc(cx, by, 14 * k * (1 + (1 - it.lit) * 1.4), 0, 7); x.stroke()
          }
          x.globalAlpha = 1
          x.save(); x.translate(cx, cy + (perched ? 0 : -0.5 * k))
          const hop = it.lit > 0 ? Math.sin(it.lit * Math.PI) * 3 * k : 0
          x.translate(0, -hop)
          bird(x, perched, k, c, tile ? 0 : (6 + 14 * it.lit) * u)
          x.restore()
          // a faint ♭ or ♯ just left of the bird, for musical eyes
          const m = markOf(scale, s)
          if (m && !tile && !P.names) { x.globalAlpha = 0.5; x.fillStyle = fg; x.fillText(m, cx - 30 * k, by) }
          if (P.names && !tile) { x.globalAlpha = 0.75; x.fillStyle = fg; x.fillText(letterOf(s) + m, cx, by + 19 * k) }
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
        const scale = String(o().scale)
        // instrument circles and Clear
        if (Math.abs(py - pickY) < PR + 22 * u) {
          for (let i = 0; i < picks; i++) if (Math.abs(px - pickX(i)) < gap / 2) {
            if (i < INSTRUMENTS.length) { inst = i; navigator.vibrate?.(8); const s = sound(); note(s, INSTRUMENTS[i].id, freqOf(0, scale), s.a.currentTime + 0.01) }
            else items.forEach((it) => { it.on = false; it.plays = [] })
            return
          }
          return
        }
        // the nearest bird to the finger, if it's close enough: tap to start it singing, tap again to stop
        let best = -1, bd = Math.max(26 * k, 24 * u)
        STEPS.forEach((s, i) => {
          if (!inScale(scale, s)) return
          const d = Math.hypot(colX(i) - px, bodyY(s) - py)
          if (d < bd) { bd = d; best = i }
        })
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
