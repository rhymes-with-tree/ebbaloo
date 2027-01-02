import { useState } from 'preact/hooks'
import { defaultData, type Data } from '../model'
import { eraseAll, exportRaw, hasPassword, isPassword, removePassword, saveState, setPassword, tryPassword, type SaveState } from '../store'
import { CopyList } from './copiesPage'
import { withRedesign } from './data'
import { stopAll, useSound } from './sound'
import { StimFull } from './stim'
import type { Opts } from './stims'
import { useOverlay } from './overlay'
import { UrgentPanel, lockContacts } from './urgent'
import { WordHelp, lockWords, wordsOnLock } from './words'

const MIN = 8

/** Calming stims before the password, starting with Breathe. Nothing saved is read or changed. */
function LockBreathe({ close }: { close: () => void }) {
  const [id, setId] = useState('breathe')
  const [saved, setSaved] = useState<Record<string, Opts>>({})
  return <StimFull id={id} saved={saved} setOpts={(s, o) => setSaved({ ...saved, [s]: o })} go={setId} close={close} />
}

/** The last step before erasing: the word erase has to be typed, so no tap (or curious child) can do it by accident. */
export const eraseTyped = (t: string) => t.trim().toLowerCase() === 'erase'
function EraseForGood() {
  const [t, setT] = useState('')
  return (
    <form class="lock-form" onSubmit={async (e) => { e.preventDefault(); if (!eraseTyped(t)) return; await eraseAll(); location.reload() }}>
      <label class="lock-label">Type erase to erase everything for good
        <input class="field" value={t} autoComplete="off" autoCapitalize="none" autoFocus onInput={(e) => setT(e.currentTarget.value)} />
      </label>
      <button class="lock-danger" disabled={!eraseTyped(t)}>Yes, erase everything for good</button>
    </form>
  )
}

/** Saves what's here to a file, still locked, in case the password comes back later. */
function SaveLocked() {
  const [said, setSaid] = useState('')
  return <>
    <button class="secondary" onClick={() => exportRaw().then((name) => setSaid(`Saved as ${name}.`), () => setSaid("The file couldn't be made. Try again."))}>Save a locked copy to a file</button>
    {said && <p role="status">{said}</p>}
  </>
}

/** The screen shown instead of the app while it's locked. */
export function LockScreen({ onOpen, onUnreadable }: { onOpen: (d: Data) => void; onUnreadable: () => void }) {
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [forgot, setForgot] = useState<0 | 1 | 2>(0)
  // Words, Breathe and Urgent help work without the password, so a hard moment never waits on remembering it.
  const [open, setOpen] = useState<'words' | 'breathe' | 'urgent' | null>(null)
  useOverlay(open === 'words' || open === 'breathe', () => setOpen(null))
  const show = (x: typeof open) => { history.pushState({ moved: true }, ''); setOpen(x) }
  // The starter words, and any groups of their own they chose to show here.
  const [starter] = useState(() => wordsOnLock(withRedesign(defaultData()), lockWords()))
  const playing = useSound().playing.length > 0
  if (open === 'words') return <WordHelp guest data={starter} update={() => {}} undoable={() => {}} back={() => setOpen(null)} />
  if (open === 'breathe') return <LockBreathe close={() => setOpen(null)} />
  return (
    <main class="lock-page">
      <img class="lock-word" src={`${import.meta.env.BASE_URL}wordmark.svg`} alt="ebbaloo" />
      <form class="lock-form" onSubmit={async (ev) => {
        ev.preventDefault()
        if (!pw || busy) return
        setBusy(true); setErr('')
        let d: Awaited<ReturnType<typeof tryPassword>>
        try { d = await tryPassword(pw) } catch { d = 'unreadable' }
        setBusy(false)
        if (d === 'reload') location.reload()
        else if (d === 'unreadable') onUnreadable()
        else if (d === 'wrong') { setErr("That's not the password."); setPw('') }
        else onOpen(d)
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
        <p>You can erase everything and start over. Then, if you have a backup file, restore it from Backup. A backup saved while the password was on needs that same password. One saved before it was added opens without it.</p>
        <p>You can save a locked copy first. If you remember the password later, restore that file from Backup.</p>
        <SaveLocked />
        {forgot === 1
          ? <button class="lock-danger" onClick={() => setForgot(2)}>Erase everything</button>
          : <EraseForGood />}
        <button class="lock-link" onClick={() => setForgot(0)}>Cancel</button>
      </div>}
      {playing && <button class="lock-link" onClick={stopAll}>Stop the sound</button>}
      <div class="lock-help" role="group" aria-label="Without the password">
        <button style="--c:#7A4E68" onClick={() => show('words')}>Words</button>
        <button style="--c:#4E7A80" onClick={() => show('breathe')}>Breathe</button>
        <button style="--c:#5E5D62" onClick={() => show('urgent')}>Urgent help</button>
      </div>
      {open === 'urgent' && <div class="lock-urgent"><UrgentPanel people={lockContacts()} onClose={() => setOpen(null)} /></div>}
    </main>
  )
}

/** Password settings, on the Backup page. */
export function PasswordSection({ data, soon, setSoon, onLock }: { data: Data; /** Locks as soon as the app is out of sight. */ soon?: boolean; setSoon?: (on: boolean) => void; onLock?: () => void }) {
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
    const ok = mode === 'off' ? await removePassword(data) : await setPassword(data, a)
    setBusy(false)
    if (!ok) return setErr(saveState() === 'stale'
      ? 'Ebbaloo was changed in another tab or window, so nothing changed here. Reload this page, then try again.'
      : "Couldn't save on this device, so nothing changed. Try again.")
    setOn(mode !== 'off')
    const text = mode === 'off' ? 'Password off. Backup files saved while it was on still need it.'
      : mode === 'change' ? 'Password changed. Backup files you saved before still need the old one. Save a new one.'
        : "Password on. Backup files you saved before this still open without it. Save a new one, then delete the old ones if you don't want them read."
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
          ? 'On. The app asks for it each time it opens, and after 5 minutes away or with nothing touched (not while a timer runs or a stim fills the screen). Backup files saved now need it too.'
          : 'Off. Add one so nobody else can open your data on this device.'}</p>
        {said && <p role="status">{said}</p>}
        {on
          ? <>
            {setSoon && <label class="lock-soon"><input type="checkbox" checked={!!soon} onChange={(e) => setSoon(e.currentTarget.checked)} /> Lock as soon as I leave the app</label>}
            <div class="lock-row">{onLock && <button class="secondary" onClick={onLock}>Lock now</button>}<button class="secondary" onClick={() => reset('change')}>Change</button><button class="secondary plain" onClick={() => reset('off')}>Turn off</button></div>
          </>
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

/** Shown in place of the Undo bar when the last change couldn't be saved. */
export function SaveProblem({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  return (
    <div class="undo-bar save-problem" role="alert">
      {state === 'stale'
        ? <><span>Ebbaloo was changed in another tab or window. Changes here aren't saved until you reload.</span>
          <button onClick={() => location.reload()}>Reload</button></>
        : <><span>Couldn't save your last change on this device.</span>
          <button onClick={onRetry}>Try again</button></>}
    </div>
  )
}

/**
 * Shown instead of the app when what's saved can't be read (it's never saved over, unless the person erases it or goes
 * back to a copy), or, with crash, when a page broke.
 */
export function Unreadable({ error, crash }: { error?: boolean; crash?: boolean }) {
  const [erase, setErase] = useState<0 | 1>(0)
  const [copied, setCopied] = useState(false)
  return (
    <main class="lock-page">
      <img class="lock-word" src={`${import.meta.env.BASE_URL}wordmark.svg`} alt="ebbaloo" />
      <div class="lock-forgot">
        {crash
          ? <p>Something in Ebbaloo stopped working. Try again first. If it keeps happening, you can save a copy of what's here to a file.</p>
          : error
          ? <p>Ebbaloo couldn't read what's saved on this device. Nothing has been changed or removed.</p>
          : <p>What's saved on this device can't be opened by this version of Ebbaloo. It may be from a newer version, or damaged. Nothing has been changed or removed.</p>}
        <button class="lock-go" onClick={() => location.reload()}>Try again</button>
        {!error && <button class="secondary" onClick={() => exportRaw().then(() => setCopied(true))}>{copied ? 'Copy saved' : 'Save a copy to a file'}</button>}
        {!error && <CopyList><p>Or go back to a copy on this device:</p></CopyList>}
        {crash ? null : erase === 0
          ? <button class="lock-link" onClick={() => setErase(1)}>Erase it and start fresh</button>
          : <><p>This removes everything saved here for good. Then, if you have a backup file, restore it from Backup. If it was saved with a password on, it needs that password.</p>
            <EraseForGood />
            <button class="lock-link" onClick={() => setErase(0)}>Cancel</button></>}
      </div>
    </main>
  )
}
