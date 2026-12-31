import { WHEEL } from './extras'
import { feelKey, feelNamed, feelWord, feltLog, type Redesign } from './data'

/** What each word on the Feelings Wheel means, in a few plain words. */
export const MEANING: Record<string, string> = {
  Happy: 'Feeling good', Sad: 'Heavy, or like something is missing', Scared: 'Sensing danger, or that something could go wrong', Angry: 'Something feels wrong or unfair',
  Calm: 'Quiet inside, with nothing pulling at me', Surprised: 'Something I didn\'t expect', Ashamed: 'Like something is wrong with me', Disgusted: 'Strongly wanting to get away from something gross or wrong',

  Pleased: 'Happy with how something went', Glad: 'Happy that something happened', Thrilled: 'So happy and excited I could burst',
  Content: 'Happy with things as they are', Cheerful: 'Bright and in a good mood', Joyful: 'Full of deep happiness',
  Hopeful: 'Thinking something good could happen', Optimistic: 'Expecting things to go well', Inspired: 'Full of ideas and wanting to act on them',
  Playful: 'Wanting to have fun and joke around', Silly: 'Goofy, not serious at all', Giddy: 'So happy I feel light and laugh easily',
  Grateful: 'Noticing the good things I have', Thankful: 'Glad about what someone did for me', Moved: 'Deeply touched, maybe close to tears',
  Proud: 'Happy about something I did or who I am', Confident: 'Sure that I can do it', Triumphant: 'Like I won after a hard fight',

  Down: 'A bit sad, with less energy', Low: 'Sad and flat, and not much helps', Hopeless: 'Like things can\'t get better',
  Lonely: 'Wanting connection I don\'t have', Isolated: 'Cut off from other people', Abandoned: 'Left by someone I counted on',
  'Let down': 'Someone didn\'t do what I counted on', Disappointed: 'Sad that something wasn\'t what I hoped', Crushed: 'So disappointed it flattens me',
  Tired: 'Low on energy and needing rest', Drained: 'Like my energy was used up', Empty: 'Like there is nothing left inside',
  Hurt: 'Pained by what someone said or did', Wounded: 'Hurt deeply, in a way that lasts', Heartbroken: 'Overcome by losing someone or something I love',
  Wistful: 'A soft, sad longing for something', Sorrowful: 'Full of deep sadness', Grieving: 'In pain over a loss',

  Uneasy: 'Something feels a little off', Nervous: 'Worried and shaky about what\'s coming', Panicky: 'Sudden strong fear that is hard to control',
  Unsure: 'Not knowing what is right or what will happen', Worried: 'Thinking about what could go wrong', Dreading: 'Really not wanting something that\'s coming',
  Tense: 'Tight and unable to relax', Anxious: 'Worry that stays, often felt in the body', Terrified: 'As scared as I can be',
  Watchful: 'On the lookout for something bad', Unsafe: 'Like I could be harmed', Threatened: 'Like someone or something is against me',
  Jittery: 'Shaky and unable to settle', Overloaded: 'Too much coming in at once', Overwhelmed: 'Too much to handle, so I can\'t cope',
  Shy: 'Nervous around people', Insecure: 'Doubting that I\'m good enough', Helpless: 'Like nothing I do will change it',

  Bugged: 'Something small keeps bothering me', Frustrated: 'Stuck, and it isn\'t working', Furious: 'Extremely angry',
  Annoyed: 'A little angry about something', 'Fed up': 'Done putting up with it', Raging: 'Anger that feels out of control',
  Irritated: 'Everything is getting on my nerves', Cross: 'Angry and short with people', Livid: 'So angry I can hardly speak',
  Bothered: 'Something isn\'t sitting right', Resentful: 'Still angry about being treated unfairly', Hostile: 'Ready to fight or push people away',
  Peeved: 'Mildly annoyed by something someone did', Jealous: 'Afraid of losing what I have to someone else', Bitter: 'Old anger and hurt that won\'t leave',
  Grumpy: 'In a bad mood, easily annoyed', Mad: 'Angry at someone or something', Exploding: 'Anger bursting out of me',

  Okay: 'Fine, not bad', Settled: 'Things have calmed down inside', Serene: 'Deeply calm and clear',
  Rested: 'I have my energy back', Relaxed: 'Loose, with nothing to brace for', Peaceful: 'Quiet and free of worry',
  Comfy: 'My body feels good where it is', Cozy: 'Warm, soft and comfortable', Snug: 'Warmly tucked in and held',
  Safe: 'Nothing can hurt me here', Secure: 'Sure that I\'ll be okay', Protected: 'Someone or something is keeping me safe',
  Steady: 'Even, not easily shaken', Grounded: 'Connected to my body and to right now', Centered: 'Balanced and clear about what matters',
  Quiet: 'Not much noise inside', Still: 'No need to move or do anything', Tranquil: 'Calm like flat water',

  Puzzled: 'Trying to work out something that doesn\'t fit', Confused: 'It doesn\'t make sense to me', Bewildered: 'So confused I don\'t know where to start',
  Curious: 'Wanting to know more', Interested: 'Something has my attention', Fascinated: 'So interested I can\'t look away',
  Startled: 'Made to jump by something sudden', Jumpy: 'Easily startled, on edge', Shocked: 'Hit hard by something I didn\'t see coming',
  Wowed: 'Impressed by something', Amazed: 'Very surprised, in a good way', Astonished: 'So surprised I can hardly believe it',
  Distracted: 'My attention keeps getting pulled away', Disoriented: 'Not sure where I am or what\'s going on', Lost: 'No idea where to go or what to do next',
  Jolted: 'Shaken by something sudden', Stunned: 'Too surprised to react', Speechless: 'So surprised I have no words',

  Awkward: 'Unsure how to act around people', Embarrassed: 'Uncomfortable that people noticed something', Humiliated: 'Made to feel tiny in front of others',
  Bashful: 'Shy when people pay attention to me', Exposed: 'Like people can see what I wanted to hide', Mortified: 'So embarrassed I want to disappear',
  Sheepish: 'A little embarrassed about something I did', Guilty: 'Bad about something I did', Remorseful: 'Deeply sorry and wanting to make it right',
  Small: 'Like I matter less than others', Inadequate: 'Like I\'m not good enough for this', Worthless: 'Like I have no value',
  Clumsy: 'Like I keep getting things wrong', Foolish: 'Like I should have known better', Ridiculed: 'Laughed at in a mean way',
  'Left out': 'Others are together and I\'m not included', Rejected: 'Turned away by someone', Excluded: 'Kept out on purpose',

  'Put off': 'Something makes me want to back away', 'Grossed out': 'Something is yucky', Revolted: 'So disgusted I have to get away',
  Icky: 'A yucky feeling on me or in me', Repelled: 'Pushed away by something unpleasant', Sickened: 'So disgusted or upset I feel ill',
  Critical: 'Noticing what\'s wrong with something', Judgmental: 'Deciding someone or something is bad', Appalled: 'Shocked by how wrong something is',
  Squeamish: 'Easily upset by things like blood or slime', Queasy: 'My stomach feels unsettled', Nauseated: 'Like I could throw up',
  Meh: 'Not interested, not impressed', Disdainful: 'Thinking something isn\'t worth respect', Loathing: 'Hating something intensely',
  Hesitant: 'Not sure I want to do it', Avoidant: 'Staying away so I don\'t have to deal with it', Horrified: 'Filled with shock and disgust',
}

/** What someone picks when there's a feeling but no word for it yet. It isn't on the wheel. */
export const CANT_TELL = feelKey('Not sure', "Can't tell yet")
/** "I feel tense", or for Can't tell yet, a sentence that makes sense. */
export const iFeel = (key: string) => (key === CANT_TELL ? "I can't tell what I feel yet" : `I feel ${feelWord(key).toLowerCase()}`)

/**
 * Wheel words that often go with what's noticed in Scan, to start from when nothing's been picked. They're offered, never
 * filled in: only the person knows.
 */
const OFTEN: Record<string, string[]> = {
  breathing: ['Anxious', 'Nervous', 'Relaxed'], heartbeat: ['Nervous', 'Anxious', 'Thrilled', 'Frustrated'],
  'need to move': ['Jittery', 'Frustrated', 'Playful'], 'need to be still': ['Overloaded', 'Tired', 'Quiet'], 'need to curl up': ['Unsafe', 'Overwhelmed', 'Hurt'],
  'muscle tension': ['Tense', 'Worried', 'Frustrated'], pain: ['Drained', 'Irritated', 'Worried'], pressure: ['Tense', 'Overwhelmed', 'Frustrated'],
  clothing: ['Irritated', 'Bugged', 'Overloaded'], 'furniture texture': ['Irritated', 'Icky', 'Comfy'],
  hungry: ['Grumpy', 'Irritated', 'Drained'], thirsty: ['Irritated', 'Tired'], bathroom: ['Uneasy', 'Nervous', 'Tense'],
  sleepy: ['Tired', 'Relaxed', 'Grumpy'], fatigued: ['Tired', 'Drained', 'Low'],
  numb: ['Empty', 'Stunned', 'Overwhelmed'], itchy: ['Irritated', 'Jittery'], buzzy: ['Jittery', 'Anxious', 'Giddy'], tingling: ['Nervous', 'Jittery', 'Thrilled'],
  hot: ['Irritated', 'Tired', 'Bothered'], humid: ['Irritated', 'Tired'], cold: ['Tense', 'Uneasy'], 'dry air': ['Bothered', 'Tired'],
  loud: ['Overloaded', 'Irritated', 'Jumpy'], 'background noise': ['Distracted', 'Irritated', 'Overloaded'],
  'too bright': ['Overloaded', 'Irritated', 'Tired'], 'too dim': ['Tired', 'Uneasy'], 'visual clutter': ['Distracted', 'Overwhelmed'],
  odors: ['Grossed out', 'Irritated', 'Queasy'], crowded: ['Overwhelmed', 'Tense', 'Unsafe'],
}
const ANY = ['Tense', 'Tired', 'Worried', 'Overloaded']
/** The words to offer for something in Scan, as feeling keys. */
export const mightBe = (name: string): string[] => (OFTEN[name.trim().toLowerCase()] ?? ANY).map(feelNamed).filter((k): k is string => !!k)

/**
 * A word to learn: one that hasn't been logged, given notes or already come up on a spin. Once every word has come up,
 * they start over. Returns the word's key and the list of spun words to save.
 */
export function newWord(r: Redesign, random = Math.random): { key: string; spun: string[] } {
  const all = WHEEL.flatMap((w) => w.cols.flat().map((x) => feelKey(w.core, x)))
  const known = new Set([...feltLog(r).map((x) => x.key), ...Object.keys(r.feelingNotes ?? {})])
  const spun = r.spun ?? []
  const fresh = all.filter((k) => !known.has(k) && !spun.includes(k))
  const again = all.filter((k) => k !== spun[spun.length - 1])
  const from = fresh.length ? fresh : again
  const key = from[Math.floor(random() * from.length)]
  return { key, spun: fresh.length ? [...spun, key] : [key] }
}
