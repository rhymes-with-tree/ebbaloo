import type { ShapeId } from './body'

/** Where a Scan item sits on the body: a part of it, or 'all' for all over. */
export type ScanPlace = ShapeId | 'all'

/** What each part of the body is called on Scan. */
export const PLACE_NAMES: Record<ScanPlace, string> = {
  head: 'Head', neck: 'Neck and throat', chest: 'Chest', belly: 'Stomach', pelvis: 'Lower belly',
  arms: 'Arms and hands', legs: 'Legs and feet', all: 'All over',
}

export const EVERY: ScanPlace[] = ['head', 'neck', 'chest', 'belly', 'pelvis', 'arms', 'legs', 'all']

/**
 * The starter In my body items and where they show. Things that can be anywhere (Pain, Itchy...) show on every part
 * as well as All over. Anything else, and anything the person adds, shows under All over.
 */
const PLACES: Record<string, ScanPlace[]> = {
  breathing: ['chest'], heartbeat: ['chest'],
  hungry: ['belly'], thirsty: ['neck'], bathroom: ['pelvis'],
  sleepy: ['head', 'all'], fatigued: ['all'],
  'need to move': ['legs', 'arms', 'all'], 'need to be still': ['all'], 'need to curl up': ['all'],
  'muscle tension': EVERY, pain: EVERY, pressure: EVERY, numb: EVERY, tingling: EVERY, itchy: ['all'], buzzy: ['all'],
  clothing: ['all'], 'furniture texture': ['all'],
}

export function scanPlaces(name: string): ScanPlace[] {
  return PLACES[name.trim().toLowerCase()] ?? ['all']
}

/** Whether it can be in more than one place, so the log asks where. Something the person added could be anywhere. */
export const canAskWhere = (name: string) => { const ps = PLACES[name.trim().toLowerCase()]; return !ps || ps.length > 1 }

/** "Pain · Head", "Pain · Head (severe)", or just "Loud". */
export const scanName = (name: string, m: { at?: ScanPlace; sev?: string }) => `${name}${m.at ? ` · ${PLACE_NAMES[m.at]}` : ''}${m.sev ? ` (${m.sev})` : ''}`

/** Is this the In my body group (the one shown as the body)? */
export const isBodyGroup = (group: string) => /\bbody\b/i.test(group)
