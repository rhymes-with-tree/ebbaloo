import { useState } from 'preact/hooks'
import type { Data } from '../model'
import type { Locked } from '../lock'
import { eraseAll, hasPassword, isPassword, removePassword, setPassword, tryPassword } from '../store'

const MIN = 4

/** The screen shown instead of the app while it's locked. */
export function LockScreen({ locked, onOpen }: { locked: Locked; onOpen: (d: Data) => void }) {
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [forgot, setForgot] = useState<0 | 1 | 2>(0)
  return (
    <main class="lock-page">
      <img class="lock-word" src={`${import.meta.env.BASE_URL}wordmark.svg`} alt="ebbaloo" />
      <form class="lock-form" onSubmit={async (ev) => {
        ev.preventDefault()
        if (!pw || busy) return
        setBusy(true); setErr('')
        const d = await tryPassword(locked, pw)
        setBusy(false)
        if (d) onOpen(d)
        else { setErr("That's not the password."); setPw('') }
      }}>
        <label class="lock-label">Password
          <input type="password" class="field" autoFocus autoComplete="current-password" value={pw} onInput={(e) => setPw(e.currentTarget.value)} />
        </label>
        <button class="lock-go" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button>
        {err && <p class="lock-err" role="alert">{err}</p>}
      </form>
      {forgot === 0 && <button class="lock-link" onClick={() => setForgot(1)}>Forgot password?</button>}
      {forgot > 0 && <div class="lock-forgot">
        <p>Without the password, nothing saved here can be opened. Nobody can reset it, not even the people who made the app.</p>
        <p>You can erase everything and start over. Then, if you have a backup file, restore it from Backup.</p>
        {forgot === 1
          ? <button class="lock-danger" onClick={() => setForgot(2)}>Erase everything</button>
          : <button class="lock-danger" onClick={async () => { await eraseAll(); location.reload() }}>Yes, erase everything for good</button>}
        <button class="lock-link" onClick={() => setForgot(0)}>Cancel</button>
      </div>}
    </main>
  )
}

/** Password settings, on the Backup page. */
export function PasswordSection({ data }: { data: Data }) {
  const [on, setOn] = useState(hasPassword())
  const [mode, setMode] = useState<'view' | 'add' | 'change' | 'off'>('view')
  const [now, setNow] = useState('')
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [err, setErr] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const reset = (m: typeof mode) => { setMode(m); setNow(''); setA(''); setB(''); setErr(''); setSaid('') }

  const submit = async (ev: Event) => {
    ev.preventDefault()
    if (busy) return
    setErr('')
    if (mode !== 'add' && !now) return setErr('Type your password.')
    if (mode !== 'off') {
      if (a.length < MIN) return setErr(`Use at least ${MIN} characters.`)
      if (a !== b) return setErr("The two passwords don't match.")
    }
    setBusy(true)
    if (mode !== 'add' && !(await isPassword(now))) { setBusy(false); return setErr("That's not the password.") }
    if (mode === 'off') await removePassword(data)
    else await setPassword(data, a)
    setBusy(false)
    setOn(mode !== 'off')
    const text = mode === 'change' ? 'Password changed.' : ''
    reset('view')
    setSaid(text)
  }

  const box = (label: string, v: string, set: (s: string) => void, auto: string) =>
    <label class="lock-label">{label}<input type="password" class="field" autoComplete={auto} value={v} onInput={(e) => set(e.currentTarget.value)} /></label>

  return (
    <section class="backup-steps" aria-labelledby="pw-title">
      <h2 id="pw-title">Password</h2>
      {mode === 'view' && <>
        <p class="muted">{on
          ? 'On. The app asks for it each time it opens, and after 5 minutes away. Backup files saved now need it too.'
          : 'Off. Add one so nobody else can open your data on this device.'}</p>
        {said && <p role="status">{said}</p>}
        {on
          ? <div class="lock-row"><button class="secondary" onClick={() => reset('change')}>Change</button><button class="secondary plain" onClick={() => reset('off')}>Turn off</button></div>
          : <button class="secondary" onClick={() => reset('add')}>Add a password</button>}
      </>}
      {mode !== 'view' && <form class="lock-form" onSubmit={submit}>
        {mode === 'add' && <p class="lock-warn">If you forget it, your data can't be opened by anyone. Keep it somewhere safe.</p>}
        {mode !== 'add' && box('Password now', now, setNow, 'current-password')}
        {mode !== 'off' && box(mode === 'change' ? 'New password' : 'Password', a, setA, 'new-password')}
        {mode !== 'off' && box('Again', b, setB, 'new-password')}
        {err && <p role="alert">{err}</p>}
        <div class="lock-row">
          <button class="primary" disabled={busy}>{busy ? 'Saving…' : mode === 'off' ? 'Turn off' : 'Save'}</button>
          <button type="button" class="secondary plain" onClick={() => reset('view')}>Cancel</button>
        </div>
      </form>}
    </section>
  )
}
