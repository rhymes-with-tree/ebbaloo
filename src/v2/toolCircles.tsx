import { useState } from 'preact/hooks'
import { Cluster, SHADES, STRIPE_SHADES, deep, sentence, tint, type Circle } from './circles'
import { blocks, type Item } from './data'
import { Hold } from './ui'
import { SECTIONS } from './theme'

const COLOR = SECTIONS.tools.color

/**
 * A pattern's (or feeling's) tools as circles (Stellyn picked A + C, 2026-12-23): the kinds of help (Less light, Rest...)
 * sit round the pattern. Tapping a kind puts the pattern small in the corner and that kind's tools come out round it,
 * with the other kinds in a small row to hop between. Tapping a tool opens it.
 */
export function ToolCircles({ name, color, grouped, onTool }: {
  name: string; color: string; grouped: [string, Item[]][]; onTool: (x: Item) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  // With only one kind there's nothing to choose: its tools show straight away.
  const only = grouped.length === 1 ? grouped[0][0] : null
  const group = only ?? (open && grouped.some(([g]) => g === open) ? open : null)
  if (!group) return (
    <div class="circles-page" style={`--c:${COLOR}`}>
      <Cluster label={`For ${name}`} mid={{ text: name, bg: color, dark: true, tap: () => {} }}
        circles={grouped.map(([g], i): Circle => ({ text: sentence(g), bg: tint(COLOR, SHADES[i % SHADES.length]), tap: () => setOpen(g) }))} />
    </div>
  )
  const xs = grouped.find(([g]) => g === group)![1]
  const others = grouped.filter(([g]) => g !== group)
  return (
    <div class="circles-page tool-circles" style={`--c:${COLOR}`}>
      {!only && <Hold text={name} class="mini-round corner" style={`background:${color}`} onTap={() => setOpen(null)}>{name}</Hold>}
      <Cluster label={sentence(group)} mid={{ text: sentence(group), bg: deep(COLOR), dark: true, tap: () => setOpen(null) }}
        circles={blocks(xs).flatMap((b, i) => b.items.map((x): Circle => ({ text: x.name, bg: tint(COLOR, STRIPE_SHADES[i % 3] + 10), tap: () => onTool(x) })))} />
      {others.length > 0 && <>
        <div class="mini-label">Other kinds</div>
        <div class="mini-row">
          {others.map(([g]) => <Hold key={g} text={sentence(g)} class="mini-round" style={`background:${tint(COLOR, SHADES[grouped.findIndex(([x]) => x === g) % SHADES.length])}`} onTap={() => setOpen(g)}>{sentence(g)}</Hold>)}
        </div>
      </>}
    </div>
  )
}
