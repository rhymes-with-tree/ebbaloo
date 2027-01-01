import { useEffect, useState } from 'preact/hooks'
import { busy, leftNow, useTimer } from './timer'
import type { Screen } from './pages'

/** Lets the pie open a page, and tells which one is showing. The app itself says how, once it's open. */
let nav: { at: () => Screen | undefined; go: (s: Screen) => void } | null = null
export function onNav(n: typeof nav) { nav = n; return () => { if (nav === n) nav = null } }

/** The page a run belongs to. */
export const runPage = (owner: string): Screen => (['timer', 'sets', 'lights'].includes(owner) ? { name: 'timer' } : { name: 'routine', id: owner })

/** A small pie beside the bird while a timer or a routine runs, shrinking as the step does. Tap it to go to the run. */
export function RunPie() {
  const st = useTimer()
  const [, tick] = useState(0)
  useEffect(() => {
    if (!st.running) return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [st.running])
  if (!busy() || !nav) return null
  const page = runPage(st.owner), here = nav.at()
  // the lock screen has no page to go to
  if (!here) return null
  if (here.name === page.name && (!('id' in page) || ('id' in here && here.id === page.id))) return null
  const left = leftNow(), k = Math.max(0, Math.min(1, left / (st.steps[st.idx]?.sec || 1)))
  const min = Math.ceil(left / 60)
  return (
    <button class="run-pie" onClick={() => nav!.go(page)}
      aria-label={`${st.label || 'Timer'}${st.running ? '' : ', paused'}: ${left < 60 ? 'less than a minute' : `${min} ${min === 1 ? 'minute' : 'minutes'}`} left. Open`}>
      <span aria-hidden="true" style={`background:conic-gradient(var(--c, #5E5D62) ${(k * 100).toFixed(1)}%, transparent 0)`} />
    </button>
  )
}
