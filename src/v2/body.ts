/** The tappable body: its areas, front and back, and the words for what can be happening in each. */

export type BodyView = 'front' | 'back'
export type ShapeId = 'head' | 'neck' | 'chest' | 'belly' | 'pelvis' | 'arms' | 'legs'

/**
 * One line of words, and the Symptoms group a word joins when it's logged. An area with more words than fit round
 * one circle (RING) opens to its lines first, by name, then to the words.
 */
export interface BodyLine { group: string; words: string[]; name?: string }
export interface BodyArea { id: string; name: string; view: BodyView | 'all'; shape?: ShapeId; lines: BodyLine[]
  /** Its named lines are only for finding words: the Journal still tags the whole area. */
  whole?: boolean }

/** The most words that fit round one circle. */
export const RING = 9

const JOINTS = { group: 'JOINTS AND SKIN', words: ['Joint pain', 'Stiff joints', 'Swollen joints'] }

/** Every word is a whole symptom on its own ("Stiff lower back", not "Stiff"), so it still makes sense in the log. */
export const BODY: BodyArea[] = [
  { id: 'head', name: 'Head', view: 'front', shape: 'head', lines: [
    { name: 'Head', group: 'HEAD', words: ['Headache', 'Throbbing head', 'Head pressure', 'Dizzy', 'Lightheaded', 'Foggy'] },
    { name: 'Eyes', group: 'SENSES', words: ['Light sensitive', 'Blurry vision', 'Aura', 'Eye strain', 'Dry eyes'] },
    { name: 'Ears', group: 'SENSES', words: ['Sound sensitive', 'Ringing ears', 'Ear pain', 'Blocked ears'] },
    { name: 'Face and jaw', group: 'HEAD', words: ['Tight jaw', 'Clenched teeth', 'Sinus pressure', 'Dry mouth', 'Flushed face'] },
  ] },
  { id: 'throat', name: 'Neck and throat', view: 'front', shape: 'neck', lines: [
    { group: 'BODY', words: ['Lump in throat', 'Sore throat', 'Hard to swallow', 'Hard to talk'] },
    { group: 'BODY', words: ['Stiff neck', 'Neck pain'] },
  ] },
  { id: 'chest', name: 'Chest', view: 'front', shape: 'chest', lines: [
    { group: 'BREATHING', words: ['Tight chest', 'Short of breath', 'Wheezing', 'Coughing'] },
    { group: 'BODY', words: ['Heart racing', 'Heart pounding', 'Heart fluttering'] },
    { group: 'BODY', words: ['Heartburn', 'Chest pain'] },
  ] },
  { id: 'belly', name: 'Stomach', view: 'front', shape: 'belly', lines: [
    { group: 'STOMACH', words: ['Nausea', 'Butterflies', 'Knot in stomach', 'Stomach cramps', 'Bloated'] },
    { group: 'STOMACH', words: ['Reflux', 'Hungry', 'Too full', 'No appetite'] },
  ] },
  { id: 'lower', name: 'Lower belly', view: 'front', shape: 'pelvis', lines: [
    { group: 'STOMACH', words: ['Need the bathroom', 'Bladder pressure', 'Gas'] },
    { group: 'STOMACH', words: ['Lower belly pain', 'Period pain'] },
  ] },
  { id: 'arms', name: 'Arms and hands', view: 'front', shape: 'arms', whole: true, lines: [
    { name: 'Pain and joints', group: 'JOINTS AND SKIN', words: ['Hand pain', 'Finger pain', 'Wrist pain', 'Elbow pain', 'Shoulder pain', ...JOINTS.words] },
    { name: 'How they feel', group: 'BODY', words: ['Shaky', 'Tingling hands', 'Numb hands', 'Sweaty palms', 'Cold hands', 'Fidgety hands'] },
  ] },
  { id: 'legs', name: 'Legs and feet', view: 'front', shape: 'legs', whole: true, lines: [
    { name: 'Pain and joints', group: 'JOINTS AND SKIN', words: ['Knee pain', 'Ankle pain', 'Foot pain', 'Leg cramps', ...JOINTS.words] },
    { name: 'How they feel', group: 'BODY', words: ['Restless legs', 'Heavy legs', 'Cold feet', 'Swollen feet', 'Tingling feet'] },
  ] },
  { id: 'headBack', name: 'Back of head', view: 'back', shape: 'head', lines: [
    { group: 'HEAD', words: ['Headache', 'Tension headache', 'Head pressure'] },
  ] },
  { id: 'shoulders', name: 'Neck and shoulders', view: 'back', shape: 'neck', lines: [
    { group: 'BODY', words: ['Stiff neck', 'Neck pain', 'Tense shoulders', 'Shoulder pain'] },
  ] },
  { id: 'upperBack', name: 'Upper back', view: 'back', shape: 'chest', lines: [
    { group: 'BODY', words: ['Upper back pain', 'Tight upper back'] },
  ] },
  { id: 'lowerBack', name: 'Lower back', view: 'back', shape: 'belly', lines: [
    { group: 'BODY', words: ['Lower back pain', 'Stiff lower back'] },
  ] },
  { id: 'hips', name: 'Hips', view: 'back', shape: 'pelvis', lines: [
    { group: 'BODY', words: ['Hip pain', 'Stiff hips', 'Tailbone pain'] },
  ] },
  { id: 'armsBack', name: 'Arms and hands', view: 'back', shape: 'arms', lines: [
    { group: 'BODY', words: ['Shoulder pain', 'Elbow pain', 'Weak arms'] },
    { group: 'JOINTS AND SKIN', words: ['Wrist pain', 'Hand pain', 'Finger pain'] },
    JOINTS,
  ] },
  { id: 'legsBack', name: 'Legs and feet', view: 'back', shape: 'legs', lines: [
    { group: 'BODY', words: ['Leg cramps', 'Restless legs', 'Heavy legs'] },
    { group: 'JOINTS AND SKIN', words: ['Knee pain', 'Ankle pain', 'Foot pain'] },
    JOINTS,
  ] },
  { id: 'all', name: 'All over', view: 'all', lines: [
    { name: 'Skin', group: 'JOINTS AND SKIN', words: ['Itchy', 'Rash', 'Hives', 'Flushed', 'Sweaty'] },
    { name: 'Hot and cold', group: 'BODY', words: ['Hot', 'Cold', 'Chills', 'Goosebumps'] },
    { name: 'Whole body', group: 'BODY', words: ['Tired', 'Achy', 'Tense muscles', 'Buzzy', 'Heavy'] },
  ] },
]

export const areaOn = (view: BodyView, shape: ShapeId) => BODY.find((a) => a.view === view && a.shape === shape)!

/** The Symptoms group a body word joins: from the first area that has it. */
export function bodyGroup(word: string): string {
  for (const a of BODY) for (const l of a.lines) if (l.words.includes(word)) return l.group
  return 'BODY'
}

/** The figure, in a 200 by 440 box. Each shape is one tappable area; front and back share them. */
export const SHAPES: [ShapeId, string][] = [
  ['head', 'M100 9a27 31 0 1 0 0.01 0Z'],
  ['neck', 'M95 69h10a7 7 0 0 1 7 7v4a7 7 0 0 1-7 7h-10a7 7 0 0 1-7-7v-4a7 7 0 0 1 7-7Z'],
  ['chest', 'M62 92Q100 84 138 92Q150 96 150 112L144 160Q100 168 56 160L50 112Q50 96 62 92Z'],
  ['belly', 'M58 165Q100 173 142 165L140 222Q100 230 60 222Z'],
  ['pelvis', 'M60 227Q100 235 140 227L144 262Q130 282 104 284L96 284Q70 282 56 262Z'],
  ['arms', 'M47 97Q33 100 31 118L24 200L20 250Q20 256 26 257L35 257Q40 256 40 250L44 204L49 160Z'
    + 'M29 259a11 13 0 1 0 0.01 0Z'
    + 'M153 97Q167 100 169 118L176 200L180 250Q180 256 174 257L165 257Q160 256 160 250L156 204L151 160Z'
    + 'M171 259a11 13 0 1 0 0.01 0Z'],
  ['legs', 'M58 270Q70 286 97 289L94 380L92 418Q94 430 82 432L64 432Q56 430 62 420L66 380Z'
    + 'M142 270Q130 286 103 289L106 380L108 418Q106 430 118 432L136 432Q144 430 138 420L134 380Z'],
]
