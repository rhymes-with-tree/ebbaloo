import { drops } from './drops'

/**
 * The Watch and Do stims from Stellyn's approved sketches, drawn on a canvas.
 * Each one draws in its own coordinates scaled by s (1 on a phone-size screen), so the same code fills a tile or the whole screen.
 */

export type Opt =
  | { kind: 'step'; key: string; label: string; min: number; max: number; unit?: string; /** Shown instead of the number at min (Mirror: Speed 0 = "Stay"). */ minWord?: string }
  | { kind: 'color'; key: string; label: string }
  | { kind: 'colors'; key: string; label: string; max: number }
  | { kind: 'check'; key: string; label: string }
  | { kind: 'swatches'; key: string; label: string; choices: string[] }
  | { kind: 'pick'; key: string; label: string; choices: string[]; labelOf?: (choice: string, o: Opts) => string }
  /** A word you can change for each value of another option (Birdsong's mood word per scale), kept as JSON under key. */
  | { kind: 'word'; key: string; label: string; of: string; start: (value: string) => string }

export type Opts = Record<string, number | string | string[] | boolean>

export interface Runner {
  frame: (dt: number) => void
  /** Pointer events in canvas pixels; id tells fingers apart for two-finger gestures. */
  down?: (x: number, y: number, id: number) => void
  move?: (x: number, y: number, id: number) => void
  up?: (id: number) => void
  /** Mouse wheel or trackpad pinch (dy > 0 = zoom out). */
  wheel?: (dy: number) => void
  /** Wipes the drawing (Mirror's Erase). */
  clear?: () => void
  /** For Breathe: the phase name and seconds left, shown over the canvas. */
  label?: () => string
  /** For Birdsong: the notes in the loop now, as saved, and putting saved ones back. */
  getNotes?: () => SavedNote[]
  setNotes?: (n: SavedNote[]) => void
}

/** A Birdsong note as saved: bird, instrument, seconds into the loop, seconds held. */
export interface SavedNote { b: number; i: number; o: number; d: number }

export interface Stim {
  id: string
  name: string
  group: 'WATCH' | 'DO'
  /** True when dragging does something (so a swipe doesn't jump to the next stim). */
  handlesDrag?: boolean
  /** Shows an Erase button beside Options. */
  erasable?: boolean
  options: Opt[]
  defaults: Opts
  /** An option whose value can be tagged on its own (Birdsong's scale): its links use the id stim:value. */
  variant?: string
  make: (x: CanvasRenderingContext2D, W: number, H: number, o: () => Opts, tile: boolean) => Runner
}

const hexA = (h: string, a: number) => {
  const n = parseInt(h.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
const scaleOf = (W: number, H: number) => Math.min(W / 560, H / 700)
const num = (o: Opts, k: string) => Number(o[k])
const str = (o: Opts, k: string) => String(o[k])

const breathe: Stim = {
  id: 'breathe', name: 'Breathe', group: 'WATCH',
  options: [
    { kind: 'step', key: 'Inhale', label: 'Inhale', min: 0, max: 20, unit: 's' },
    { kind: 'step', key: 'Hold', label: 'Hold', min: 0, max: 20, unit: 's' },
    { kind: 'step', key: 'Exhale', label: 'Exhale', min: 0, max: 20, unit: 's' },
    { kind: 'step', key: 'Pause', label: 'Pause', min: 0, max: 20, unit: 's' },
    { kind: 'swatches', key: 'bg', label: 'Background', choices: ['#4E7A80', '#1E2A30', '#000000', '#6A5B8C', '#56705F', '#F1F0EC'] },
    { kind: 'swatches', key: 'fg', label: 'Circle', choices: ['#A9CBD0', '#FFFFFF', '#F2C46D', '#E59A8C', '#9FD3A8', '#C7B8F0'] },
  ],
  defaults: { Inhale: 4, Hold: 4, Exhale: 6, Pause: 2, bg: '#4E7A80', fg: '#A9CBD0' },
  make(x, W, H, o) {
    let e0 = 0, text = ''
    return {
      frame(dt) {
        const S = o()
        const tot = num(S, 'Inhale') + num(S, 'Hold') + num(S, 'Exhale') + num(S, 'Pause') || 1
        e0 += dt
        let e = e0 % tot, name: string, k: number, left: number
        if (e < num(S, 'Inhale')) { name = 'Breathe in'; k = e / num(S, 'Inhale'); left = num(S, 'Inhale') - e }
        else if ((e -= num(S, 'Inhale')) < num(S, 'Hold')) { name = 'Hold'; k = 1; left = num(S, 'Hold') - e }
        else if ((e -= num(S, 'Hold')) < num(S, 'Exhale')) { name = 'Breathe out'; k = 1 - e / num(S, 'Exhale'); left = num(S, 'Exhale') - e }
        else { e -= num(S, 'Exhale'); name = 'Rest'; k = 0; left = num(S, 'Pause') - e }
        const s = scaleOf(W, H), ease = 0.5 - 0.5 * Math.cos(Math.PI * k), r = (8 + 222 * ease) * s
        x.fillStyle = str(S, 'bg'); x.fillRect(0, 0, W, H)
        x.fillStyle = str(S, 'fg')
        x.globalAlpha = 0.3; x.beginPath(); x.arc(W / 2, H / 2, r * 1.2, 0, 7); x.fill()
        x.globalAlpha = 1; x.beginPath(); x.arc(W / 2, H / 2, r, 0, 7); x.fill()
        text = `${name}  ${Math.max(1, Math.ceil(left))}`
      },
      label: () => text,
    }
  },
}

const spin: Stim = {
  id: 'spin', name: 'Spin', group: 'WATCH', handlesDrag: true,
  options: [
    { kind: 'step', key: 'Rings', label: 'Rings', min: 1, max: 8 },
    { kind: 'step', key: 'Dots', label: 'Dots', min: 3, max: 16 },
    { kind: 'step', key: 'Speed', label: 'Speed', min: 1, max: 10 },
    { kind: 'step', key: 'Size', label: 'Size', min: 1, max: 10 },
    { kind: 'colors', key: 'pal', label: 'Dot colors', max: 8 },
    { kind: 'color', key: 'bg', label: 'Background' },
  ],
  defaults: { Rings: 4, Dots: 8, Speed: 4, Size: 5, pal: ['#a9cbd0', '#f2c46d', '#e59a8c', '#c7b8f0', '#9fd3a8'], bg: '#1e2a30' },
  make(x, W, H, o, tile) {
    // t runs the rings' own motion; rot is the turn you give it with a finger, vel keeps it going after a flick.
    let t = 0, rot = 0, vel = 0, zoom = 1, lastMove = 0
    const fingers = new Map<number, { x: number; y: number }>()
    const ang = (p: { x: number; y: number }) => Math.atan2(p.y - H / 2, p.x - W / 2)
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    const pair = () => {
      const [a, b] = [...fingers.values()]
      return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) }
    }
    const setZoom = (z: number) => { zoom = Math.min(4, Math.max(0.35, z)) }
    return {
      frame(dt) {
        const P = o(), pal = P.pal as string[]
        t += 0.24 * dt * num(P, 'Speed')
        if (!fingers.size) { rot += vel * dt; vel *= Math.exp(-0.6 * dt) }
        x.fillStyle = str(P, 'bg'); x.fillRect(0, 0, W, H)
        const z = num(P, 'Size') / 5 * scaleOf(W, H) * (tile ? 0.75 : 1) * zoom
        for (let r = 0; r < num(P, 'Rings'); r++) {
          const R = (40 + r * 45) * z, dir = r % 2 ? -1 : 1, n = num(P, 'Dots') + r * 2
          for (let i = 0; i < n; i++) {
            const a = rot + dir * t * (1 + r * 0.25) + (i * 2 * Math.PI) / n, pulse = 1 + 0.35 * Math.sin(t * 3 + i + r)
            x.fillStyle = pal[(i + r) % pal.length]
            x.globalAlpha = 0.85
            x.beginPath(); x.arc(W / 2 + R * Math.cos(a), H / 2 + R * Math.sin(a), (7 + r * 1.5) * z * pulse, 0, 7); x.fill()
          }
        }
        x.globalAlpha = 1
      },
      down(px, py, id) {
        fingers.set(id, { x: px, y: py })
        vel = 0; lastMove = performance.now()
      },
      move(px, py, id) {
        const was = fingers.get(id)
        if (!was) return
        const now = performance.now()
        if (fingers.size >= 2) {
          // two fingers: pinch to zoom, twist to turn
          const before = pair()
          fingers.set(id, { x: px, y: py })
          const after = pair()
          if (before.d > 10) setZoom(zoom * (after.d / before.d))
          rot += wrap(after.a - before.a)
          vel = 0
        } else {
          // one finger: turn it like a wheel; far from the middle so the center doesn't jump
          const p = { x: px, y: py }
          fingers.set(id, p)
          if (Math.hypot(px - W / 2, py - H / 2) < 20 || Math.hypot(was.x - W / 2, was.y - H / 2) < 20) return
          const da = wrap(ang(p) - ang(was)), dts = Math.max(0.008, (now - lastMove) / 1000)
          rot += da
          vel = Math.max(-25, Math.min(25, 0.6 * vel + 0.4 * (da / dts)))
        }
        lastMove = now
      },
      up(id) {
        fingers.delete(id)
        // a finger held still before letting go stops the spin instead of flinging it
        if (performance.now() - lastMove > 120) vel = 0
        if (fingers.size) vel = 0
      },
      wheel(dy) { setZoom(zoom * Math.exp(-dy * 0.002)) },
    }
  },
}

const fireflies: Stim = {
  id: 'fireflies', name: 'Fireflies', group: 'WATCH',
  options: [
    { kind: 'step', key: 'Amount', label: 'Amount', min: 3, max: 60 },
    { kind: 'color', key: 'fg', label: 'Fireflies' },
    { kind: 'color', key: 'bg', label: 'Background' },
  ],
  defaults: { Amount: 24, fg: '#F2E39A', bg: '#16242A' },
  make(x, W, H, o, tile) {
    let t = 0
    const s = scaleOf(W, H)
    const ff = [...Array(60)].map(() => ({ x: Math.random() * W, y: Math.random() * H, p: Math.random() * 6, dx: (Math.random() - 0.5) * 60 * s, dy: (Math.random() - 0.5) * 60 * s }))
    return {
      frame(dt) {
        const P = o()
        t += dt
        x.fillStyle = str(P, 'bg'); x.fillRect(0, 0, W, H)
        const n = tile ? 12 : num(P, 'Amount')
        ff.slice(0, n).forEach((p) => {
          p.x = (p.x + p.dx * dt + W) % W; p.y = (p.y + p.dy * dt + H) % H
          x.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(t + p.p))
          x.fillStyle = str(P, 'fg')
          x.shadowColor = str(P, 'fg'); x.shadowBlur = tile ? 0 : 12 * s
          x.beginPath(); x.arc(p.x, p.y, Math.max(2, 7 * s), 0, 7); x.fill()
        })
        x.shadowBlur = 0; x.globalAlpha = 1
      },
    }
  },
}

const bubbles: Stim = {
  id: 'bubbles', name: 'Bubbles', group: 'DO', handlesDrag: true,
  options: [
    { kind: 'step', key: 'Amount', label: 'Amount', min: 1, max: 30 },
    { kind: 'step', key: 'Speed', label: 'Speed', min: 1, max: 10 },
    { kind: 'step', key: 'Size', label: 'Size', min: 1, max: 10 },
    { kind: 'color', key: 'bg', label: 'Background' },
  ],
  defaults: { Amount: 10, Speed: 4, Size: 5, bg: '#2c4a55' },
  make(x, W, H, o, tile) {
    type B = { x: number; y: number; r: number; ph: number; hue: number }
    let B: B[] = [], pops: { x: number; y: number; r: number; a: number }[] = [], t = 0
    const s = scaleOf(W, H) * (tile ? 0.7 : 1)
    const add = (y?: number, at?: number, small?: boolean) => B.push({ x: at ?? W * 0.1 + Math.random() * W * 0.8, y: y ?? H + 60 * s, r: (small ? 12 + Math.random() * 22 : 25 + Math.random() * 35) * num(o(), 'Size') / 5 * s, ph: Math.random() * 6, hue: Math.random() * 360 })
    // Dragging a finger blows a trail of smaller bubbles; a tap still pops.
    const drag = new Map<number, { x: number; y: number }>()
    const BLOW = 34
    for (let i = 0; i < 6; i++) add(H * 0.25 + Math.random() * H * 0.75)
    const bubble = (b: B) => {
      const g = x.createRadialGradient(b.x, b.y, b.r * 0.6, b.x, b.y, b.r)
      g.addColorStop(0, 'rgba(255,255,255,0.03)')
      g.addColorStop(0.85, `hsla(${b.hue},80%,75%,0.18)`)
      g.addColorStop(1, `hsla(${b.hue + 60},90%,80%,0.55)`)
      x.fillStyle = g; x.beginPath(); x.arc(b.x, b.y, b.r, 0, 7); x.fill()
      x.lineWidth = 1.5; x.strokeStyle = `hsla(${b.hue + 120},90%,85%,0.6)`; x.stroke()
      x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.ellipse(b.x - b.r * 0.38, b.y - b.r * 0.4, b.r * 0.16, b.r * 0.09, -0.7, 0, 7); x.fill()
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(b.x + b.r * 0.35, b.y + b.r * 0.4, b.r * 0.06, 0, 7); x.fill()
    }
    return {
      frame(dt) {
        const P = o(), sp = num(P, 'Speed') / 4, k = dt * 60
        t += dt
        x.fillStyle = str(P, 'bg'); x.fillRect(0, 0, W, H)
        if (B.length < (tile ? 6 : num(P, 'Amount')) && Math.random() < 0.02 * sp * k) add()
        B.forEach((b) => { b.y -= 0.9 * sp * (60 / (b.r / s)) * s * k; b.x += Math.sin(t * 1.5 + b.ph) * 0.6 * s * k; b.hue = (b.hue + 0.3 * k) % 360; bubble(b) })
        B = B.filter((b) => b.y > -b.r * 2)
        if (B.length > 120) B = B.slice(B.length - 120)
        pops.forEach((p) => {
          x.strokeStyle = `rgba(255,255,255,${p.a})`; x.lineWidth = 2
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4, d = p.r * (1.6 - p.a * 0.6)
            x.beginPath(); x.moveTo(p.x + Math.cos(a) * d * 0.8, p.y + Math.sin(a) * d * 0.8); x.lineTo(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); x.stroke()
          }
          p.a -= 0.05 * k
        })
        pops = pops.filter((p) => p.a > 0)
      },
      down(px, py, id) {
        drag.set(id, { x: px, y: py })
        B = B.filter((b) => {
          if (Math.hypot(b.x - px, b.y - py) < b.r) { pops.push({ x: b.x, y: b.y, r: b.r, a: 1 }); navigator.vibrate?.(10); return false }
          return true
        })
      },
      move(px, py, id) {
        const d = drag.get(id)
        if (!d) return
        const gap = BLOW * s, dist = Math.hypot(px - d.x, py - d.y)
        if (dist < gap) return
        const n = Math.min(8, Math.floor(dist / gap))
        for (let i = 1; i <= n; i++) add(d.y + ((py - d.y) * i) / n + (Math.random() - 0.5) * 10 * s, d.x + ((px - d.x) * i) / n + (Math.random() - 0.5) * 10 * s, true)
        drag.set(id, { x: px, y: py })
      },
      up(id) { drag.delete(id) },
    }
  },
}

const ripples: Stim = {
  id: 'ripples', name: 'Ripples', group: 'DO', handlesDrag: true,
  options: [
    { kind: 'step', key: 'Speed', label: 'Speed', min: 1, max: 10 },
    { kind: 'color', key: 'fg', label: 'Ripples' },
    { kind: 'check', key: 'rainbow', label: 'Rainbow' },
    { kind: 'color', key: 'bg', label: 'Water' },
  ],
  defaults: { Speed: 4, fg: '#A9CBD0', rainbow: false, bg: '#1E3A44' },
  make(x, W, H, o) {
    let rip: { x: number; y: number; r: number; h: number }[] = [], since = 0, hue = Math.random() * 360
    const add = (px: number, py: number) => { rip.push({ x: px, y: py, r: 0, h: hue }); hue = (hue + 47) % 360 }
    const s = scaleOf(W, H), max = 440 * s
    // Dragging a finger leaves a trail of ripples, one every GAP pixels.
    const drag = new Map<number, { x: number; y: number }>()
    const GAP = 30
    return {
      frame(dt) {
        const P = o()
        since += dt
        if (since > 1.8) { since = 0; if (Math.random() < 0.6) add(Math.random() * W, Math.random() * H) }
        x.fillStyle = str(P, 'bg'); x.fillRect(0, 0, W, H)
        rip.forEach((r) => {
          r.r += 22 * num(P, 'Speed') * s * dt
          for (let k = 0; k < 3; k++) {
            const rr = r.r - k * 36 * s
            const al = Math.max(0, 1 - rr / max)
            if (rr > 0) { x.strokeStyle = P.rainbow ? `hsla(${(r.h + k * 75 + rr / s * 0.6) % 360},80%,68%,${al})` : hexA(str(P, 'fg'), al); x.lineWidth = Math.max(1.5, 3 * s); x.beginPath(); x.arc(r.x, r.y, rr, 0, 7); x.stroke() }
          }
        })
        rip = rip.filter((r) => r.r < max + 80 * s)
        if (rip.length > 90) rip = rip.slice(rip.length - 90)
      },
      down(px, py, id) { add(px, py); drag.set(id, { x: px, y: py }) },
      move(px, py, id) {
        const d = drag.get(id)
        if (!d) return
        const gap = GAP * s, dist = Math.hypot(px - d.x, py - d.y)
        if (dist < gap) return
        const n = Math.min(8, Math.floor(dist / gap))
        for (let i = 1; i <= n; i++) add(d.x + ((px - d.x) * i) / n, d.y + ((py - d.y) * i) / n)
        drag.set(id, { x: px, y: py })
      },
      up(id) { drag.delete(id) },
    }
  },
}

/** Figure eight, Spiral, Labyrinth: follow a glowing dot along a path; your finger leaves a fading line. Mirror: six-way drawing that fades. */
const tracingOpts: Opt[] = [
  { kind: 'step', key: 'Speed', label: 'Speed', min: 1, max: 20 },
  { kind: 'step', key: 'Size', label: 'Size', min: 4, max: 20 },
  { kind: 'color', key: 'dot', label: 'Dot' },
  { kind: 'color', key: 'path', label: 'Path' },
  { kind: 'color', key: 'line', label: 'Lines' },
  { kind: 'check', key: 'rainbow', label: 'Rainbow lines' },
  { kind: 'color', key: 'bg', label: 'Background' },
]
const tracingDefaults: Opts = { Speed: 6, Size: 10, dot: '#f2c46d', path: '#a9cbd0', line: '#ffffff', rainbow: true, bg: '#1e2a30' }

type Pt = { x: number; y: number; a: number; h: number }

function tracing(id: string, name: string, mode: 'eight' | 'spiral' | 'lab' | 'mirror'): Stim {
  return {
    id, name, group: 'DO', erasable: mode === 'mirror',
    options: mode === 'mirror'
      ? tracingOpts.filter((x) => x.key !== 'dot' && x.key !== 'path').map((x) => (x.key === 'Speed' ? { ...x, min: 0, minWord: 'Stay' } : x))
      : tracingOpts.filter((x) => x.key !== 'rainbow'),
    defaults: tracingDefaults,
    make(x, W, H, o, tile) {
      const CX = W / 2, CY = H / 2, base = scaleOf(W, H) * (tile ? 0.9 : 1)
      let ph = 0, t = 0, trail: Pt[] = [], mirror: { a: Pt; b: Pt; h: number; al: number }[] = [], last: Pt | null = null, auto = 0
      // Mirror only: two fingers turn (twist) and zoom (pinch) the whole drawing; a flick keeps it turning.
      // Mirror lines are kept in drawing space: around the middle, before the turn and zoom.
      let rot = 0, vel = 0, zoom = 1, lastTwist = 0
      const fingers = new Map<number, { x: number; y: number }>()
      const pair = () => {
        const [a, b] = [...fingers.values()]
        return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) }
      }
      const toDrawing = (px: number, py: number): Pt => {
        const dx = (px - CX) / zoom, dy = (py - CY) / zoom, c = Math.cos(-rot), sn = Math.sin(-rot)
        return { x: dx * c - dy * sn, y: dx * sn + dy * c, a: 1, h: (t * 40) % 360 }
      }
      const lab = (sc: number) => {
        const P: { x: number; y: number }[] = [], rings = [220, 180, 140, 100, 60].map((r) => r * sc)
        let a0 = Math.PI / 2, dir = 1
        P.push({ x: CX, y: CY + 270 * sc })
        rings.forEach((r) => {
          const span = 2 * Math.PI - 0.5
          for (let s = 0; s <= span; s += 0.03) { const a = a0 + dir * s; P.push({ x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }) }
          a0 += dir * span; dir = -dir
        })
        P.push({ x: CX, y: CY })
        const L = [0]
        for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y))
        return { P, L, T: L[L.length - 1] }
      }
      const labAt = (Lb: ReturnType<typeof lab>, u: number) => {
        const d = u * Lb.T
        let i = Lb.L.findIndex((v) => v >= d)
        if (i < 1) i = 1
        const k = (d - Lb.L[i - 1]) / (Lb.L[i] - Lb.L[i - 1] || 1)
        return { x: Lb.P[i - 1].x + (Lb.P[i].x - Lb.P[i - 1].x) * k, y: Lb.P[i - 1].y + (Lb.P[i].y - Lb.P[i - 1].y) * k }
      }
      let labCache: { sc: number; lb: ReturnType<typeof lab> } | null = null
      return {
        frame(dt) {
          const P = o(), sp = num(P, 'Speed') / 6, sc = (num(P, 'Size') / 10) * base, k = dt * 60
          t += dt; ph += dt * sp
          x.fillStyle = str(P, 'bg'); x.fillRect(0, 0, W, H)
          x.lineCap = 'round'; x.lineJoin = 'round'
          const pc = str(P, 'path'), dc = str(P, 'dot')
          const f8 = (s: number) => ({ x: CX + 170 * sc * Math.sin(s), y: CY + 260 * sc * Math.sin(s) * Math.cos(s) })
          const spi = (s: number) => { const r = (12 + s * 14) * sc; return { x: CX + r * Math.cos(s), y: CY + r * Math.sin(s) } }
          const guide = (fn: (s: number) => { x: number; y: number }, a: number, b: number) => {
            x.strokeStyle = hexA(pc, 0.25); x.lineWidth = 40 * sc; x.beginPath()
            for (let s = a; s <= b; s += 0.02) { const q = fn(s); if (s === a) x.moveTo(q.x, q.y); else x.lineTo(q.x, q.y) }
            x.stroke()
          }
          const dot = (q: { x: number; y: number }) => {
            x.fillStyle = dc; x.shadowColor = dc; x.shadowBlur = 30 * sc
            x.beginPath(); x.arc(q.x, q.y, 15 * sc, 0, 7); x.fill(); x.shadowBlur = 0
          }
          if (mode === 'eight') { guide(f8, 0, 6.3); dot(f8((ph * 0.5) % 6.283)) }
          else if (mode === 'spiral') { guide(spi, 0, 17); dot(spi(8.5 + 8.5 * Math.sin(ph * 0.25))) }
          else if (mode === 'lab') {
            if (!labCache || labCache.sc !== sc) labCache = { sc, lb: lab(sc) }
            const Lb = labCache.lb
            x.strokeStyle = hexA(pc, 0.25); x.lineWidth = 30 * sc; x.beginPath()
            Lb.P.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)))
            x.stroke()
            dot(labAt(Lb, 0.5 - 0.5 * Math.cos(ph * 0.06)))
          }
          if (mode !== 'mirror') {
            trail.forEach((p) => (p.a -= 0.008 * k))
            trail = trail.filter((p) => p.a > 0)
            x.lineWidth = 8 * sc
            for (let i = 1; i < trail.length; i++) {
              const a = trail[i - 1], b = trail[i]
              if (Math.hypot(a.x - b.x, a.y - b.y) > 60 * base) continue
              x.strokeStyle = hexA(str(P, 'line'), b.a * 0.7); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke()
            }
          } else {
            if (tile) {
              // a tile draws by itself so it's already moving
              auto += dt
              const p: Pt = { x: 60 * base * Math.cos(auto * 1.3), y: 40 * base * Math.sin(auto * 2.1), a: 1, h: (t * 40) % 360 }
              if (last) mirror.push({ a: last, b: p, h: p.h, al: 1 })
              last = p
            }
            if (fingers.size < 2) { rot += vel * dt; vel *= Math.exp(-0.5 * dt) }
            // Speed 0 = lines stay (a tile always fades so it doesn't fill up)
            const fade = tile ? Math.max(sp, 1 / 6) : sp
            // Same-colored lines go in one path so a drawing that stays doesn't slow the phone down.
            const groups = new Map<string, typeof mirror>()
            mirror.forEach((m) => {
              m.al -= 0.005 * fade * k
              if (m.al <= 0) return
              const al = Math.ceil(m.al * 20) / 20
              const c = P.rainbow ? `hsla(${Math.round(m.h / 10) * 10},75%,70%,${al})` : hexA(str(P, 'line'), al)
              const g = groups.get(c)
              if (g) g.push(m); else groups.set(c, [m])
            })
            x.save(); x.translate(CX, CY); x.rotate(rot); x.scale(zoom, zoom)
            x.lineWidth = 6 * sc; x.shadowBlur = tile ? 0 : 12
            groups.forEach((segs, c) => {
              x.strokeStyle = c; x.shadowColor = c
              for (let j = 0; j < 6; j++) {
                x.save(); x.rotate((j * Math.PI) / 3)
                for (const sg of [1, -1]) {
                  x.save(); x.scale(1, sg); x.beginPath()
                  segs.forEach((m) => { x.moveTo(m.a.x, m.a.y); x.lineTo(m.b.x, m.b.y) })
                  x.stroke(); x.restore()
                }
                x.restore()
              }
            })
            x.shadowBlur = 0; x.restore()
            mirror = mirror.filter((m) => m.al > 0)
          }
        },
        down(px, py, id) {
          if (mode !== 'mirror') { last = { x: px, y: py, a: 1, h: (t * 40) % 360 }; return }
          fingers.set(id, { x: px, y: py })
          if (fingers.size === 1) { last = toDrawing(px, py); vel = 0 }
          else { last = null; vel = 0; lastTwist = performance.now() } // a second finger stops drawing and starts turning
        },
        move(px, py, id) {
          if (mode === 'mirror' && fingers.size >= 2) {
            if (!fingers.has(id)) return
            const before = pair()
            fingers.set(id, { x: px, y: py })
            const after = pair(), now = performance.now()
            if (before.d > 10) zoom = Math.min(4, Math.max(0.35, zoom * (after.d / before.d)))
            const da = Math.atan2(Math.sin(after.a - before.a), Math.cos(after.a - before.a))
            rot += da
            vel = Math.max(-20, Math.min(20, 0.6 * vel + 0.4 * (da / Math.max(0.008, (now - lastTwist) / 1000))))
            lastTwist = now
            return
          }
          if (!last) return
          if (mode === 'mirror') {
            fingers.set(id, { x: px, y: py })
            const p = toDrawing(px, py)
            mirror.push({ a: last, b: p, h: p.h, al: 1 })
            last = p
          } else {
            const p: Pt = { x: px, y: py, a: 1, h: (t * 40) % 360 }
            trail.push(p)
            last = p
          }
        },
        up(id) {
          last = null
          if (mode !== 'mirror') return
          const twisting = fingers.size >= 2
          fingers.delete(id)
          // let go mid-twist: keep turning; held still first: stop
          if (twisting && performance.now() - lastTwist > 120) vel = 0
        },
        wheel(dy) { if (mode === 'mirror') zoom = Math.min(4, Math.max(0.35, zoom * Math.exp(-dy * 0.002))) },
        clear() { mirror = []; last = null; vel = 0 },
      }
    },
  }
}

export const STIMS: Stim[] = [
  breathe, spin, fireflies,
  bubbles, ripples, drops,
  tracing('eight', 'Figure eight', 'eight'), tracing('spiral', 'Spiral', 'spiral'), tracing('labyrinth', 'Labyrinth', 'lab'), tracing('mirror', 'Mirror', 'mirror'),
]
