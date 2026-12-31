import { Component, type ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { goBackTo, listCopies } from '../store'
import { whatsLogged } from './data'
import { Unreadable } from './lockPage'

type Row = Awaited<ReturnType<typeof listCopies>>[number]
const when = (at: string) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const things = (x: Row) => { if (!x.data) return ''; const { n } = whatsLogged(x.data); return `${n} ${n === 1 ? 'thing' : 'things'} logged` }

/** The copies to go back to. Shows nothing while there are none, unless none says what to put there. */
export function CopyList({ none, children }: { none?: ComponentChildren; children?: ComponentChildren }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { listCopies().then(setRows).catch(() => setRows([])) }, [])
  if (!rows) return null
  if (!rows.length) return <>{none}</>
  return (
    <div class="copy-list">
      {children}
      {rows.map((x) => (
        <div key={x.id}>
          <button class="secondary" aria-expanded={sure === x.id} onClick={() => { setErr(''); setSure(sure === x.id ? null : x.id) }}>
            {x.why === 'update' ? 'Before the update' : 'Before going back'}<small>{[when(x.at), things(x)].filter(Boolean).join(' · ')}</small>
          </button>
          {sure === x.id && <div class="copy-sure">
            <p>This replaces what's here now. What's here now is kept as a copy, so you can come back to it.</p>
            <div class="lock-row">
              <button class="primary" onClick={async () => { if (await goBackTo(x.id)) location.reload(); else setErr("Couldn't go back on this device, so nothing changed. Try again.") }}>Go back to this</button>
              <button class="secondary plain" onClick={() => setSure(null)}>Cancel</button>
            </div>
            {err && <p role="alert">{err}</p>}
          </div>}
        </div>
      ))}
    </div>
  )
}

/** Copies, on the Backup page. */
export function CopiesSection() {
  return (
    <section class="backup-steps" aria-labelledby="copies-title">
      <h2 id="copies-title">Copies before updates</h2>
      <p class="muted">When Ebbaloo updates, it first copies what's saved here. The copies are only on this device, and clearing the browser's data clears them too, so save a backup file as well.</p>
      <CopyList none={<p class="muted">None yet.</p>} />
    </section>
  )
}

/** If a page breaks while it's being drawn, shows a way back in place of a blank screen. */
export class Catch extends Component<{ children: ComponentChildren }, { broke: boolean }> {
  state = { broke: false }
  static getDerivedStateFromError() { return { broke: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() { return this.state.broke ? <Unreadable crash /> : this.props.children }
}
