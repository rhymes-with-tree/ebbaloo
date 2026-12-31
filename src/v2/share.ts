import { useState } from 'preact/hooks'

/** Sends a page as plain text through the phone's share sheet, or copies it where there isn't one. said is what to show after. */
export function useShare(): [send: (title: string, text: string) => Promise<void>, said: string] {
  const [said, setSaid] = useState('')
  const send = async (title: string, text: string) => {
    if (navigator.share) { try { await navigator.share({ title, text }) } catch { /* closed without sending */ } return }
    try { await navigator.clipboard.writeText(text); setSaid('Copied') } catch { setSaid("Couldn't copy. Print works.") }
  }
  return [send, said]
}
