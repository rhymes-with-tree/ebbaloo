import type { SenseName } from './extras'
import type { SoundId } from './sound'

/** The sound or stim a Sensory item names, if any, so it can play in place. */
export function playable(name: string, sense?: SenseName): { sound: SoundId; color?: number } | { stim: string } | null {
  const n = name.toLowerCase()
  if (/deep brown/.test(n)) return { sound: 'noise', color: 92 }
  if (/brown noise/.test(n)) return { sound: 'noise', color: 70 }
  if (/pink noise/.test(n)) return { sound: 'noise', color: 40 }
  // Only these names: "Crowd noise" or "Background noise" isn't a noise to play.
  if (/^(white )?noise$/.test(n.trim())) return { sound: 'noise', color: 0 }
  if (/ocean|waves/.test(n)) return { sound: 'ocean' }
  if (/\bfan\b/.test(n)) return { sound: 'fan' }
  if (/heartbeat/.test(n)) return { sound: 'heartbeat' }
  // Only as sounds: rain on skin or the smell of a campfire isn't something to play.
  if (sense === 'Sound') {
    if (/\brain/.test(n)) return { sound: 'rain' }
    if (/\b(camp|bon)?fires?\b|fireplace|crackl/.test(n)) return { sound: 'fire' }
    if (/purr/.test(n)) return { sound: 'purr' }
    if (/binaural/.test(n)) return { sound: 'binaural' }
  }
  if (/breath/.test(n)) return { stim: 'breathe' }
  if (/bubble/.test(n)) return { stim: 'bubbles' }
  if (/firefl/.test(n)) return { stim: 'fireflies' }
  if (/raindrop|dropophone|birdsong/.test(n)) return { stim: 'drops' }
  if (/ripple/.test(n)) return { stim: 'ripples' }
  if (/spin/.test(n)) return { stim: 'spin' }
  return null
}
