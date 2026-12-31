/**
 * The password lock: when it's on, everything the app saves is scrambled (AES-GCM) with a key made from the password
 * (PBKDF2, SHA-256). The password itself is never stored, so without it the saved data can't be read by anyone,
 * this app included. Backup files made while the lock is on are scrambled the same way.
 */

/** What's saved in place of the data while the lock is on. */
export type Locked = { ebbalooLocked: 1; salt: string; iv: string; data: string; rounds: number }

/** How many times the password is stirred into the key: slows down anyone guessing passwords (OWASP 2023+ advice). */
const ROUNDS = 600_000

export const isLocked = (x: unknown): x is Locked =>
  !!x && typeof x === 'object' && (x as Locked).ebbalooLocked === 1 && typeof (x as Locked).data === 'string'

/** A key, with the salt it was made with, so the same key can be used for every save until the password changes. */
export type Key = { key: CryptoKey; salt: Uint8Array; rounds: number }

const enc = new TextEncoder()
const dec = new TextDecoder()

const toB64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export async function makeKey(password: string, salt = crypto.getRandomValues(new Uint8Array(16)), rounds = ROUNDS): Promise<Key> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: rounds },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
  return { key, salt, rounds }
}

export async function lockWith(k: Key, value: unknown): Promise<Locked> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, enc.encode(JSON.stringify(value))))
  return { ebbalooLocked: 1, salt: toB64(k.salt), iv: toB64(iv), data: toB64(data), rounds: k.rounds }
}

/** Opens locked data with a password. Gives null when the password is wrong. */
export async function unlock(l: Locked, password: string): Promise<{ value: unknown; key: Key } | null> {
  const key = await makeKey(password, fromB64(l.salt), l.rounds)
  return openWith(l, key)
}

/** Opens locked data with a key already made (e.g. a backup made with the same password). Null if it doesn't fit. */
export async function openWith(l: Locked, key: Key): Promise<{ value: unknown; key: Key } | null> {
  if (toB64(key.salt) !== l.salt || key.rounds !== l.rounds) return null
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(l.iv) as BufferSource }, key.key, fromB64(l.data) as BufferSource)
    return { value: JSON.parse(dec.decode(plain)), key }
  } catch {
    return null
  }
}
