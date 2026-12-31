/** The Journal (2026-12-31): free writing, tagged with feelings, body parts, symptoms and patterns. */
import { BODY } from './body'
import { feelColor, feelWord, norm, type Ev, type Redesign } from './data'
import { SECTIONS } from './theme'

export type JKind = 'feel' | 'body' | 'sym' | 'pat'

/**
 * One tag on an entry. id is a feeling key, a body part's name, a symptom's item id or a pattern's id.
 * word is the bit of the writing it was tagged from, when it was (it gets a soft underline there).
 */
export interface JTag { kind: JKind; id: string; word?: string }

export interface Entry { id: string; at: string; title?: string; text: string; tags: JTag[] }

export const KIND_WORD: Record<JKind, string> = { feel: 'feeling', body: 'body', sym: 'symptom', pat: 'pattern' }

/** Body parts to tag, by where they are: the named parts of an area (Eyes, Ears) or else the area itself. */
export const BODY_PARTS: [label: string, parts: string[]][] = (['front', 'back', 'all'] as const).map((view) => {
  const names = BODY.filter((a) => a.view === view).flatMap((a) => !a.whole && a.lines.some((l) => l.name) ? a.lines.map((l) => l.name!).filter(Boolean) : [a.name])
  return [view === 'all' ? 'ALL OVER' : view.toUpperCase(), [...new Set(names)]]
})
export const ALL_PARTS = [...new Set(BODY_PARTS.flatMap(([, p]) => p))]

export const entriesOf = (r: Redesign): Entry[] => r.journal ?? []

/** The name a tag shows, or undefined once what it pointed to is gone. */
export function tagName(r: Redesign, t: JTag): string | undefined {
  if (t.kind === 'feel') return feelWord(t.id)
  if (t.kind === 'body') return t.id
  if (t.kind === 'sym') return r.items.find((x) => x.id === t.id)?.name
  return r.pats.find((p) => p.id === t.id)?.name
}

/** The color a tag's name is written in: a feeling's own color, otherwise its section's. */
export const tagColor = (t: JTag) => t.kind === 'feel' ? feelColor(t.id) : t.kind === 'pat' ? SECTIONS.patterns.color : SECTIONS.symptoms.color

/** An entry's tags that still point at something. */
export const liveTags = (r: Redesign, e: Entry) => e.tags.filter((t) => tagName(r, t) !== undefined)

export const sameTag = (a: JTag, b: JTag) => a.kind === b.kind && a.id === b.id

/** Adds a tag; the same tag again only picks up the word it came from. */
export function addTag(tags: JTag[], t: JTag): JTag[] {
  const old = tags.find((x) => sameTag(x, t))
  if (!old) return [...tags, t]
  return t.word && !old.word ? tags.map((x) => (x === old ? { ...x, word: t.word } : x)) : tags
}

export const saveEntry = (r: Redesign, e: Entry): Redesign => ({
  ...r, journal: [...entriesOf(r).filter((x) => x.id !== e.id), e].sort((a, b) => b.at.localeCompare(a.at)),
})
export const removeEntry = (r: Redesign, id: string): Redesign => ({ ...r, journal: entriesOf(r).filter((x) => x.id !== id) })

/** Something worth keeping: words, or at least a tag. */
export const hasContent = (e: Entry) => !!(e.text.trim() || e.title?.trim() || e.tags.length)

/** How many letters are wrong, missing, added or swapped between two words, up to max. */
function off(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1)
    }
    two = one; one = row
  }
  return one[b.length]
}
const wordsIn = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\u2019]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
/** Whether a word is what was typed: it has it inside, or it's a letter out (two in a long word): "pannel" is panel. */
function like(word: string, typed: string): boolean {
  if (word.includes(typed)) return true
  const max = typed.length >= 8 ? 2 : typed.length >= 4 ? 1 : 0
  return max > 0 && (off(word, typed, max) <= max || (word.length > typed.length && off(word.slice(0, typed.length), typed, max) <= max))
}

/** The entries with every word typed, in the title, the writing or the tags, newest first. */
export function findEntries(r: Redesign, es: Entry[], typed: string): Entry[] {
  const qs = wordsIn(typed)
  if (!qs.length) return es
  return es.filter((e) => {
    const ws = wordsIn([e.title ?? '', e.text, ...liveTags(r, e).map((t) => tagName(r, t)!)].join(' '))
    return qs.every((q) => ws.some((w) => like(w, q)))
  })
}

/** The entries with a tag, newest first. */
export const entriesWith = (r: Redesign, t: Pick<JTag, 'kind' | 'id'>) => entriesOf(r).filter((e) => e.tags.some((x) => x.kind === t.kind && x.id === t.id))

/** The first letters of a text, stopping at a space so no word is split (unless the first word is longer than that). */
const cut = (t: string, max: number) => { const s = t.slice(0, max); const i = /\s/.test(t[max] ?? ' ') ? -1 : s.lastIndexOf(' '); return (i > 0 ? s.slice(0, i) : s).trimEnd() }

/** The name a row shows: the title, or else the start of the writing. */
export function entryName(e: Entry): string {
  if (e.title?.trim()) return e.title.trim()
  const first = e.text.trim().split('\n')[0] ?? ''
  return first.length > 40 ? `${cut(first, 38)}…` : first || 'Untitled'
}

/** A line of the writing to show under the name: around the tagged word when there is one, else the start. */
export function snippet(e: Entry, word?: string, max = 60): string {
  const text = e.text.trim().replace(/\s+/g, ' ')
  if (!e.title?.trim() && !word) {
    const rest = text.slice(entryName(e).replace(/…$/, '').length).trim()
    return rest.length > max ? `${cut(rest, max - 2)}…` : rest
  }
  const at = word ? text.toLowerCase().indexOf(word.toLowerCase()) : -1
  if (at < 0) return text.length > max ? `${cut(text, max - 2)}…` : text
  // start at the beginning of the sentence the word is in, if that's close
  const before = text.slice(0, at)
  const stop = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '))
  const sentenceStart = stop >= 0 && at - stop < max / 2
  const start = sentenceStart ? stop + 2 : Math.max(0, at - 20)
  const s = text.slice(start, start + max).trimStart()
  return `${start > 0 && !sentenceStart ? '…' : ''}${s.trimEnd()}${start + max < text.length ? '…' : ''}`
}

/** Where the tagged words sit in the writing, for their underlines: every place each one shows up, no overlaps. */
export function marks(text: string, tags: JTag[]): { from: number; to: number; tag: JTag }[] {
  const low = text.toLowerCase()
  const found: { from: number; to: number; tag: JTag }[] = []
  for (const tag of tags) {
    const w = tag.word?.trim().toLowerCase()
    if (!w) continue
    for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) found.push({ from: i, to: i + w.length, tag })
  }
  found.sort((a, b) => a.from - b.from || b.to - a.to)
  const out: typeof found = []
  for (const m of found) if (!out.length || m.from >= out[out.length - 1].to) out.push(m)
  return out
}

const stem = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '')
const SKIP = new Set(['and', 'of', 'my', 'the', 'left', 'right', 'a', 'whole', 'all'])

/** Body parts a few words could mean: "left eye" is Eyes, "shoulders" is Neck and shoulders. */
export function partsFor(words: string): string[] {
  const exact = ALL_PARTS.find((p) => norm(p) === norm(words))
  if (exact) return [exact]
  const ws = words.split(/\s+/).map(stem).filter((w) => w && !SKIP.has(w))
  return ALL_PARTS.filter((p) => p.split(/\s+/).map(stem).some((x) => !SKIP.has(x) && ws.includes(x)))
}

/** An event made from an entry: its symptoms, feelings and (first) pattern, with the writing and any body parts as its note. */
export function eventFrom(r: Redesign, e: Entry, base: Ev): Ev {
  const tags = liveTags(r, e)
  const pat = tags.find((t) => t.kind === 'pat')?.id
  // An event has nowhere for a body part on its own, so those go in its note.
  const body = tags.filter((t) => t.kind === 'body').map((t) => t.id).join(', ')
  const note = [e.title?.trim(), e.text.trim(), body && `In my body: ${body}`].filter(Boolean).join('\n')
  return {
    ...base,
    at: e.at,
    ...(pat ? { pat } : {}),
    symptoms: tags.filter((t) => t.kind === 'sym').map((t) => ({ id: t.id })),
    felt: tags.filter((t) => t.kind === 'feel').map((t) => t.id),
    ...(note ? { note } : {}),
  }
}

/** Every tag used in the journal, once each, by kind (for the list's filter). */
export function tagsInUse(r: Redesign): JTag[] {
  const out: JTag[] = []
  for (const e of entriesOf(r)) for (const t of liveTags(r, e)) if (!out.some((x) => sameTag(x, t))) out.push({ kind: t.kind, id: t.id })
  return out
}

export const tagKey = (t: Pick<JTag, 'kind' | 'id'>) => `${t.kind}|${t.id}`
export const keyTag = (k: string): Pick<JTag, 'kind' | 'id'> => { const i = k.indexOf('|'); return { kind: k.slice(0, i) as JKind, id: k.slice(i + 1) } }
