import { Hold } from './ui'

/**
 * Round words, like Word Help and the Feelings Wheel. Places are in a square this wide, scaled to the screen.
 * Used by Word Help, the Log's pickers, Scan and the tools for a pattern.
 */
export const BOX = 346

export const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, #fff)`
export const deep = (c: string) => `color-mix(in srgb, ${c} 74%, #000)`
/** Shades for groups round a ring, all from the one section color. */
export const SHADES = [62, 44, 78, 52, 70, 38, 58, 84]
/** Shades for a group's stripes (subgroups), light to darker. */
export const STRIPE_SHADES = [30, 50, 68]

export interface Round { text: string; x: number; y: number; r: number; size: number; bg: string; dark?: boolean; on?: boolean; tap: () => void; h?: number
  /** How many words are inside this one: shown as small dots under the word (up to six). */
  dots?: number
  /** What fills the screen on press and hold, when it's more than the word on the circle. */
  say?: string }
/** A circle before it has a place. */
export type Circle = Omit<Round, 'x' | 'y' | 'r' | 'size'>

/**
 * One round word, level and easy to read; long words get smaller letters so they stay inside. Tap does tap, hold shows it big.
 * on: chosen, so it goes dark with a ring round it.
 */
export function RoundWord({ text, x, y, r, size, bg, dark, on, tap, h = BOX, dots, say }: Round) {
  // Fit the longest word, and keep a phrase to about two lines.
  const fs = Math.min(size, (2 * r * 0.84) / (run(text) * 0.56))
  const pc = (v: number) => `${((v / BOX) * 100).toFixed(2)}%`
  return (
    <Hold text={say ?? text} class={`fw-circle round-word${on ? ' picked' : ''}`} pressed={on} onTap={tap}
      style={`left:${pc(x - r)};top:${((y - r) / h * 100).toFixed(2)}%;width:${pc(2 * r)};height:${((2 * r) / h * 100).toFixed(2)}%;font-size:${((fs / BOX) * 100).toFixed(2)}cqw;background:${on ? deep('var(--c)') : bg};color:${dark || on ? '#fff' : '#2c211d'}`}>
      {text}{!!dots && <span class="rw-dots" aria-label={`${dots} inside`}>{Array.from({ length: Math.min(dots, 6) }, (_, i) => <i key={i} />)}</span>}
    </Hold>
  )
}

/** Places for circles packed like a honeycomb, three then two, as many rows as it takes. */
export function honeySlots(n: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let row = 0; out.length < n; row++) {
    const xs = row % 2 ? [116.5, 229.5] : [60, 173, 286]
    for (const x of xs) if (out.length < n) out.push({ x, y: 58 + row * 98 })
  }
  return out
}

/** The longest run of letters a circle has to fit on one line: its longest word, or about half of a phrase. */
const run = (text: string) => Math.max(...text.split(/\s+/).map((w) => w.length), Math.ceil(text.length / 2))
/** Whether a phrase's letters would be under about 14 px in a honeycomb circle on a phone. */
export const tooLong = (text: string) => run(text) > 11

/** Circles packed together, in a box as tall as they need. */
export function Honey({ circles: all, label, pills }: { circles: Circle[]; label: string; /** Puts phrases too long to read in a circle on wide buttons under the circles. */ pills?: boolean }) {
  const long = pills ? all.filter((c) => !c.dark && tooLong(c.text)) : []
  const circles = all.filter((c) => !long.includes(c))
  const at = honeySlots(circles.length)
  const h = at.length ? at[at.length - 1].y + 58 : 0
  return <>
    {circles.length > 0 && <div class="wheel honey" role="group" aria-label={label}>
      <div class="fw-box" style={`aspect-ratio:${BOX}/${h}`}>
        {circles.map((c, i) => <RoundWord key={c.text + i} {...c} x={at[i].x} y={at[i].y} h={h} r={54} size={c.dark ? 21 : 19} />)}
      </div>
    </div>}
    {long.length > 0 && <div class="word-pills" role="group" aria-label={label}>
      {long.map((c, i) => <Hold key={c.text + i} text={c.say ?? c.text} class="word-pill" onTap={c.tap} style={`background:${c.bg}`}>
        {c.text}{!!c.dots && <span class="rw-dots" aria-label={`${c.dots} inside`}>{Array.from({ length: Math.min(c.dots, 6) }, (_, j) => <i key={j} />)}</span>}
      </Hold>)}
    </div>}
  </>
}

/** The most circles that go round a middle one; more than this and they pack as a honeycomb instead. */
export const RING_MAX = 8

/**
 * A middle circle with others round it, like the Feelings Wheel. With more than fit round it, the middle one
 * comes first and the rest pack after it as a honeycomb.
 */
export function Cluster({ mid, circles, label }: { mid: Circle; circles: Circle[]; label: string }) {
  if (circles.length > RING_MAX) return <Honey label={label} circles={[{ ...mid, dark: true }, ...circles]} />
  const n = circles.length
  const d = n <= 6 ? 116 : 128, rad = n <= 5 ? 52 : n <= 7 ? 46 : 42
  return (
    <div class="wheel" role="group" aria-label={label}>
      <div class="fw-box">
        <RoundWord key={`mid:${mid.text}`} {...mid} dark x={BOX / 2} y={BOX / 2} r={n ? 58 : 70} size={22} />
        {circles.map((c, i) => {
          const a = (i / n) * 2 * Math.PI - Math.PI / 2
          return <RoundWord key={c.text + i} {...c} x={BOX / 2 + d * Math.cos(a)} y={BOX / 2 + d * Math.sin(a)} r={rad} size={18} />
        })}
      </div>
    </div>
  )
}

/** Tabs that wrap to a second row on a phone, the same as Word Help's. */
export function Tabs<T extends string>({ tabs, open, onOpen, label }: { tabs: { id: T; name: string; color: string }[]; open: T; onOpen: (id: T) => void; label: string }) {
  return (
    <div class="word-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === open} class={`word-tab${t.id === open ? ' on' : ''}`} style={`--d:${t.color}`} onClick={() => onOpen(t.id)}>{t.name}</button>
      ))}
    </div>
  )
}

/** "WHAT I TOOK IN" as "What I took in". */
export const sentence = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bi\b/g, 'I')
