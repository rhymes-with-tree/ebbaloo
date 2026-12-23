import { useState } from 'preact/hooks'
import { SHAPES, type ShapeId } from './body'
import { Cluster, Honey, STRIPE_SHADES, Tabs, deep, sentence, tint, type Circle } from './circles'
import { blocks, type Item } from './data'
import { PLACE_NAMES, isBodyGroup, scanPlaces, type ScanPlace } from './scanBody'
import { SECTIONS } from './theme'

const COLOR = SECTIONS.scan.color
const OPEN = 'tracker-scan-open'

/** The body, front only: each shape is one place. */
function ScanFigure({ at, onPlace }: { at: ScanPlace | null; onPlace: (p: ShapeId) => void }) {
  return (
    <svg class="body-fig" viewBox="-4 -4 208 448" role="group" aria-label="Body">
      {SHAPES.map(([shape, d]) => (
        <path key={shape} d={d} class={shape === at ? 'on' : ''} role="button" tabIndex={0} aria-label={PLACE_NAMES[shape]} aria-pressed={shape === at}
          onClick={() => onPlace(shape)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPlace(shape) } }} />
      ))}
    </svg>
  )
}

/**
 * In my body (Stellyn picked A + C, 2026-12-23): the whole body first. Tapping a part (or All over) puts the body
 * small in the corner and that part's Scan items come out round it. Tapping the middle circle goes back.
 */
function ScanBody({ items, circle }: { items: Item[]; circle: (x: Item) => Circle }) {
  const [at, setAt] = useState<ScanPlace | null>(null)
  const all = <button class={`body-all${at === 'all' ? ' on' : ''}`} aria-pressed={at === 'all'} onClick={() => setAt('all')}>All over</button>
  if (!at) return (
    <div class="body body-whole scan-body">
      <ScanFigure at={null} onPlace={setAt} />
      {all}
    </div>
  )
  const here = items.filter((x) => scanPlaces(x.name).includes(at))
  return (
    <div class="body scan-body">
      <div class="body-top">
        <div class="body-small"><ScanFigure at={at === 'all' ? null : at} onPlace={setAt} /></div>
        <div class="body-side">{all}</div>
      </div>
      <div class="body-wheel-wrap">
        <Cluster label={PLACE_NAMES[at]} mid={{ text: PLACE_NAMES[at], bg: deep(COLOR), dark: true, tap: () => setAt(null) }} circles={here.map(circle)} />
      </div>
    </div>
  )
}

/**
 * Scan as circles: a tab for each group. Environment's items pack as circles, a shade for each stripe;
 * In my body is the body to tap. Tap opens an item's page, or picks it while logging (picked ones go dark with a ring).
 */
export function ScanCircles({ items, groups, picked, logging, onTap }: {
  items: Item[]; groups: string[]; picked: string[]; logging: boolean; onTap: (x: Item) => void
}) {
  const shown = groups.filter((g) => items.some((x) => x.group === g))
  const [open, setOpenRaw] = useState(() => {
    const saved = localStorage.getItem(OPEN)
    return saved && shown.includes(saved) ? saved : shown[0] ?? ''
  })
  const setOpen = (g: string) => { setOpenRaw(g); localStorage.setItem(OPEN, g) }
  const group = shown.includes(open) ? open : shown[0]
  if (!group) return null
  const mine = items.filter((x) => x.group === group)
  const circle = (x: Item, shade = 44): Circle => ({ text: x.name, bg: tint(COLOR, shade), on: logging && picked.includes(x.id), tap: () => onTap(x) })
  return (
    <div class="circles-page" style={`--c:${COLOR}`}>
      {shown.length > 1 && <Tabs label="Scan groups" open={group} onOpen={setOpen} tabs={shown.map((g) => ({ id: g, name: sentence(g), color: COLOR }))} />}
      {isBodyGroup(group)
        ? <ScanBody items={mine} circle={(x) => circle(x)} />
        : <Honey label={sentence(group)} circles={blocks(mine).flatMap((b, i) => b.items.map((x) => circle(x, STRIPE_SHADES[i % 3] + 10)))} />}
    </div>
  )
}
