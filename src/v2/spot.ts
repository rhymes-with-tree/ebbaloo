/** Where the keyboard was on a page: the button's words, and which one of those with the same words it was. */
export interface Spot { text: string; nth: number }

const words = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim()
const all = (text: string) => [...document.querySelectorAll<HTMLElement>('main button, main a[href]')].filter((x) => words(x) === text)

export function spotOf(el: Element | null): Spot | null {
  if (!el || !el.closest('main') || !el.matches('button, a[href]')) return null
  const text = words(el)
  return text ? { text, nth: all(text).indexOf(el as HTMLElement) } : null
}
/** The same button on the page as it's drawn now, or nothing when it's gone. */
export const findSpot = (s: Spot): HTMLElement | undefined => { const xs = all(s.text); return xs[s.nth] ?? xs[0] }
