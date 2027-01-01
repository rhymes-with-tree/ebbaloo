import { newId } from '../model'

export type TimerStyle = 'Pie' | 'Bar' | 'Dots' | 'Ring'
export interface SetStep { id: string; name: string; min: number; color: string }
export interface TimerPrefs { style: TimerStyle; color: string; min: number; sec: number; steps: SetStep[]; rounds: number }

/** One step of a routine. link is a page elsewhere in the app it opens (Birdsong, a saved melody, Breathe, a sound...). */
export interface RoutineStep { id: string; name: string; min: number; link?: { name: string; id?: string } }
export interface Routine { id: string; name: string; steps: RoutineStep[] }

export interface Meal { id: string; name: string; group: string; min: number }

export type Quality = 'well' | 'ok' | 'poorly'
export interface Night { id: string; date: string; bed?: string; wake?: string; quality?: Quality; note?: string }
export interface SleepLists { cues: string[]; signs: string[]; needs: Record<string, string[]> }

export const defaultTimer = (): TimerPrefs => ({
  style: 'Pie', color: '#6E6A86', min: 5, sec: 0, rounds: 3,
  steps: [{ id: newId(), name: 'Do the thing', min: 20, color: '#6E6A86' }, { id: newId(), name: 'Rest', min: 5, color: '#56705F' }],
})

const steps = (xs: [string, number][]) => xs.map(([name, min]) => ({ id: newId(), name, min }))
export const defaultRoutines = (): Routine[] => [
  { id: newId(), name: 'Getting ready', steps: steps([['Drink water', 1], ['Meds', 1], ['Wash face', 3], ['Brush teeth', 3], ['Clothes on', 5], ['Shoes and keys', 2]]) },
  { id: newId(), name: 'Wind down', steps: steps([['Lights low', 1], ['Brush teeth', 3], ['Phone on charger', 1], ['Into bed', 5]]) },
]

/**
 * Brushing teeth belongs in the morning as well as the evening (Stellyn, 2026-12-25). An app whose routines were saved
 * before then gets it once, after Wash face, in a routine still called Getting ready that has no teeth step yet.
 * Nothing else changes, and if they take it out again it stays out.
 */
export function morningTeeth(rs: Routine[] | undefined): Routine[] | undefined {
  const morning = rs?.find((x) => x.name.trim().toLowerCase() === 'getting ready')
  if (!rs || !morning || morning.steps.some((s) => /teeth/i.test(s.name))) return rs
  const at = morning.steps.findIndex((s) => s.name.trim().toLowerCase() === 'wash face')
  const steps = [...morning.steps]
  steps.splice(at >= 0 ? at + 1 : steps.length, 0, { id: newId(), name: 'Brush teeth', min: 3 })
  return rs.map((x) => (x === morning ? { ...x, steps } : x))
}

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

// ---------- Sensory ----------

export const SENSE_NAMES = ['Sound', 'Light', 'Touch', 'Smell', 'Taste', 'Motion', 'Body', 'Inside'] as const
export type SenseName = (typeof SENSE_NAMES)[number]
/**
 * What each sense is called on screen. The ids above are what's saved, so they never change;
 * only these words do. Three have their real name too, shown small under the short one.
 */
export const SENSE_LABEL: Record<SenseName, string> = { Sound: 'Sound', Light: 'Visual', Touch: 'Touch', Smell: 'Smell', Taste: 'Taste', Motion: 'Balance', Body: 'Pressure', Inside: 'Inner signals' }
export const SENSE_REAL: Partial<Record<SenseName, string>> = { Motion: 'vestibular', Body: 'proprioception', Inside: 'interoception' }
/** The on-screen word for a saved sense id. Anything unknown is shown as it is. */
export const senseLabel = (s: string) => SENSE_LABEL[s as SenseName] ?? s
export type Side = 'seek' | 'avoid'
/** One thing a sense seeks or avoids. An avoided one marked as a trigger names that trigger's item. */
/** Opt-in: a Seek item ticked as a tool names that tool's item; an Avoid item ticked as a trigger names that trigger's item. */
export interface SenseEntry { id: string; sense: SenseName; side: Side; name: string; trigger?: string; tool?: string }
/** levels: how sensitive each sense is, 0 (not at all) to 4 (very). */
export interface Sensory { levels: Record<SenseName, number>; items: SenseEntry[]
  /** The senses whose level the person has picked. Every level starts at 2, which says nothing until it's picked. */
  set?: SenseName[] }
/** Whether a sense's level was picked. Data from before this was kept: any level but the starting one was. */
export const levelSet = (s: Sensory, n: SenseName) => !!s.set?.includes(n) || s.levels[n] !== 2
export const setLevel = (s: Sensory, n: SenseName, level: number): Sensory =>
  ({ ...s, levels: { ...s.levels, [n]: Math.max(0, Math.min(4, level)) }, set: [...(s.set ?? []).filter((x) => x !== n), n] })

const OLD_SENSE: Record<string, SenseName> = { sight: 'Light', sound: 'Sound', touch: 'Touch', taste: 'Taste', smell: 'Smell', balance: 'Motion', body: 'Body', inside: 'Inside' }
const tidy = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/\bi\b/g, 'I')

/** Likes become Seek and dislikes Avoid, from the older My Senses page. */
export function sensoryFrom(old: { sense: string; name: string; pref?: 'like' | 'dislike'; hidden?: boolean }[]): Sensory {
  const levels = Object.fromEntries(SENSE_NAMES.map((s) => [s, 2])) as Record<SenseName, number>
  const items: SenseEntry[] = []
  for (const x of old) {
    const sense = OLD_SENSE[x.sense]
    if (!sense || !x.pref || x.hidden) continue
    items.push({ id: newId(), sense, side: x.pref === 'like' ? 'seek' : 'avoid', name: tidy(x.name) })
  }
  return { levels, items }
}

// ---------- Values ----------

/** The value cards, in the order they come up. The first 24 were the whole deck before the four-step sort. */
export const VALUE_CARDS: [string, string][] = [
  ['Curiosity', 'Learning, exploring'], ['Kindness', 'Toward others and myself'], ['Creativity', 'Making things'],
  ['Connection', 'Being close to people'], ['Rest', 'Recovery without guilt'], ['Honesty', 'Being true'],
  ['Adventure', 'New experiences'], ['Order', 'Calm, tidy spaces'], ['Independence', 'Doing things my way'],
  ['Fairness', 'Everyone treated right'], ['Fun', 'Play and joy'], ['Health', 'Caring for my body'],
  ['Nature', 'Being outside'], ['Belonging', 'Being part of something'], ['Courage', 'Doing hard things'],
  ['Growth', 'Getting better at things'], ['Peace', 'Quiet and calm'], ['Beauty', 'Noticing lovely things'],
  ['Justice', 'Standing up for what is right'], ['Loyalty', 'Sticking with my people'], ['Humor', 'Laughing'],
  ['Self-respect', 'Treating myself well'], ['Contribution', 'Helping out'], ['Authenticity', 'Being myself'],
  ['Acceptance', 'Taking people as they are'], ['Accuracy', 'Getting things right'], ['Achievement', 'Getting things done'],
  ['Caring', 'Looking after others'], ['Challenge', 'Stretching myself'], ['Comfort', 'Feeling at ease'],
  ['Commitment', 'Keeping my word'], ['Community', 'People around me'], ['Compassion', 'Feeling for others'],
  ['Cooperation', 'Working together'], ['Dependability', 'People can count on me'], ['Duty', 'Doing my part'],
  ['Ease', 'Life not being a struggle'], ['Faith', 'What I believe in'], ['Family', 'My people at home'],
  ['Fitness', 'Moving my body'], ['Flexibility', 'Rolling with changes'], ['Forgiveness', 'Letting go of hurt'],
  ['Freedom', 'Choosing for myself'], ['Friendship', 'Close friends'], ['Generosity', 'Giving freely'],
  ['Gratitude', 'Noticing the good'], ['Home', 'A place that feels mine'], ['Hope', 'Looking forward'],
  ['Influence', 'Having a say'], ['Knowledge', 'Knowing things deeply'], ['Love', 'Loving and being loved'],
  ['Meaningful work', 'Work that matters to me'], ['Mindfulness', 'Being here now'], ['Moderation', 'Not too much'],
  ['Money', 'Having enough'], ['Openness', 'Room for new ideas'], ['Passion', 'Caring deeply about things'],
  ['Patience', 'Waiting calmly'], ['Pets', 'Animals in my life'], ['Purpose', 'A reason to get up'],
  ['Reason', 'Thinking things through'], ['Recognition', 'Being seen for what I do'], ['Respect', 'Treating others well'],
  ['Responsibility', 'Owning my choices'], ['Romance', 'Love and closeness'], ['Routine', 'Knowing what comes next'],
  ['Safety', 'Feeling secure'], ['Self-acceptance', 'Liking myself as I am'], ['Self-control', 'Choosing what I do'],
  ['Self-expression', 'Showing who I am'], ['Simplicity', 'Less is more'], ['Skill', 'Being good at something'],
  ['Solitude', 'Time alone'], ['Special interests', 'Diving deep into what I love'], ['Spirituality', 'Something bigger than me'],
  ['Stability', 'A life that stays steady'], ['Tradition', 'Old ways that matter'], ['Wisdom', 'Seeing what matters'],
]
export type Sort = 'very' | 'some' | 'not'
/** x and y place the value's dot on the bullseye, from -1 to 1 (0, 0 is the center). */
export interface MyValue { name: string; why?: string; looks?: string; now?: string; step?: string; /** Feelings that go with it, by feeling key. */ feelings?: string[]; x?: number; y?: number }
/**
 * sort: each card's pile. mine: what My values shows; after the four-step sort, the top five in order
 * first. ten: the top ten picked in step 2. five: the top five in order from step 3.
 */
export interface Values { sort: Record<string, Sort>; mine: MyValue[]; ten?: string[]; five?: string[]
  /** The top five while they're still being picked, before Next. */
  picking?: string[] }

// ---------- My Practice ----------

/** days: which days it's due, 0 = Monday to 6 = Sunday. */
export interface Exercise { id: string; name: string; group: string; summary?: string; how: string[]; reps?: number; notes?: string; days: number[]
  /** A DBT/ACT skill added to practice: its page opens the skill. */
  skill?: string }
export interface Practice { exs: Exercise[]; done: Record<string, string[]> }
export const PRACTICE_GROUPS = ['PHYSICAL THERAPY', 'THERAPY']
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** Monday-first weekday of a date. */
export const weekday = (d = new Date()) => (d.getDay() + 6) % 7
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** This week's dates, Monday to Sunday. */
export function thisWeek(now = new Date()): string[] {
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - weekday(now))
  return Array.from({ length: 7 }, (_, i) => ymd(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)))
}

// ---------- Feelings Wheel ----------

/**
 * Eight core feelings. Each has six columns of words that go from a little (inside) to a lot (outside),
 * so the wheel shows how strong a feeling is as well as which one.
 */
export type Strengths = [little: string, some: string, lot: string]
export const WHEEL: { core: string; color: string; cols: Strengths[] }[] = [
  { core: 'Happy', color: '#D4A957', cols: [['Pleased', 'Glad', 'Thrilled'], ['Content', 'Cheerful', 'Joyful'], ['Hopeful', 'Optimistic', 'Inspired'], ['Playful', 'Silly', 'Giddy'], ['Grateful', 'Thankful', 'Moved'], ['Proud', 'Confident', 'Triumphant']] },
  { core: 'Sad', color: '#6C7FA0', cols: [['Down', 'Low', 'Hopeless'], ['Lonely', 'Isolated', 'Abandoned'], ['Let down', 'Disappointed', 'Crushed'], ['Tired', 'Drained', 'Empty'], ['Hurt', 'Wounded', 'Heartbroken'], ['Wistful', 'Sorrowful', 'Grieving']] },
  { core: 'Scared', color: '#8A6A9C', cols: [['Uneasy', 'Nervous', 'Panicky'], ['Unsure', 'Worried', 'Dreading'], ['Tense', 'Anxious', 'Terrified'], ['Watchful', 'Unsafe', 'Threatened'], ['Jittery', 'Overloaded', 'Overwhelmed'], ['Shy', 'Insecure', 'Helpless']] },
  { core: 'Angry', color: '#B5523F', cols: [['Bugged', 'Frustrated', 'Furious'], ['Annoyed', 'Fed up', 'Raging'], ['Irritated', 'Cross', 'Livid'], ['Bothered', 'Resentful', 'Hostile'], ['Peeved', 'Jealous', 'Bitter'], ['Grumpy', 'Mad', 'Exploding']] },
  { core: 'Calm', color: '#7FA47A', cols: [['Okay', 'Settled', 'Serene'], ['Rested', 'Relaxed', 'Peaceful'], ['Comfy', 'Cozy', 'Snug'], ['Safe', 'Secure', 'Protected'], ['Steady', 'Grounded', 'Centered'], ['Quiet', 'Still', 'Tranquil']] },
  { core: 'Surprised', color: '#C97F45', cols: [['Puzzled', 'Confused', 'Bewildered'], ['Curious', 'Interested', 'Fascinated'], ['Startled', 'Jumpy', 'Shocked'], ['Wowed', 'Amazed', 'Astonished'], ['Distracted', 'Disoriented', 'Lost'], ['Jolted', 'Stunned', 'Speechless']] },
  { core: 'Ashamed', color: '#9C7A8A', cols: [['Awkward', 'Embarrassed', 'Humiliated'], ['Bashful', 'Exposed', 'Mortified'], ['Sheepish', 'Guilty', 'Remorseful'], ['Small', 'Inadequate', 'Worthless'], ['Clumsy', 'Foolish', 'Ridiculed'], ['Left out', 'Rejected', 'Excluded']] },
  { core: 'Disgusted', color: '#7C8A4E', cols: [['Put off', 'Grossed out', 'Revolted'], ['Icky', 'Repelled', 'Sickened'], ['Critical', 'Judgmental', 'Appalled'], ['Squeamish', 'Queasy', 'Nauseated'], ['Meh', 'Disdainful', 'Loathing'], ['Hesitant', 'Avoidant', 'Horrified']] },
]
/** The column a word sits in, so its page can show the words close to it. */
export const wordCol = (core: string, word: string) => WHEEL.find((w) => w.core === core)?.cols.find((c) => c.includes(word))
/**
 * What someone notes about one feeling word, keyed core:word. body is their own words for where they feel it, bodyItems
 * the Scan items; from is what it can come from (triggers, or things they seek), tools what helps. All but body are item ids.
 */
export interface FeelingNote { body?: string; bodyItems?: string[]; from?: string[]; tools?: string[] }
export interface FeelingLog { id: string; at: string; word: string; core: string }
export const dayOf = (iso: string) => ymd(new Date(iso))
