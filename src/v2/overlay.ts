import { useEffect, useRef } from 'preact/hooks'

/** What's open on top of the page (a panel, a word filling the screen), last opened last. */
const open: { close: () => void }[] = []

/** Closes the top one, if any. The phone's Back and Escape close what's on top before they leave the page. */
export function closeTop(): boolean {
  const top = open[open.length - 1]
  if (!top) return false
  top.close()
  return true
}

/** While on is true, Back and Escape close this instead of leaving the page. */
export function useOverlay(on: boolean, close: () => void) {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!on) return
    const me = { close: () => latest.current() }
    open.push(me)
    return () => { open.splice(open.indexOf(me), 1) }
  }, [on])
}

const CAN_FOCUS = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]'

/**
 * Keeps keyboard and screen reader focus inside a panel while it's open, and puts it back where it was after.
 * Returns the ref for the panel (which needs tabIndex -1).
 */
export function useFocusInside() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const el = box.current
    if (!el) return
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const all = [...el.querySelectorAll<HTMLElement>(CAN_FOCUS)]
      if (!all.length) return
      const first = all[0], last = all[all.length - 1], at = document.activeElement
      if (e.shiftKey && (at === first || at === el)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    el.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('keydown', onKey)
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  return box
}
