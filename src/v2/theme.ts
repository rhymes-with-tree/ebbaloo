/** Section colors Stellyn picked, with each page's light tint. White words on each are at least 4.5 to 1 (checked in theme.test.ts). */
export const SECTIONS = {
  scan: { name: 'Scan', color: '#5B728C', tint: '#E1E7EE' },
  triggers: { name: 'Triggers', color: '#A8662F', tint: '#F1E6DD' },
  symptoms: { name: 'Symptoms', color: '#985F58', tint: '#F2E4E1' },
  patterns: { name: 'Patterns and Conditions', color: '#5E5D62', tint: '#E9E8EB' },
  tools: { name: 'Tools', color: '#56705F', tint: '#E4EAE5' },
  events: { name: 'Event Log', color: '#32827A', tint: '#E2EFED' },
  words: { name: 'Word Help', color: '#7A4E68', tint: '#EFE4EA' },
  stim: { name: 'Soothe and Play', color: '#4E7A80', tint: '#E0ECEE' },
  timer: { name: 'Visual Timer', color: '#6E6A86', tint: '#ECEBF1' },
  routines: { name: 'Routines', color: '#627E4D', tint: '#E7ECE3' },
  meals: { name: 'Quick Meals', color: '#936A7E', tint: '#F0E7EB' },
  sleep: { name: 'Sleep', color: '#347D9E', tint: '#E6EDF0' },
  sensory: { name: 'Sensory', color: '#4F6584', tint: '#E3E8F0' },
  values: { name: 'Values', color: '#6A5B8C', tint: '#E9E5F0' },
  favorites: { name: 'Things I Love', color: '#9B6D1B', tint: '#F3ECDF' },
  practice: { name: 'My Practice', color: '#79783E', tint: '#EEEEE2' },
  feelings: { name: 'Feelings Wheel', color: '#8C5A4A', tint: '#F1E9E4' },
  // Daily life (2026-12-23): the brown from the sketches Stellyn picked (A + C).
  life: { name: 'Daily Life', color: '#8A6450', tint: '#F0E8E3' },
  // DBT and ACT skills (2026-12-23). Color picked here, not yet by Stellyn: easy to change.
  skills: { name: 'Skills', color: '#4B5394', tint: '#E6E7F2' },
  // Menstrual cycle (2026-12-25). Rose placeholder from the sketches; Stellyn hasn't picked a color yet.
  cycle: { name: 'Cycle', color: '#A35D6E', tint: '#F3E5E9' },
  // Journal (2026-12-31). The brown from the sketches; Stellyn hasn't picked a color yet.
  journal: { name: 'Journal', color: '#7A6A58', tint: '#EFEAE4' },
} as const

export type SectionId = keyof typeof SECTIONS

export const KIND_SECTION = { scan: 'scan', trigger: 'triggers', symptom: 'symptoms', tool: 'tools' } as const

/** Sets the page's color variables: --c section color, --t tint. Stripes and text are mixed from these in CSS. */
export const themeOf = (id: SectionId) => `--c:${SECTIONS[id].color};--t:${SECTIONS[id].tint}`
export const barColor = (id: SectionId) => `--c:${SECTIONS[id].color}`
