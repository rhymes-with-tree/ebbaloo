import { useState } from 'preact/hooks'
import type { Ctx } from './pages'
import { numDay, dayNum, today } from './cycle'
import { monthName, record, recordText, rowDate } from './record'
import { Bar, FootBtn, Page, fmtTime } from './ui'

const SPANS: [number, string][] = [[30, 'Last 30 days'], [90, 'Last 3 months'], [182, 'Last 6 months'], [365, 'Last year'], [0, 'Everything']]

/** One pattern on a page to print or send: days a month, then each event. Notes stay off until they're asked for. */
export function RecordPage({ ctx, id }: { ctx: Ctx; id: string }) {
  const p = ctx.r.pats.find((x) => x.id === id)
  const [span, setSpan] = useState(90)
  const [notes, setNotes] = useState(false)
  const [said, setSaid] = useState('')
  if (!p) return <Page section="patterns" title="Deleted" onBack={ctx.back} />
  const rec = record(ctx.r, id, span ? numDay(dayNum(today()) - span + 1) : '')
  const title = `${p.name}: ${SPANS.find(([n]) => n === span)![1].toLowerCase()}`
  const med = rec.months.some((m) => m.medDays)
  const long = rec.rows.some((x) => x.long)
  const hasNotes = rec.rows.some((x) => x.note)
  const send = async () => {
    const text = recordText(title, rec, notes)
    if (navigator.share) { try { await navigator.share({ title, text }) } catch { /* closed without sending */ } return }
    try { await navigator.clipboard.writeText(text); setSaid('Copied') } catch { setSaid("Couldn't copy. Print works.") }
  }
  return (
    <Page section="patterns" title={p.name} onBack={ctx.back}
      sub={<select class="quiet-select" value={span} aria-label="How far back" onChange={(e) => setSpan(Number(e.currentTarget.value))}>
        {SPANS.map(([n, label]) => <option key={n} value={n}>{label} ▾</option>)}
      </select>}
      footer={rec.rows.length > 0 && <><FootBtn onClick={() => window.print()}>Print</FootBtn><FootBtn onClick={send}>Share</FootBtn></>}>
      <div class="record">
        {said && <p class="rec-said" role="status">{said}</p>}
        {!rec.rows.length && <p class="rec-said">Nothing logged</p>}
        {rec.rows.length > 0 && <>
          <Bar>DAYS EACH MONTH</Bar>
          <table class="rec-table months">
            <thead><tr><th>Month</th><th>Days with {p.name}</th>{med && <th>Days with medicine</th>}</tr></thead>
            <tbody>{rec.months.map((m) => <tr key={m.month}><td>{monthName(m.month)}</td><td>{m.days}</td>{med && <td>{m.medDays}</td>}</tr>)}</tbody>
          </table>
          <Bar right={hasNotes && <label class="rec-notes"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.currentTarget.checked)} />Notes</label>}>EACH TIME</Bar>
          <div class="rec-scroll"><table class="rec-table">
            <thead><tr><th>When</th>{long && <th>How long</th>}<th>Symptoms</th><th>Triggers</th><th>Tried</th>{notes && <th>Note</th>}</tr></thead>
            <tbody>{rec.rows.map((x, i) => (
              <tr key={i}><td>{rowDate(x.at)}<br />{fmtTime(x.at)}</td>{long && <td>{x.long}</td>}<td>{x.symptoms}</td><td>{x.triggers}</td><td>{x.tools}</td>{notes && <td>{x.note}</td>}</tr>
            ))}</tbody>
          </table></div>
          <p class="rec-foot">Only shows what was logged. A day with nothing here may be a good day or a day that wasn't logged.</p>
        </>}
      </div>
    </Page>
  )
}
