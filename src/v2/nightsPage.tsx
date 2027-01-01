import { useState } from 'preact/hooks'
import type { Ctx } from './pages'
import { dayNum, numDay, today } from './cycle'
import { dayName, hours, howSlept, isNap, sleepDays, sleepText, sleepTimes, sleepTotals } from './nights'
import { useShare } from './share'
import { Bar, FootBtn, Page } from './ui'

const SPANS: [number, string][] = [[14, 'Last 2 weeks'], [30, 'Last 30 days'], [90, 'Last 3 months'], [365, 'Last year'], [0, 'Everything']]

/** Sleep on a page to print or send: each day's sleeps, how long, and how they went. Notes stay off until they're asked for. */
export function NightsPage({ ctx }: { ctx: Ctx }) {
  const [span, setSpan] = useState(30)
  const [notes, setNotes] = useState(false)
  const [send, said] = useShare()
  const days = sleepDays(ctx.r.nights ?? [], span ? numDay(dayNum(today()) - span + 1) : '')
  const title = `Sleep: ${SPANS.find(([n]) => n === span)![1].toLowerCase()}`
  const some = days.some((d) => d.some && d.min), hasNote = days.some((d) => d.sleeps.some((n) => n.note))
  return (
    <Page section="sleep" title="Sleep log" onBack={ctx.back}
      sub={<select class="quiet-select" value={span} aria-label="How far back" onChange={(e) => setSpan(Number(e.currentTarget.value))}>
        {SPANS.map(([n, label]) => <option key={n} value={n}>{label} ▾</option>)}
      </select>}
      footer={days.length > 0 && <><FootBtn onClick={() => window.print()}>Print</FootBtn><FootBtn onClick={() => send(title, sleepText(title, days, notes))}>Share</FootBtn></>}>
      <div class="record">
        {said && <p class="rec-said" role="status">{said}</p>}
        {!days.length && <p class="rec-said">Nothing logged</p>}
        {days.length > 0 && <>
          <p class="rec-said">{sleepTotals(days)}</p>
          <Bar right={hasNote && <label class="rec-notes"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.currentTarget.checked)} />Notes</label>}>EACH DAY</Bar>
          <div class="rec-scroll"><table class="rec-table">
            <thead><tr><th>Woke up on</th><th>Asleep</th><th>How long</th><th>How</th>{notes && <th>Note</th>}</tr></thead>
            <tbody>{days.map((d) => d.sleeps.map((n, i) => (
              <tr key={n.id}>{i === 0 && <td rowSpan={d.sleeps.length}>{dayName(d.date)}</td>}
                <td>{isNap(n) ? 'Nap, ' : ''}{sleepTimes(n)}</td>
                {i === 0 && <td rowSpan={d.sleeps.length}>{d.min ? hours(d.min) : ''}{d.min && d.some ? '+' : ''}</td>}
                <td>{howSlept(n)}</td>{notes && <td>{n.note}</td>}</tr>
            )))}</tbody>
          </table></div>
          <p class="rec-foot">How long is the time from going to bed to waking up, naps added in.{some && ' A + means one sleep that day is missing a time.'} A day that isn't here wasn't logged.</p>
        </>}
      </div>
    </Page>
  )
}
