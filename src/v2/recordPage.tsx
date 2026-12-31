import { useState } from 'preact/hooks'
import type { Ctx } from './pages'
import { numDay, dayNum, today } from './cycle'
import { bleedLine, bleeding, medLine, monthName, overLine, record, recordText, rowDate } from './record'
import { useShare } from './share'
import { Bar, FootBtn, Page, fmtTime } from './ui'

const SPANS: [number, string][] = [[30, 'Last 30 days'], [90, 'Last 3 months'], [182, 'Last 6 months'], [365, 'Last year'], [0, 'Everything']]

/** One pattern on a page to print or send: days a month, then each event. Notes stay off until they're asked for. */
export function RecordPage({ ctx, id }: { ctx: Ctx; id: string }) {
  const p = ctx.r.pats.find((x) => x.id === id)
  const [span, setSpan] = useState(90)
  const [notes, setNotes] = useState(false)
  const [around, setAround] = useState(true)
  const [send, said] = useShare()
  if (!p) return <Page section="patterns" title="Deleted" onBack={ctx.back} />
  const since = span ? numDay(dayNum(today()) - span + 1) : ''
  const rec = record(ctx.r, id, since)
  const bleeds = p.cycle ? bleeding(ctx.r, since) : []
  const title = `${p.name}: ${SPANS.find(([n]) => n === span)![1].toLowerCase()}`
  const some = (f: (m: (typeof rec.months)[number]) => number) => rec.months.some((m) => f(m) > 0)
  const med = some((m) => m.meds.length), severe = some((m) => m.severe)
  const has = (k: 'long' | 'scan' | 'life' | 'around' | 'note') => rec.rows.some((x) => x[k])
  const nothing = !rec.rows.length && !bleeds.length
  return (
    <Page section="patterns" title={p.name} onBack={ctx.back}
      sub={<select class="quiet-select" value={span} aria-label="How far back" onChange={(e) => setSpan(Number(e.currentTarget.value))}>
        {SPANS.map(([n, label]) => <option key={n} value={n}>{label} ▾</option>)}
      </select>}
      footer={!nothing && <><FootBtn onClick={() => window.print()}>Print</FootBtn><FootBtn onClick={() => send(title, recordText(title, rec, { notes, around }, bleeds))}>Share</FootBtn></>}>
      <div class="record">
        {said && <p class="rec-said" role="status">{said}</p>}
        {nothing && <p class="rec-said">Nothing logged</p>}
        {bleeds.length > 0 && <>
          <Bar>BLEEDING</Bar>
          <table class="rec-table"><tbody>{bleeds.map((b) => <tr key={b.from}><td>{bleedLine(b)}</td></tr>)}</tbody></table>
        </>}
        {rec.rows.length > 0 && <>
          <Bar>EACH MONTH</Bar>
          <table class="rec-table months">
            <thead><tr><th>Month</th><th>Days {p.name} started</th>{severe && <th>Severe days</th>}{med && <th>Days with medicine</th>}</tr></thead>
            <tbody>{rec.months.map((m) => <tr key={m.month}><td>{monthName(m.month)}</td><td>{m.days}{m.over > 0 && <small>{overLine(m.over)}</small>}</td>{severe && <td>{m.severe}</td>}{med && <td>{medLine(m) || 0}</td>}</tr>)}</tbody>
          </table>
          <Bar right={(has('note') || has('around')) && <span class="rec-shows">
            {has('around') && <label class="rec-notes"><input type="checkbox" checked={around} onChange={(e) => setAround(e.currentTarget.checked)} />Bleeding</label>}
            {has('note') && <label class="rec-notes"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.currentTarget.checked)} />Notes</label>}
          </span>}>EACH TIME</Bar>
          <div class="rec-scroll"><table class="rec-table">
            <thead><tr><th>When</th>{has('long') && <th>How long</th>}<th>Symptoms</th>{has('scan') && <th>Noticed</th>}<th>Triggers</th><th>Tried</th>{has('life') && <th>Daily life</th>}{notes && <th>Note</th>}</tr></thead>
            <tbody>{rec.rows.map((x, i) => (
              <tr key={i}><td>{rowDate(x.at)}<br />{fmtTime(x.at)}{around && x.around && <small>{x.around}</small>}</td>{has('long') && <td>{x.long}</td>}<td>{x.symptoms}</td>{has('scan') && <td>{x.scan}</td>}<td>{x.triggers}</td><td>{x.tools}</td>{has('life') && <td>{x.life}</td>}{notes && <td>{x.note}</td>}</tr>
            ))}</tbody>
          </table></div>
        </>}
        {!nothing && <p class="rec-foot">Only shows what was logged. A day with nothing here may be a good day or a day that wasn't logged.{rec.rows.length > 0 && ' Each one is counted on the day it started.'}{med && ' Medicine is counted from every log, not only these.'}</p>}
      </div>
    </Page>
  )
}
