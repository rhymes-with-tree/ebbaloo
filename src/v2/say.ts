import type { SenseName } from './extras'

const lower = (s: string) => (/^[A-Z][^A-Z]/.test(s) && !/^I\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)
const VERBS = /^(lie|sit|take|go|get|drink|eat|walk|rest|breathe|listen|stretch|move|leave|stop|close|turn|put|wear|be|have|use|call|talk|text|write|read|watch|hold|hug|sleep|wait|step)\b/i
const ONE = /\b(room|pack|blanket|nap|snack|reliever|break|walk|hug|shower|bath|minute|moment|drink|pillow|hat|hoodie|fan|chair|bed|routine)$/i

/** "I need headphones." "I need a dark room." "I need to lie down." */
export function needLine(tool: string) {
  const t = lower(tool.trim())
  if (VERBS.test(t)) return `I need to ${t}.`
  if (ONE.test(t) && !/^(a|an|the|my|some|more|less|no)\b/i.test(t)) return `I need ${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}.`
  return `I need ${t}.`
}

const TOO: Partial<Record<SenseName, string>> = { Sound: 'It’s too loud.', Light: 'It’s too bright.', Smell: 'The smell is too strong.' }
/** Ways to say a cause: plainly by its sense ("It's too loud."), or by its name ("Loud restaurant."). */
export const causeLines = (name: string, sense?: SenseName) => [...(sense && TOO[sense] ? [TOO[sense]] : []), `${name.trim()}.`]

/** The feeling, then whatever was picked, each on its own line with a gap between. */
export const sayIt = (word: string, lines: string[]) => [`I feel ${lower(word)}${lines.length ? '.' : ''}`, ...lines].join('\n\n')
