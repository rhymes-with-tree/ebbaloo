import { useEffect, useRef } from 'preact/hooks'

/** Typing in a box has its own undo. */
const inBox = (x: Element | null) => !!x && (x.matches('input:not([type=checkbox]):not([type=range]):not([type=color]), textarea, select') || (x as HTMLElement).isContentEditable)

/**
 * What just changed, with Undo. When the button that changed it went away with the change (a deleted row's ✕), the keyboard
 * and screen reader land on Undo, and go back to the page's title after. Ctrl+Z (or ⌘Z) does the same from anywhere but a box.
 */
export function UndoBar({ text, onUndo, onClose }: { text: string; onUndo: () => void; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const undo = useRef(onUndo)
  undo.current = onUndo
  useEffect(() => {
    const lost = () => !document.activeElement || document.activeElement === document.body
    if (lost()) button.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !inBox(document.activeElement)) { e.preventDefault(); undo.current() }
    }
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('keydown', onKey)
      requestAnimationFrame(() => { if (lost()) document.querySelector<HTMLElement>('main h1[tabindex="-1"]')?.focus({ preventScroll: true }) })
    }
  }, [])
  return (
    <div class="undo-bar" role="status">
      <span>{text}</span>
      <button ref={button} aria-keyshortcuts="Control+Z Meta+Z" onClick={onUndo}>Undo</button>
      <button class="undo-x" aria-label="Dismiss" onClick={onClose}>✕</button>
    </div>
  )
}
