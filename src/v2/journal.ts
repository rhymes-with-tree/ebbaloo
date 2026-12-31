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
  const names = BODY.filter((a) => a.view === view).flatMap((a) => a.lines.some((l) => l.name) ? a.lines.map((l) => l.name!).filter(Boolean) : [a.name])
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

/** The entries with a tag, newest first. */
export const entriesWith = (r: Redesign, t: Pick<JTag, 'kind' | 'id'>) => entriesOf(r).filter((e) => e.tags.some((x) => x.kind === t.kind && x.id === t.id))

/** The name a row shows: the title, or else the start of the writing. */
export function entryName(e: Entry): string {
  if (e.title?.trim()) return e.title.trim()
  const first = e.text.trim().split('\n')[0] ?? ''
  return first.length > 40 ? `${first.slice(0, 38).trimEnd()}…` : first || 'Untitled'
}

/** A line of the writing to show under the name: around the tagged word when there is one, else the start. */
export function snippet(e: Entry, word?: string, max = 60): string {
  const text = e.text.trim().replace(/\s+/g, ' ')
  if (!e.title?.trim() && !word) {
    const rest = text.slice(entryName(e).replace(/…$/, '').length).trim()
    return rest.length > max ? `${rest.slice(0, max - 2).trimEnd()}…` : rest
  }
  const at = word ? text.toLowerCase().indexOf(word.toLowerCase()) : -1
  if (at < 0) return text.length > max ? `${text.slice(0, max - 2).trimEnd()}…` : text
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

/** An event made from an entry: its symptoms, feelings and (first) pattern, with the writing as its note. */
export function eventFrom(r: Redesign, e: Entry, base: Ev): Ev {
  const tags = liveTags(r, e)
  const pat = tags.find((t) => t.kind === 'pat')?.id
  const note = [e.title?.trim(), e.text.trim()].filter(Boolean).join('\n')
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
