import { SENSE_LABEL, SENSE_NAMES, SENSE_REAL, levelSet, type Sensory } from './extras'
import type { Ctx } from './pages'
import { useShare } from './share'
import { Bar, FootBtn, Page } from './ui'

/** One sense's line: how sensitive (0 to 4, left out until it's picked), and what it avoids and seeks. */
export interface ProfileRow { name: string; real?: string; level?: number; avoid: string[]; seek: string[] }

/** Every sense, whether or not anything's listed, so the levels are all there. */
export const profileRows = (s: Sensory): ProfileRow[] => SENSE_NAMES.map((n) => {
  const of = (side: 'avoid' | 'seek') => s.items.filter((x) => x.sense === n && x.side === side).map((x) => x.name)
  return { name: SENSE_LABEL[n], real: SENSE_REAL[n], ...(levelSet(s, n) ? { level: s.levels[n] } : {}), avoid: of('avoid'), seek: of('seek') }
})

const levelText = (x: ProfileRow) => (x.level === undefined ? 'not set' : `${x.level} of 4`)
/** The profile as plain text, for a message or a patient portal. */
export const profileText = (rows: ProfileRow[]) => ['Sensory profile', 'How sensitive: 0 is not at all, 4 is very.', '',
  ...rows.map((x) => [`${x.name}${x.real ? ` (${x.real})` : ''}: ${levelText(x)}`,
    x.avoid.length && `Avoid: ${x.avoid.join(', ')}`, x.seek.length && `Seek: ${x.seek.join(', ')}`].filter(Boolean).join('\n') + '\n')].join('\n').trim()

/** Sensory on one page to print or send, like a pattern's: how sensitive each sense is, what to avoid and what to seek. */
export function ProfilePage({ ctx }: { ctx: Ctx }) {
  const rows = profileRows(ctx.app.sensory)
  const [send, said] = useShare()
  return (
    <Page section="sensory" title="Sensory profile" onBack={ctx.back}
      footer={<><FootBtn onClick={() => window.print()}>Print</FootBtn><FootBtn onClick={() => send('Sensory profile', profileText(rows))}>Share</FootBtn></>}>
      <div class="record">
        {said && <p class="rec-said" role="status">{said}</p>}
        <Bar>EACH SENSE</Bar>
        <div class="rec-scroll"><table class="rec-table profile">
          <thead><tr><th>Sense</th><th>How sensitive</th><th>Avoid</th><th>Seek</th></tr></thead>
          <tbody>{rows.map((x) => (
            <tr key={x.name}><td>{x.name}{x.real && <small>{x.real}</small>}</td><td>{levelText(x)}</td><td>{x.avoid.join(', ')}</td><td>{x.seek.join(', ')}</td></tr>
          ))}</tbody>
        </table></div>
        <p class="rec-foot">How sensitive: 0 is not at all, 4 is very.</p>
      </div>
    </Page>
  )
}
