/**
 * Raindrops: tap the staff to drop a note. The playhead sweeps left to right once a loop (6 seconds to start),
 * and every drop plays each time it passes, so taps layer into a little tune. Up and down is the pitch, on a treble
 * staff from middle C to high C; across is when in the loop it plays. Tap a drop again to take it away.
 * The colored circles along the bottom choose the instrument for the next drops.
 * The sounds are made here (no recordings), through a soft room echo.
 */
import { audioCtx } from './sound'
import type { Opts, Stim } from './stims'

/** Treble clef outline from the Gonville music font (Simon Tatham), as packaged in VexFlow (MIT). y points up; 0 is the G line. */
const CLEF = 'm 521 1558 b 524 1558 522 1558 523 1558 b 579 1515 537 1558 556 1543 b 718 1118 662 1415 718 1254 b 717 1089 718 1108 718 1098 b 505 667 707 930 639 793 b 470 633 493 655 477 640 l 456 620 l 483 495 b 510 369 498 426 510 369 b 510 369 510 369 510 369 b 519 370 511 369 514 370 b 558 372 525 371 542 372 b 590 371 572 372 585 371 b 897 45 760 350 885 217 b 898 22 897 38 898 30 b 666 -316 898 -120 805 -256 b 657 -320 661 -318 657 -320 b 675 -403 657 -320 665 -357 b 695 -500 685 -448 694 -491 b 704 -596 701 -534 704 -566 b 642 -796 704 -677 683 -744 b 407 -909 582 -871 495 -909 b 176 -804 323 -909 238 -874 b 137 -704 150 -774 137 -739 b 168 -612 137 -672 147 -640 b 291 -550 198 -571 245 -550 b 405 -604 333 -550 376 -568 b 437 -694 427 -632 437 -663 b 305 -834 437 -764 384 -831 l 294 -835 l 298 -836 b 405 -861 330 -853 367 -861 b 539 -823 453 -861 501 -848 b 655 -596 617 -774 655 -699 b 644 -490 655 -564 651 -528 b 611 -336 640 -471 611 -336 b 611 -336 611 -336 611 -336 b 598 -339 610 -336 605 -337 b 536 -349 579 -343 558 -347 b 498 -350 529 -350 514 -350 b 449 -349 478 -350 457 -350 b 0 149 189 -320 0 -110 b 102 460 0 264 33 364 b 342 742 175 562 250 650 l 374 774 l 360 839 b 342 922 352 874 344 912 b 321 1024 329 983 323 1013 b 312 1124 315 1057 312 1091 b 477 1523 312 1275 371 1420 b 521 1558 501 1546 513 1556 z m 591 1349 b 574 1351 586 1350 580 1351 b 471 1297 542 1351 506 1332 b 376 1044 410 1236 376 1145 b 383 967 376 1019 378 993 b 415 814 385 956 414 814 b 415 814 415 814 415 814 b 460 860 416 814 450 848 b 644 1242 578 991 644 1132 b 639 1295 644 1261 643 1278 b 591 1349 632 1327 618 1342 z m 418 565 b 415 577 417 571 416 577 b 290 431 412 577 327 479 b 160 220 210 331 182 284 b 135 74 143 172 135 122 b 209 -162 135 -11 160 -94 b 495 -314 278 -259 385 -314 b 550 -310 514 -314 532 -313 b 602 -296 570 -306 602 -298 b 574 -164 602 -295 590 -236 b 522 81 559 -92 535 18 b 497 196 508 144 497 196 b 497 196 497 196 497 196 b 457 179 493 196 469 186 b 358 16 391 144 358 79 b 438 -128 358 -40 384 -95 b 455 -151 449 -135 455 -143 b 448 -165 455 -156 452 -160 b 434 -172 444 -169 440 -172 b 401 -159 427 -172 417 -168 b 256 82 305 -110 256 -15 b 386 322 256 172 299 264 b 462 358 408 337 453 358 b 462 359 462 358 462 358 b 462 360 462 359 462 359 b 418 565 462 362 422 547 z m 581 203 b 558 204 576 204 565 204 l 545 204 l 546 202 b 589 -1 546 201 565 109 b 634 -214 613 -112 633 -208 b 642 -251 636 -220 639 -237 l 648 -277 l 651 -275 b 776 -137 710 -241 752 -195 b 795 -42 789 -106 795 -73 b 581 203 795 78 707 188 z'

let clefPath: Path2D | null = null
/** The clef as a Path2D in its own units (y flipped so it points down), built once. */
function clef() {
  if (clefPath) return clefPath
  const p = new Path2D(), n = CLEF.split(' ')
  for (let i = 0; i < n.length;) {
    const c = n[i++], v = () => Number(n[i++])
    if (c === 'm') p.moveTo(v(), -v())
    else if (c === 'l') p.lineTo(v(), -v())
    else if (c === 'b') { const x = v(), y = -v(), x1 = v(), y1 = -v(), x2 = v(), y2 = -v(); p.bezierCurveTo(x1, y1, x2, y2, x, y) }
    else if (c === 'z') p.closePath()
  }
  return (clefPath = p)
}
/** One staff space in the clef's units, so the clef stands about seven spaces tall. */
const CLEF_SPACE = 380
/** The clef's width in its own units. */
const CLEF_W = 900

export interface Instrument { id: string; name: string; color: string }
export const INSTRUMENTS: Instrument[] = [
  { id: 'drop', name: 'Drop', color: '#7FC8F8' },
  { id: 'bell', name: 'Bell', color: '#F2C46D' },
  { id: 'wood', name: 'Marimba', color: '#E59A8C' },
  { id: 'harp', name: 'Harp', color: '#9FD3A8' },
  { id: 'soft', name: 'Flute', color: '#C7B8F0' },
]

/** Steps on the staff, 0 = middle C (one ledger line below) up to 14 = high C (two above). */
export const STEPS = 15
const LETTERS = 'CDEFGAB'
export const letterOf = (step: number) => LETTERS[step % 7]
/** Pitch of a step in Hz (C major: the white keys). */
export const freqOf = (step: number) => {
  const midi = 60 + Math.floor(step / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][step % 7]
  return 440 * 2 ** ((midi - 69) / 12)
}
/** In the five-note scale (C D E G A), F and B are left out, so any mix of drops sounds good together. */
export const inFive = (step: number) => step % 7 !== 3 && step % 7 !== 6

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

interface Drop { ph: number; step: number; inst: number; lit: number; born: number }

/** A raindrop shape, round at the bottom with a point on top, centered on its line or space. */
function drop(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath()
  x.moveTo(cx, cy - r * 1.9)
  x.bezierCurveTo(cx + r * 0.35, cy - r * 1.25, cx + r, cy - r * 0.75, cx + r, cy)
  x.arc(cx, cy, r, 0, Math.PI)
  x.bezierCurveTo(cx - r, cy - r * 0.75, cx - r * 0.35, cy - r * 1.25, cx, cy - r * 1.9)
  x.fill()
}

const DEMO: [number, number, number][] = [[0.05, 4, 0], [0.2, 7, 1], [0.38, 9, 3], [0.52, 6, 0], [0.7, 11, 4], [0.86, 2, 2]]

export const drops: Stim = {
  id: 'drops', name: 'Raindrops', group: 'DO',
  options: [
    { kind: 'step', key: 'Loop', label: 'Loop', min: 2, max: 16, unit: 's' },
    { kind: 'step', key: 'Volume', label: 'Volume', min: 1, max: 10 },
    { kind: 'check', key: 'names', label: 'Note names' },
    { kind: 'check', key: 'five', label: 'Five-note scale' },
    { kind: 'swatches', key: 'bg', label: 'Background', choices: ['#1B2A38', '#16242A', '#000000', '#2C4A55', '#4E7A80', '#F1F0EC'] },
    { kind: 'swatches', key: 'fg', label: 'Staff', choices: ['#A9CBD0', '#FFFFFF', '#F2C46D', '#C7B8F0', '#56705F', '#1E2A30'] },
  ],
  defaults: { Loop: 6, Volume: 6, names: true, five: false, bg: '#1B2A38', fg: '#A9CBD0' },
  make(x, W, H, o, tile) {
    const u = tile ? Math.min(W / 180, H / 128) : Math.min(W / 390, H / 700)
    let pos = 0, inst = 0, t = 0, v: Voices | null = null
    let list: Drop[] = tile ? DEMO.map(([ph, step, i]) => ({ ph, step, inst: i, lit: 0, born: -9 })) : []
    const splash: { x: number; y: number; c: string; a: number }[] = []

    // where things go
    const pickY = H - (tile ? 0 : 150 * u)
    const top = tile ? 8 * u : 80 * u, bottom = tile ? H - 8 * u : pickY - 44 * u
    const half = Math.min((bottom - top) / (STEPS + 1), 22 * u)
    const mid = (top + bottom) / 2                    // B line (step 6) sits a bit below middle
    const yOf = (step: number) => mid + (7 - step) * half
    const cs = (2 * half) / CLEF_SPACE
    const xL = (tile ? 6 : 10) * u + CLEF_W * cs + (tile ? 10 : 20) * u, xR = W - (tile ? 10 : 34) * u
    const xOf = (ph: number) => xL + ph * (xR - xL)
    const R = half * 0.82
    const picks = INSTRUMENTS.length + 1, gap = Math.min(64 * u, (W - 20 * u) / picks)
    const pickX = (i: number) => W / 2 + (i - (picks - 1) / 2) * gap
    const PR = Math.min(22 * u, gap * 0.36)

    const sound = () => {
      const a = audioCtx()
      if (!v || v.a !== a) v = voices(a)
      v.out.gain.value = (num(o(), 'Volume') / 10) ** 1.5
      return v
    }
    const hear = (d: Drop, at?: number) => {
      if (tile) return
      const s = sound()
      note(s, INSTRUMENTS[d.inst].id, freqOf(d.step), at ?? s.a.currentTime + 0.01)
    }

    return {
      frame(dt) {
        const P = o(), L = num(P, 'Loop') || 6, fg = String(P.fg), bg = String(P.bg)
        t += dt
        const p0 = pos, p1 = pos + dt / L
        pos = p1
        // sound: schedule notes a tenth of a second ahead so they land on time
        if (!tile && v && list.length) {
          const la = 0.1 / L, now = v.a.currentTime
          for (const d of list) for (let k = Math.floor(p0 + la); k <= Math.floor(p1 + la); k++) {
            const at = k + d.ph
            if (at > p0 + la && at <= p1 + la) hear(d, now + (at - p1) * L)
          }
        }
        // light up drops as the playhead reaches them
        for (const d of list) {
          for (let k = Math.floor(p0); k <= Math.floor(p1); k++) if (k + d.ph > p0 && k + d.ph <= p1) d.lit = 1
          d.lit = Math.max(0, d.lit - dt * 1.4)
        }

        x.fillStyle = bg; x.fillRect(0, 0, W, H)
        const five = !!P.five
        // staff lines, plus faint ledger lines for middle C and above the staff
        x.strokeStyle = fg; x.lineCap = 'round'
        for (let s = 2; s <= 10; s += 2) { x.globalAlpha = 0.75; x.lineWidth = Math.max(1, 1.6 * u); x.beginPath(); x.moveTo(8 * u, yOf(s)); x.lineTo(xR + 10 * u, yOf(s)); x.stroke() }
        x.globalAlpha = 0.22; x.setLineDash([3 * u, 7 * u])
        for (const s of [0, 12, 14]) { x.beginPath(); x.moveTo(xL - 6 * u, yOf(s)); x.lineTo(xR + 10 * u, yOf(s)); x.stroke() }
        x.setLineDash([])
        // rows left out of the five-note scale are shaded
        if (five) {
          x.fillStyle = fg; x.globalAlpha = 0.07
          for (let s = 0; s < STEPS; s++) if (!inFive(s)) x.fillRect(xL - 6 * u, yOf(s) - half / 2, xR - xL + 16 * u, half)
        }
        // clef
        x.globalAlpha = 0.9; x.fillStyle = fg
        x.save(); x.translate((tile ? 6 : 10) * u, yOf(4)); x.scale(cs, cs); x.fill(clef()); x.restore()
        // note names down the right edge (C's a bit brighter, to find the octaves)
        if (P.names && !tile) {
          x.font = `700 ${Math.min(13 * u, half * 0.95)}px 'Baloo 2', system-ui, sans-serif`
          x.textAlign = 'center'; x.textBaseline = 'middle'
          for (let s = 0; s < STEPS; s++) {
            x.globalAlpha = five && !inFive(s) ? 0.15 : s % 7 === 0 ? 0.9 : 0.5
            x.fillText(letterOf(s), W - 14 * u, yOf(s) + 0.5 * u)
          }
        }
        // playhead
        const hx = xOf(pos % 1)
        const grad = x.createLinearGradient(hx - 30 * u, 0, hx, 0)
        grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(1, 'rgba(255,255,255,0.10)')
        x.globalAlpha = 1; x.fillStyle = grad
        x.fillRect(hx - 30 * u, yOf(14) - half, 30 * u, yOf(0) - yOf(14) + 2 * half)
        x.fillStyle = fg; x.globalAlpha = 0.5
        x.fillRect(hx - u, yOf(14) - half, 2 * u, yOf(0) - yOf(14) + 2 * half)
        // drops
        for (const d of list) {
          const c = INSTRUMENTS[d.inst].color, cx = xOf(d.ph), cy = yOf(d.step)
          const grow = Math.min(1, (t - d.born) / 0.18)
          if (d.step === 0 || d.step >= 12) {
            x.strokeStyle = fg; x.globalAlpha = 0.75; x.lineWidth = Math.max(1, 1.6 * u)
            for (const s of [0, 12, 14]) if (s === 0 ? d.step === 0 : s <= d.step) { x.beginPath(); x.moveTo(cx - R * 1.7, yOf(s)); x.lineTo(cx + R * 1.7, yOf(s)); x.stroke() }
          }
          if (d.lit > 0) {
            x.strokeStyle = c; x.globalAlpha = d.lit * 0.8; x.lineWidth = 2 * u
            x.beginPath(); x.ellipse(cx, cy, R * (1 + (1 - d.lit) * 2.2), R * (0.5 + (1 - d.lit) * 1.1), 0, 0, 7); x.stroke()
          }
          x.globalAlpha = 1; x.fillStyle = c
          x.shadowColor = c; x.shadowBlur = tile ? 0 : (6 + 18 * d.lit) * u
          drop(x, cx, cy, R * grow * (1 + 0.15 * d.lit))
          x.shadowBlur = 0
          x.fillStyle = 'rgba(255,255,255,0.55)'
          x.beginPath(); x.ellipse(cx - R * 0.35, cy - R * 0.2, R * 0.16 * grow, R * 0.26 * grow, -0.4, 0, 7); x.fill()
        }
        // little splashes where a drop was taken away
        for (const sp of splash) {
          x.strokeStyle = sp.c; x.globalAlpha = sp.a; x.lineWidth = 2 * u
          for (let i = 0; i < 6; i++) {
            const an = -Math.PI / 2 + (i - 2.5) * 0.45, d0 = R * (1.8 - sp.a), d1 = d0 + R * 0.6
            x.beginPath(); x.moveTo(sp.x + Math.cos(an) * d0, sp.y + Math.sin(an) * d0); x.lineTo(sp.x + Math.cos(an) * d1, sp.y + Math.sin(an) * d1); x.stroke()
          }
          sp.a -= dt * 2.5
        }
        while (splash.length && splash[0].a <= 0) splash.shift()
        // instrument circles, then Clear
        if (!tile) {
          x.font = `700 ${13 * u}px 'Baloo 2', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top'
          INSTRUMENTS.forEach((ins, i) => {
            const cx = pickX(i)
            x.globalAlpha = 1; x.fillStyle = ins.color
            x.beginPath(); x.arc(cx, pickY, PR * (i === inst ? 1.1 : 0.9), 0, 7); x.fill()
            if (i === inst) { x.strokeStyle = fg; x.lineWidth = 3 * u; x.beginPath(); x.arc(cx, pickY, PR * 1.1 + 5 * u, 0, 7); x.stroke() }
            x.fillStyle = fg; x.globalAlpha = i === inst ? 1 : 0.65
            x.fillText(ins.name, cx, pickY + PR + 9 * u)
          })
          const cx = pickX(INSTRUMENTS.length)
          x.globalAlpha = list.length ? 0.8 : 0.3; x.strokeStyle = fg; x.lineWidth = 2 * u; x.setLineDash([4 * u, 4 * u])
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
            if (i < INSTRUMENTS.length) { inst = i; navigator.vibrate?.(8); hear({ ph: 0, step: 7, inst: i, lit: 0, born: 0 }) }
            else { list.forEach((d) => splash.push({ x: xOf(d.ph), y: yOf(d.step), c: INSTRUMENTS[d.inst].color, a: 1 })); list = [] }
            return
          }
          return
        }
        // tapping a drop takes it away
        const hit = list.findIndex((d) => Math.hypot(xOf(d.ph) - px, yOf(d.step) - py) < R * 1.6)
        if (hit >= 0) {
          const d = list[hit]
          splash.push({ x: xOf(d.ph), y: yOf(d.step), c: INSTRUMENTS[d.inst].color, a: 1 })
          list.splice(hit, 1)
          return
        }
        // anywhere else on the staff adds one, on the nearest line or space
        if (px < xL - 20 * u || px > xR + 20 * u) return
        let step = Math.round(7 - (py - mid) / half)
        if (step < -1 || step > STEPS) return
        step = Math.max(0, Math.min(STEPS - 1, step))
        if (o().five && !inFive(step)) step += py < yOf(step) ? 1 : -1
        const d: Drop = { ph: Math.max(0, Math.min(0.999, (px - xL) / (xR - xL))), step, inst, lit: 1, born: t }
        list.push(d)
        hear(d)
        navigator.vibrate?.(8)
      },
    }
  },
}

const num = (o: Opts, k: string) => Number(o[k])
