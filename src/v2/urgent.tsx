import { useState } from 'preact/hooks'
import type { Contact, Redesign } from './data'
import { Panel } from './ui'

/** The people to reach are also kept outside the saved data, so they can show on the lock screen before the password. */
const KEY = 'ebbaloo-contact'
/** How many people can be on Urgent help. */
export const MAX_PEOPLE = 3

/** The people to call or text, first one first. Data from before there could be several has one, in contact. */
export const peopleOf = (r: Pick<Redesign, 'contact' | 'contacts'>): Contact[] => r.contacts ?? (r.contact ? [r.contact] : [])
/** Saves the people. The first is kept in contact too, where an older version of the app looks for it. */
export function setPeople(r: Redesign, people: Contact[]): Redesign {
  const { contact: _, contacts: __, ...rest } = r
  return people.length ? { ...rest, contact: people[0], contacts: people } : rest
}

const isContact = (c: unknown): c is Contact => typeof (c as Contact)?.phone === 'string' && !!(c as Contact).phone
export function lockContacts(): Contact[] {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return (Array.isArray(c) ? c : [c]).filter(isContact).map((x) => ({ name: String(x.name ?? ''), phone: x.phone })).slice(0, MAX_PEOPLE)
  } catch { return [] }
}
export function setLockContacts(people: Contact[]) {
  try { if (people.length) localStorage.setItem(KEY, JSON.stringify(people)); else localStorage.removeItem(KEY) } catch { /* they're still in the app itself */ }
}

/** A phone number as a link can use it: digits, with a + in front if there is one. */
export const dial = (phone: string) => (phone.trim().startsWith('+') ? '+' : '') + phone.replace(/\D/g, '')

/** What a text to one of my people starts with. It can be changed in Messages before it's sent. */
export const TEXT_START = "I'm having a hard time. Can you call or text me?"
/** What a text to 911 or 988 starts with, for when talking isn't possible. */
export const TEXT_LINE = "I can't talk right now. Please text me."
/** A text link, with the message to start with. The ?& is what both iPhone and Android read. */
export const textLink = (phone: string, body?: string) => `sms:${dial(phone)}${body ? `?&body=${encodeURIComponent(body)}` : ''}`

function Reach({ name, small, phone, body }: { name: string; small?: string; phone: string; body?: string }) {
  return (
    <div class="row urgent-row"><span class="row-name">{name}{small && <small>{small}</small>}</span>
      <a class="urgent-btn" href={`tel:${dial(phone)}`} aria-label={`Call ${name}`}>Call</a>
      <a class="urgent-btn" href={textLink(phone, body)} aria-label={`Text ${name}`}>Text</a>
    </div>
  )
}

const BLANK: Contact = { name: '', phone: '' }
const okPhone = (c: Contact) => dial(c.phone).length >= 3

/** The people to call or text, then the numbers. Without onPeople (the lock screen) the people can't be changed. */
export function UrgentPanel({ people, onPeople, onClose }: { people: Contact[]; onPeople?: (c: Contact[]) => void; onClose: () => void }) {
  const [edit, setEdit] = useState<Contact[] | null>(null)
  const put = (i: number, change: Partial<Contact>) => setEdit(edit!.map((c, j) => (j === i ? { ...c, ...change } : c)))
  const typed = (edit ?? []).filter((c) => c.name.trim() || c.phone.trim())
  const ok = typed.every(okPhone) && (typed.length > 0 || people.length > 0)
  return (
    <Panel title="Urgent help" onClose={onClose}>
      {!edit && people.map((c, i) => <Reach key={i} name={c.name || 'My person'} phone={c.phone} body={TEXT_START} />)}
      <Reach name="911" small="Emergency. Texting works in many places, not all" phone="911" body={TEXT_LINE} />
      <Reach name="988" small="Suicide and Crisis Lifeline, any time" phone="988" body={TEXT_LINE} />
      {onPeople && !edit && <button class="plain-add urgent-add" onClick={() => setEdit(people.length ? people : [BLANK])}>{people.length ? 'Change my people' : '+ Someone I trust'}</button>}
      {edit && onPeople && <form onSubmit={(e) => { e.preventDefault(); if (ok) { onPeople(typed.map((c) => ({ name: c.name.trim(), phone: c.phone.trim() }))); setEdit(null) } }}>
        {edit.map((c, i) => (
          <div class="urgent-edit" key={i} role="group" aria-label={`Person ${i + 1}`}>
            <input class="field" value={c.name} placeholder="Name" aria-label="Name" onInput={(e) => put(i, { name: e.currentTarget.value })} />
            <input class="field" type="tel" value={c.phone} placeholder="Phone" aria-label="Phone" onInput={(e) => put(i, { phone: e.currentTarget.value })} />
            <button type="button" class="x" aria-label={`Remove ${c.name || `person ${i + 1}`}`} onClick={() => setEdit(edit.length > 1 ? edit.filter((_, j) => j !== i) : [BLANK])}>✕</button>
          </div>
        ))}
        {edit.length < MAX_PEOPLE && <button type="button" class="plain-add urgent-add" onClick={() => setEdit([...edit, BLANK])}>+ Another person</button>}
        <button class="btn-solid wide" disabled={!ok}>Save</button>
        <p class="urgent-note">These names and numbers also show on the lock screen, without your password.</p>
      </form>}
      {!edit && people.length > 0 && <p class="urgent-note">Text starts a message for you: "{TEXT_START}" You can change it before sending.</p>}
      <p class="urgent-note">A text to 911 or 988 starts with "{TEXT_LINE}" You can change that too.</p>
      <p class="urgent-note">911 and 988 are US numbers. Ebbaloo isn't medical advice, and nobody is watching what you log here.</p>
    </Panel>
  )
}

export function UrgentLink({ people, onPeople }: { people: Contact[]; onPeople: (c: Contact[]) => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <button class="urgent-link" onClick={() => setOpen(true)}>Urgent help</button>
    {open && <UrgentPanel people={people} onPeople={onPeople} onClose={() => setOpen(false)} />}
  </>
}
