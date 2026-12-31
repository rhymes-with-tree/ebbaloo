/** Dim: dark pages with light words, for sore eyes and dark rooms. On this device only, and kept for next time. */
const KEY = 'ebbaloo-dim'

const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

export const isDim = () => document.documentElement.hasAttribute('data-dim')

const show = (on: boolean) => {
  document.documentElement.toggleAttribute('data-dim', on)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', on ? '#17171a' : '#7b926a')
}

/** Before the first screen, so a dim app never opens with a bright flash. */
export const startDim = () => show(read())

export function setDim(on: boolean) {
  show(on)
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* stays on for this visit */ }
}
