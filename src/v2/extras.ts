import { newId } from '../model'

export type TimerStyle = 'Pie' | 'Bar' | 'Dots' | 'Ring'
export interface SetStep { id: string; name: string; min: number; color: string }
export interface TimerPrefs { style: TimerStyle; color: string; min: number; sec: number; steps: SetStep[]; rounds: number }

export interface RoutineStep { id: string; name: string; min: number }
export interface Routine { id: string; name: string; steps: RoutineStep[] }

export interface Meal { id: string; name: string; group: string; min: number }

export type Quality = 'well' | 'ok' | 'poorly'
export interface Night { id: string; date: string; bed?: string; wake?: string; quality?: Quality }
export interface SleepLists { cues: string[]; signs: string[]; needs: Record<string, string[]> }

export const defaultTimer = (): TimerPrefs => ({
  style: 'Pie', color: '#6E6A86', min: 5, sec: 0, rounds: 3,
  steps: [{ id: newId(), name: 'Do the thing', min: 20, color: '#6E6A86' }, { id: newId(), name: 'Rest', min: 5, color: '#56705F' }],
})

const steps = (xs: [string, number][]) => xs.map(([name, min]) => ({ id: newId(), name, min }))
export const defaultRoutines = (): Routine[] => [
  { id: newId(), name: 'Getting ready', steps: steps([['Drink water', 1], ['Meds', 1], ['Wash face', 3], ['Clothes on', 5], ['Shoes and keys', 2]]) },
  { id: newId(), name: 'Wind down', steps: steps([['Lights low', 1], ['Brush teeth', 3], ['Phone on charger', 1], ['Into bed', 5]]) },
]

export const MEAL_GROUPS = ['NO COOKING', 'MICROWAVE', 'ONE PAN']
const meals = (group: string, xs: [string, number][]) => xs.map(([name, min]) => ({ id: newId(), name, group, min }))
export const defaultMeals = (): Meal[] => [
  ...meals('NO COOKING', [['Yogurt and granola', 2], ['Sandwich', 5], ['Cereal', 2], ['Hummus and crackers', 2]]),
  ...meals('MICROWAVE', [['Leftovers', 3], ['Frozen burrito', 3], ['Rice and beans', 5]]),
  ...meals('ONE PAN', [['Scrambled eggs', 8], ['Quesadilla', 10], ['Pasta', 15]]),
]

export const NEED_GROUPS = ['ROOM', 'BODY', 'MIND']
export const defaultSleep = (): SleepLists => ({
  cues: ['Warm shower', 'Lights low', 'Reading', 'Same bedtime'],
  signs: ['Yawning', 'Heavy eyes', 'Rereading lines'],
  needs: { ROOM: ['Dark', 'Cool', 'Quiet'], BODY: ['Weighted blanket', 'Soft pajamas'], MIND: ['Brown noise', 'Nothing left to do'] },
})

export const QUALITY: { value: Quality; label: string }[] = [{ value: 'well', label: 'Slept well' }, { value: 'ok', label: 'Slept OK' }, { value: 'poorly', label: 'Slept poorly' }]

/** Today's date on this device, for routine steps that fade until tomorrow. */
export const today = () => new Date().toLocaleDateString('en-CA')
