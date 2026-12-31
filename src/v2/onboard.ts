import type { Onboard, Redesign } from './data'
import { today } from './extras'
import type { SectionId } from './theme'

/** One stepping stone: a part of the app that joins Home on its own visit, with the one question it asks. */
export interface Stone { id: string; label: string; sections: SectionId[]; color: SectionId }

/** The stones in order (Stellyn, 2026-12-23: one feature a visit, guided by a question, with stones to show how far you've got). */
export const STONES: Stone[] = [
  { id: 'track', label: 'Track', sections: ['patterns', 'events', 'tools'], color: 'events' },
  { id: 'scan', label: 'Scan', sections: ['scan', 'triggers', 'symptoms', 'life'], color: 'scan' },
  { id: 'tools', label: 'Tools', sections: [], color: 'tools' },
  { id: 'calm', label: 'Calm', sections: ['words', 'stim', 'timer', 'skills'], color: 'stim' },
  { id: 'daily', label: 'Daily', sections: ['routines', 'meals', 'sleep', 'life'], color: 'sleep' },
  { id: 'senses', label: 'Senses', sections: ['sensory', 'feelings', 'journal'], color: 'sensory' },
  { id: 'me', label: 'Me', sections: ['values', 'favorites', 'practice', 'skills'], color: 'favorites' },
]

/** Still on the first-visit questions (what to track, how to start). */
export const onFirstVisit = (o?: Onboard) => !!o && !o.done && !o.day

/** The Home tiles a new person hasn't reached yet. Nothing is hidden once the steps are done. */
export function notYet(o?: Onboard): SectionId[] {
  if (!o || o.done || o.again) return []
  return STONES.slice(o.step + 1).flatMap((s) => s.sections)
}

/** A new day brings the next stone. The same day brings nothing new. */
export function onVisit(o: Onboard, day = today()): Onboard {
  if (o.done || !o.day || o.day === day) return o
  return next({ ...o, day })
}

/** Moves to the next stone now, or ends the steps after the last one. */
export function next(o: Onboard): Onboard {
  const step = o.step + 1
  return step >= STONES.length ? { ...o, step: STONES.length - 1, done: true } : { ...o, step }
}

/** The first-visit answers: A little at a time starts the stones today; Everything now ends the steps. */
export function started(o: Onboard, allNow: boolean, day = today()): Onboard {
  const { was: _, ...rest } = o
  return allNow ? { ...rest, day, step: STONES.length - 1, done: true } : { ...rest, day, step: 0 }
}

/** The question today's stone still has to ask, if any. */
export function question(o?: Onboard): Stone | null {
  if (!o || o.done || !o.day) return null
  const s = STONES[o.step]
  return o.asked?.includes(s.id) ? null : s
}

export const asked = (r: Redesign, id: string): Redesign => r.onboard ? { ...r, onboard: { ...r.onboard, asked: [...(r.onboard.asked ?? []), id] } } : r

/** Starts the steps over for someone who already uses the app, without touching anything they've made. */
export const restart = (r: Redesign): Redesign => ({
  ...r, onboard: { step: 0, day: '', again: true, ...(r.onboard ? { was: r.onboard } : {}) },
})

/** Leaves the steps opened from Backup, with everything as it was. */
export function stopAgain(r: Redesign): Redesign {
  const { onboard, ...rest } = r
  return onboard?.was ? { ...rest, onboard: onboard.was } : rest
}
