import { useState } from 'preact/hooks'
import type { Contact } from './data'
import { Panel } from './ui'

/** The person to reach is also kept outside the saved data, so it can show on the lock screen before the password. */
const KEY = 'ebbaloo-contact'

export function lockContact(): Contact | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return c && typeof c.phone === 'string' && c.phone ? { name: String(c.name ?? ''), phone: c.phone } : undefined
  } catch { return undefined }
}
export function setLockContact(c?: Contact) {
  try { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY) } catch { /* it's still in the app itself */ }
}

/** A phone number as a link can use it: digits, with a + in front if there is one. */
export const dial = (phone: string) => (phone.trim().startsWith('+') ? '+' : '') + phone.replace(/\D/g, '')

function Reach({ name, small, phone }: { name: string; small?: string; phone: string }) {
  return (
    <div class="row urgent-row"><span class="row-name">{name}{small && <small>{small}</small>}</span>
      <a class="urgent-btn" href={`tel:${dial(phone)}`} aria-label={`Call ${name}`}>Call</a>
      <a class="urgent-btn" href={`sms:${dial(phone)}`} aria-label={`Text ${name}`}>Text</a>
    </div>
  )
}

/** Numbers to call or text, and the person's own contact. Without onContact (the lock screen) the contact can't be changed. */
export function UrgentPanel({ contact, onContact, onClose }: { contact?: Contact; onContact?: (c?: Contact) => void; onClose: () => void }) {
  const [edit, setEdit] = useState(false)
  const [name, setName] = useState(contact?.name ?? '')
  const [phone, setPhone] = useState(contact?.phone ?? '')
  const ok = dial(phone).length >= 3
  return (
    <Panel title="Urgent help" onClose={onClose}>
      <Reach name="911" small="Emergency. Texting works in many places, not all" phone="911" />
      <Reach name="988" small="Suicide and Crisis Lifeline, any time" phone="988" />
      {contact && !edit && <Reach name={contact.name || 'My person'} phone={contact.phone} />}
      {onContact && !edit && <button class="plain-add urgent-add" onClick={() => setEdit(true)}>{contact ? 'Change my person' : '+ Someone I trust'}</button>}
      {edit && onContact && <form onSubmit={(e) => { e.preventDefault(); if (ok) { onContact({ name: name.trim(), phone: phone.trim() }); setEdit(false) } }}>
        <input class="field" value={name} placeholder="Name" aria-label="Name" onInput={(e) => setName(e.currentTarget.value)} />
        <input class="field" type="tel" value={phone} placeholder="Phone" aria-label="Phone" onInput={(e) => setPhone(e.currentTarget.value)} />
        <button class="btn-solid wide" disabled={!ok}>Save</button>
        {contact && <button type="button" class="plain-add urgent-add" onClick={() => { onContact(undefined); setName(''); setPhone(''); setEdit(false) }}>Remove</button>}
        <p class="urgent-note">This name and number also show on the lock screen, without your password.</p>
      </form>}
      <p class="urgent-note">911 and 988 are US numbers. Ebbaloo isn't medical advice, and nobody is watching what you log here.</p>
    </Panel>
  )
}

export function UrgentLink({ contact, onContact }: { contact?: Contact; onContact: (c?: Contact) => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <button class="urgent-link" onClick={() => setOpen(true)}>Urgent help</button>
    {open && <UrgentPanel contact={contact} onContact={onContact} onClose={() => setOpen(false)} />}
  </>
}
