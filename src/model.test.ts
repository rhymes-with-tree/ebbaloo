import { describe, expect, it } from 'vitest'
import { addWord, removeWord, setWordParent, wordAndInside, defaultFavorites, addToList, groupsIn, leaveCat, unnoteOnEvent, onEvent, openEvent, dismissIdea, editListItem, filterList, keepIdea, listIdeas, noteOnEvent, cleanNotes, defaultData, defaultWords, effectLabel, effectPattern, evidence, isData, upgrade, vocabulary, type Data, type Entry } from './model'

const entry = (p: Partial<Entry>): Entry => ({
  id: Math.random().toString(), trackerId: 'arthritis', at: '2026-09-24T10:00:00Z', triggers: [], symptoms: [], tried: [], ...p,
})
const data = (entries: Entry[]): Data => ({ ...defaultData(), entries })
/** Data with the lists older saves were given. */
const oldLists = (): Data => ({ ...defaultData(), favorites: defaultFavorites() })

describe('vocabulary', () => {
  it('lists past names for the tracker, most used first, ignoring letter case', () => {
    const d = data([entry({ triggers: ['Sewing'] }), entry({ triggers: ['Dishes', 'sewing'] }), entry({ trackerId: 'migraine', triggers: ['Light'] })])
    expect(vocabulary(d, 'arthritis').triggers).toEqual(['Sewing', 'Dishes'])
  })
})

describe('effect wording', () => {
  it('uses the mockup wording for events and present tense for patterns', () => {
    expect(effectLabel('some')).toBe('helped some')
    expect(effectLabel('none')).toBe('no effect')
    expect(effectPattern('some')).toBe('helps some')
  })
})

describe('saved data', () => {
  it('accepts a backup and rejects other JSON', () => {
    expect(isData(defaultData())).toBe(true)
    expect(isData({ foo: 1 })).toBe(false)
  })

  it('upgrades saves from before noted patterns existed', () => {
    const { patterns: _, ...old } = defaultData()
    expect(upgrade(old as Data).patterns).toEqual([])
  })
})

describe('what did you try suggestions', () => {
  it('lists everything that helped before for this tracker, best first, and leaves out what never helped', () => {
    const d = data([
      entry({ tried: [{ name: 'Rest', effect: 'little' }, { name: 'Coffee', effect: 'worse' }, { name: 'Ice', effect: 'none' }] }),
      entry({ tried: [{ name: 'Compression Gloves', effect: 'lot' }, { name: 'rest', effect: 'little' }] }),
      entry({ tried: [{ name: 'Heat', effect: 'some' }, { name: 'Ice', effect: 'little' }] }),
      entry({ trackerId: 'migraine', tried: [{ name: 'Dark room', effect: 'lot' }] }),
    ])
    expect(vocabulary(d, 'arthritis').helped).toEqual(['Compression Gloves', 'Heat', 'Rest', 'Ice'])
  })
})

describe('evidence', () => {
  const d = data([
    entry({ id: 'a', triggers: ['Cold Weather'], symptoms: [{ name: 'Stiff Hands', severity: 'mild' }], tried: [{ name: 'Gloves', effect: 'some' }] }),
    entry({ id: 'b', triggers: ['cold weather'], symptoms: [{ name: 'Clumsiness', severity: 'mild' }] }),
    entry({ id: 'c', trackerId: 'migraine', triggers: ['Cold Weather'], symptoms: [{ name: 'Stiff Hands', severity: 'mild' }] }),
  ])
  it('finds events of that type with the trigger and the symptom', () => {
    expect(evidence(d, { id: '', trackerId: 'arthritis', kind: 'trigger', trigger: 'cold weather', symptom: 'stiff hands' }).map((e) => e.id)).toEqual(['a'])
  })
  it('finds events where the thing was tried for that symptom, and none for a pattern added by hand', () => {
    expect(evidence(d, { id: '', trackerId: 'arthritis', kind: 'support', symptom: 'Stiff Hands', tried: 'Gloves', effect: 'some' })).toHaveLength(1)
    expect(evidence(d, { id: '', trackerId: 'arthritis', kind: 'support', symptom: 'Stiff Hands', tried: 'Heat', effect: 'lot' })).toHaveLength(0)
  })
})

describe('examples', () => {
  it('starts with example categories and no events', async () => {
    const { hasExamples, withoutExamples } = await import('./model')
    const d = defaultData()
    expect(d.entries).toEqual([])
    expect(d.patterns).toEqual([])
    expect(d.trackers.map((t) => t.id)).toEqual(['migraine', 'overwhelmed', 'sensory', 'unsure', 'good'])
    expect(hasExamples(d)).toBe(true)
    const cleared = withoutExamples(d)
    expect(hasExamples(cleared)).toBe(false)
    expect(cleared.introDone).toBe(true)
    expect(cleared.trackers.map((t) => t.id)).toEqual(['unsure', 'good'])
  })

  it('keeps an example tile you have logged your own events in', async () => {
    const { withoutExamples } = await import('./model')
    const d = { ...defaultData(), entries: [entry({ trackerId: 'migraine' })] }
    expect(withoutExamples(d).trackers.map((t) => t.id)).toContain('migraine')
  })

  it('removes preloaded example events from older saves', () => {
    const d = upgrade({ ...defaultData(), entries: [entry({ example: true }), entry({ id: 'mine' })] })
    expect(d.entries.map((e) => e.id)).toEqual(['mine'])
  })
})

describe('upgrading saved categories', () => {
  const old = (extra: Partial<Data> = {}): Data => ({
    version: 1, entries: [], patterns: [], senses: [], favorites: [], introDone: true,
    trackers: [
      { id: 'migraine', name: 'Migraine', icon: 'bolt' },
      { id: 'arthritis', name: 'Arthritis Flare', icon: 'joint' },
      { id: 'ocd', name: 'OCD', icon: 'loop' },
    ],
    ...extra,
  })
  it('drops unused Arthritis Flare and OCD and adds Something Good once', () => {
    const d = upgrade(old())
    expect(d.trackers.map((t) => t.id)).toEqual(['migraine', 'good'])
    const removed = { ...d, trackers: d.trackers.filter((t) => t.id !== 'good') }
    expect(upgrade(removed).trackers.map((t) => t.id)).toEqual(['migraine'])
  })
  it('offers the Sensory example only while the examples note is still open', () => {
    expect(upgrade(old({ introDone: false })).trackers.map((t) => t.id)).toEqual(['migraine', 'sensory', 'good'])
  })
  it('keeps a retired category that has events', () => {
    const d = upgrade(old({ entries: [entry({ trackerId: 'ocd' })] }))
    expect(d.trackers.map((t) => t.id)).toContain('ocd')
  })
  it('words good things as a little, some, a lot', async () => {
    const { severityLabel } = await import('./model')
    expect(severityLabel('severe', true)).toBe('a lot')
    expect(severityLabel('severe')).toBe('severe')
  })
})

describe('section notes', () => {
  it('trims notes and drops empty ones', () => {
    const e = { id: 'a', trackerId: 'migraine', at: '', triggers: [], symptoms: [], tried: [],
      notes: { symptoms: '  worse on the left side  ', triggers: '   ', tried: '' } }
    expect(cleanNotes(e).notes).toEqual({ symptoms: 'worse on the left side' })
    expect('notes' in cleanNotes({ ...e, notes: { triggers: ' ' } })).toBe(false)
  })
})

describe('senses', () => {
  it('sets, toggles and clears likes, keeping your own items', async () => {
    const { defaultData, setSensePref, addSenseItem, prefOf, senseGroupItems, upgrade } = await import('./model')
    let d = defaultData()
    d = setSensePref(d, 'sound', '', 'Quiet', 'like')
    expect(prefOf(d, 'sound', '', 'quiet')).toBe('like')
    d = setSensePref(d, 'sound', '', 'Quiet', undefined)
    expect(d.senses).toEqual([])
    d = addSenseItem(d, 'sound', '', 'Rain')
    d = setSensePref(d, 'sound', '', 'Rain', 'dislike')
    d = setSensePref(d, 'sound', '', 'Rain', undefined)
    expect(senseGroupItems(d, 'sound', '', ['Quiet'])).toEqual(['Quiet', 'Rain'])
    const { senses: _, ...old } = d
    expect(upgrade(old as typeof d).senses).toEqual([])
  })
})

describe('deleting sense items', () => {
  it('hides a starter item, and adding it back brings it back', async () => {
    const { defaultData, addSenseItem, removeSenseItem, senseGroupItems } = await import('./model')
    let d = defaultData()
    d = removeSenseItem(d, 'sound', '', 'Quiet', true)
    expect(senseGroupItems(d, 'sound', '', ['Quiet', 'Echoes'])).toEqual(['Echoes'])
    d = addSenseItem(d, 'sound', '', 'quiet')
    expect(senseGroupItems(d, 'sound', '', ['Quiet', 'Echoes'])).toEqual(['Quiet', 'Echoes'])
    d = addSenseItem(d, 'sound', '', 'Rain')
    d = removeSenseItem(d, 'sound', '', 'Rain', false)
    expect(d.senses).toEqual([])
  })
})

describe('favorites', () => {
  it('a new app starts with no lists; older saves with none get TV, music, movies and foods', async () => {
    const { defaultData, upgrade } = await import('./model')
    expect(defaultData().favorites).toEqual([])
    const { favorites: _, ...old } = defaultData()
    expect(upgrade(old as Data).favorites.map((l) => l.id)).toEqual(['tv', 'music', 'movies', 'foods'])
  })

  it('adds, orders and removes items, skipping repeats', async () => {
    const { addFavorite, moveFavorite, removeFavorite } = await import('./model')
    let d = oldLists()
    d = addFavorite(d, 'music', ' Ólafur Arnalds ')
    d = addFavorite(d, 'music', 'Nils Frahm')
    d = addFavorite(d, 'music', 'nils frahm')
    const items = (x: Data) => x.favorites.find((l) => l.id === 'music')!.items
    expect(items(d)).toEqual(['Ólafur Arnalds', 'Nils Frahm'])
    d = moveFavorite(d, 'music', 'Nils Frahm', -1)
    expect(items(d)).toEqual(['Nils Frahm', 'Ólafur Arnalds'])
    expect(moveFavorite(d, 'music', 'Nils Frahm', -1)).toEqual(d)
    d = removeFavorite(d, 'music', 'Nils Frahm')
    expect(items(d)).toEqual(['Ólafur Arnalds'])
  })

  it('adds and removes whole lists', async () => {
    const { addFavoriteList, removeFavoriteList } = await import('./model')
    let d = addFavoriteList(oldLists(), 'Books')
    expect(addFavoriteList(d, 'books')).toBe(d)
    const books = d.favorites.at(-1)!
    expect(books).toMatchObject({ name: 'Books', icon: 'star', items: [] })
    d = removeFavoriteList(d, books.id)
    expect(d.favorites.map((l) => l.name)).toEqual(['TV', 'Music', 'Movies', 'Foods'])
  })
})

describe('favorite subtitles', () => {
  it('keeps items under their own subtitle, ordered and counted with the rest', async () => {
    const { addFavorite, addFavoriteGroup, moveFavorite, moveFavoriteGroup, removeFavorite, removeFavoriteGroup, favoriteCount } = await import('./model')
    let d = addFavoriteGroup(oldLists(), 'foods', 'Snacks')
    d = addFavoriteGroup(d, 'foods', 'snacks')
    d = addFavoriteGroup(d, 'foods', 'Comfort Food')
    const foods = (x: Data) => x.favorites.find((l) => l.id === 'foods')!
    const [snacks, comfort] = foods(d).groups!
    d = addFavorite(d, 'foods', 'Popcorn', snacks.id)
    d = addFavorite(d, 'foods', 'Pretzels', snacks.id)
    d = addFavorite(d, 'foods', 'Popcorn', comfort.id)
    d = addFavorite(d, 'foods', 'Pho')
    expect(foods(d).items).toEqual(['Pho'])
    expect(foods(d).groups!.map((g) => g.items)).toEqual([['Popcorn', 'Pretzels'], ['Popcorn']])
    expect(favoriteCount(foods(d))).toBe(4)
    d = moveFavorite(d, 'foods', 'Pretzels', -1, snacks.id)
    d = removeFavorite(d, 'foods', 'Popcorn', comfort.id)
    expect(foods(d).groups!.map((g) => g.items)).toEqual([['Pretzels', 'Popcorn'], []])
    d = moveFavoriteGroup(d, 'foods', comfort.id, -1)
    expect(foods(d).groups!.map((g) => g.name)).toEqual(['Comfort Food', 'Snacks'])
    d = removeFavoriteGroup(d, 'foods', snacks.id)
    expect(foods(d).groups!.map((g) => g.name)).toEqual(['Comfort Food'])
  })
})

describe('renaming subtitles and moving items between them', () => {
  it('renames unless the name is empty or taken, and moves items across', async () => {
    const { addFavorite, addFavoriteGroup, renameFavoriteGroup, moveFavoriteTo } = await import('./model')
    let d = addFavoriteGroup(addFavoriteGroup(oldLists(), 'music', 'Artists'), 'music', 'Albums')
    const music = (x: Data) => x.favorites.find((l) => l.id === 'music')!
    const [artists, albums] = music(d).groups!
    d = renameFavoriteGroup(d, 'music', artists.id, '  Bands ')
    expect(renameFavoriteGroup(d, 'music', artists.id, ' ')).toEqual(d)
    expect(renameFavoriteGroup(d, 'music', artists.id, 'albums')).toEqual(d)
    expect(music(d).groups!.map((g) => g.name)).toEqual(['Bands', 'Albums'])
    d = addFavorite(d, 'music', 'Hozier')
    d = addFavorite(d, 'music', 'Hozier', albums.id)
    d = moveFavoriteTo(d, 'music', 'Hozier', undefined, artists.id)
    d = moveFavoriteTo(d, 'music', 'Hozier', albums.id, artists.id)
    expect(music(d).items).toEqual([])
    expect(music(d).groups!.map((g) => g.items)).toEqual([['Hozier'], []])
  })
})

const oldBoard = (): Data => ({ ...defaultData(), words: defaultWords() })

describe('word support', () => {
  it('starts with the starter board, and older saves get it too', async () => {
    const { helpWords } = await import('./model')
    expect(defaultData().words?.map((c) => c.name)).toEqual(helpWords().map((c) => c.name))
    const { words: _, ...old } = oldBoard()
    expect(upgrade(old as Data).words?.[0].name).toBe('Quick')
  })

  it('moves Help to the top once, then keeps the person\'s order', async () => {
    const { moveWordCategory } = await import('./model')
    const { helpFirst: _h, ...base } = oldBoard()
    const old = { ...base, words: [...base.words!.slice(1, 2), base.words![0], ...base.words!.slice(2)] }
    expect(old.words[1].id).toBe('help')
    const up = upgrade(old as Data)
    expect(up.words!.map((c) => c.id).slice(0, 2)).toEqual(['help', 'answers'])
    const moved = moveWordCategory(up, 'help', 1)
    expect(upgrade(moved).words![1].id).toBe('help')
  })

  it('adds, edits, orders, moves and removes words, skipping repeats', async () => {
    const { addWord, editWord, moveWord, moveWordTo, removeWord } = await import('./model')
    let d = addWord(oldBoard(), 'help', 'Break')
    d = addWord(d, 'help', 'break')
    const help = () => d.words!.find((c) => c.id === 'help')!
    expect(help().words.map((w) => w.text)).toEqual(['Help', 'Break'])
    const id = help().words[1].id
    d = editWord(d, 'help', id, 'Pause', 'pan_tool')
    expect(help().words[1]).toMatchObject({ text: 'Pause', glyph: 'pan_tool' })
    d = editWord(d, 'help', id, '  ', '')
    expect(help().words[1]).toMatchObject({ text: 'Pause', glyph: '' })
    d = moveWord(d, 'help', id, -1)
    expect(help().words[0].text).toBe('Pause')
    d = moveWordTo(d, 'help', id, 'answers')
    expect(help().words.map((w) => w.text)).toEqual(['Help'])
    expect(d.words!.find((c) => c.id === 'answers')!.words.at(-1)!.text).toBe('Pause')
    d = removeWord(d, 'answers', id)
    expect(d.words!.find((c) => c.id === 'answers')!.words.some((w) => w.id === id)).toBe(false)
  })

  it('gives a word its own color, a new group or a space, and groups the words', async () => {
    const { styleWord, wordGroups } = await import('./model')
    const ans = (d: ReturnType<typeof defaultData>) => d.words!.find((c) => c.id === 'answers')!
    let d = oldBoard()
    const [yes, no, idk] = ans(d).words
    d = styleWord(d, 'answers', no.id, { color: 'plum' })
    d = styleWord(d, 'answers', idk.id, { group: true, space: true })
    expect(ans(d).words[1].color).toBe('plum')
    expect(ans(d).words[2]).toMatchObject({ group: true, space: true })
    expect(wordGroups(ans(d).words).map((g) => g.map((w) => w.text))).toEqual([['Yes', 'No'], ["I don't know"]])
    d = styleWord(d, 'answers', no.id, { color: '' })
    d = styleWord(d, 'answers', idk.id, { group: false })
    d = styleWord(d, 'answers', yes.id, { color: 'not-a-color' })
    expect('color' in ans(d).words[1]).toBe(false)
    expect('color' in ans(d).words[0]).toBe(false)
    expect(ans(d).words[2]).toMatchObject({ space: true })
    expect('group' in ans(d).words[2]).toBe(false)
    expect(wordGroups(ans(d).words)).toHaveLength(1)
    expect(wordGroups([])).toEqual([])
    const { wordRows } = await import('./model')
    expect(wordRows(ans(d).words).map((r) => r.map((w) => w.text))).toEqual([['Yes', 'No'], ["I don't know"]])
    d = styleWord(d, 'answers', yes.id, { size: 'big' })
    expect(ans(d).words[0].size).toBe('big')
    d = styleWord(d, 'answers', yes.id, { size: '' })
    expect('size' in ans(d).words[0]).toBe(false)
  })

  it('adds, renames, recolors, orders and removes categories', async () => {
    const { addWordCategory, renameWordCategory, recolorWordCategory, moveWordCategory, removeWordCategory } = await import('./model')
    let d = addWordCategory(oldBoard(), 'Places')
    d = addWordCategory(d, 'places')
    const last = () => d.words!.at(-1)!
    expect(d.words!.filter((c) => c.name.toLowerCase() === 'places')).toHaveLength(1)
    d = renameWordCategory(d, last().id, 'Answers')
    expect(last().name).toBe('Places')
    d = renameWordCategory(d, last().id, 'Spaces')
    d = recolorWordCategory(d, last().id, 'plum')
    d = recolorWordCategory(d, last().id, 'not-a-color')
    expect(last()).toMatchObject({ name: 'Spaces', color: 'plum' })
    const id = last().id
    d = moveWordCategory(d, id, -1)
    expect(d.words!.at(-2)!.id).toBe(id)
    d = removeWordCategory(d, id)
    expect(d.words!.some((c) => c.id === id)).toBe(false)
  })
})

describe('category words', () => {
  it('starts from past words then starters, and edits them in order', async () => {
    const { trackerWords, addTrackerWord, moveTrackerWord, removeTrackerWord } = await import('./model')
    let d = data([entry({ trackerId: 'migraine', triggers: ['Wine'] })])
    expect(trackerWords(d, 'migraine').triggers).toEqual(['Wine', 'Poor Sleep', 'Bright Light', 'Skipped Meal', 'Stress'])
    d = moveTrackerWord(d, 'migraine', 'triggers', 'Stress', -1)
    d = removeTrackerWord(d, 'migraine', 'triggers', 'Wine')
    d = addTrackerWord(d, 'migraine', 'triggers', 'stress')
    d = addTrackerWord(d, 'migraine', 'triggers', 'Heat')
    expect(trackerWords(d, 'migraine').triggers).toEqual(['Poor Sleep', 'Bright Light', 'Stress', 'Skipped Meal', 'Heat'])
    expect(d.entries[0].triggers).toEqual(['Wine'])
  })

  it('rewords a word in past events and patterns, merging repeats', async () => {
    const { trackerWords, renameTrackerWord } = await import('./model')
    let d = data([entry({ trackerId: 'migraine', symptoms: [{ name: 'Nausea', severity: 'mild' }, { name: 'Queasy', severity: 'severe' }] })])
    d = { ...d, patterns: [{ id: 'p', trackerId: 'migraine', kind: 'trigger', trigger: 'Stress', symptom: 'nausea' }] }
    d = renameTrackerWord(d, 'migraine', 'symptoms', 'Nausea', 'Queasy')
    expect(trackerWords(d, 'migraine').symptoms).toEqual(['Queasy', 'Headache', 'Light Sensitivity'])
    expect(d.entries[0].symptoms).toEqual([{ name: 'Queasy', severity: 'mild' }])
    expect(d.patterns[0]).toMatchObject({ symptom: 'Queasy' })
  })

  it('adds new words from a saved event once the list is edited, but not ones it already had', async () => {
    const { trackerWords, removeTrackerWord, rememberWords } = await import('./model')
    const old = entry({ trackerId: 'migraine', triggers: ['Wine'] })
    let d = removeTrackerWord(data([old]), 'migraine', 'triggers', 'Wine')
    const e = { ...old, triggers: ['Wine', 'Heat'] }
    d = rememberWords(d, e, old)
    expect(trackerWords(d, 'migraine').triggers).toContain('Heat')
    expect(trackerWords(d, 'migraine').triggers).not.toContain('Wine')
  })
})

describe('reworded Inside My Body', () => {
  it('keeps old marked items as your own and drops old deleted ones', async () => {
    const { defaultData, upgrade, senseGroupItems, SENSES } = await import('./model')
    const d = { ...defaultData(), senses: [
      { sense: 'inside', group: '', name: 'Noticing Hunger', pref: 'like' as const },
      { sense: 'inside', group: '', name: 'Feeling Tired', hidden: true },
    ] }
    const u = upgrade(d)
    expect(u.senses).toEqual([{ sense: 'inside', group: '', name: 'Noticing Hunger', pref: 'like', mine: true }])
    const starters = SENSES.find((s) => s.id === 'inside')!.groups[0].items
    expect(senseGroupItems(u, 'inside', '', starters)).toContain('Noticing Hunger')
  })
})

describe('word templates', () => {
  it('starts from the simple board and its look, and back to the starter words', async () => {
    const { applyWordTemplate, defaultWords, wordGroups, styleWord } = await import('./model')
    const d = applyWordTemplate({ ...defaultData(), hideGlyphs: false }, 'simple')
    expect(d.hideGlyphs && d.hideWordNames && d.outlineWords).toBe(true)
    const cats = d.words ?? []
    expect(cats.map((c) => c.name)).toEqual(['Numbers', 'Answers', 'Check In', 'Hearing', 'Body', 'Left Out', 'Feelings', 'What Helps'])
    expect(wordGroups(cats[0].words).map((g) => g.map((w) => w.text))).toEqual([
      ['0', '1', '2', '3', '4', '5'], ['6', '7', '8', '9', '10'], ['Lower', 'Same', 'Higher']])
    expect(cats[0].words.find((w) => w.text === 'Lower')).toMatchObject({ group: true, even: true, color: 'blue' })
    expect(cats[2].words.map((w) => [w.text, !!w.fill])).toEqual([['Still OK', true], ["It's Too Much.\nStop. Help.", true]])
    expect(cats.flatMap((c) => c.words).every((w) => !w.glyph)).toBe(true)
    const back = applyWordTemplate(d, 'starter')
    expect(back.hideGlyphs || back.hideWordNames || back.outlineWords).toBeFalsy()
    expect(back.words?.map((c) => c.id)).toEqual(defaultWords().map((c) => c.id))
    expect(applyWordTemplate(d, 'nope')).toBe(d)
    const w = cats[1].words[0]
    const filled = styleWord(d, cats[1].id, w.id, { fill: true, even: true })
    expect(filled.words?.[1].words[0]).toMatchObject({ fill: true, even: true })
    expect(styleWord(filled, cats[1].id, w.id, { fill: false }).words?.[1].words[0].fill).toBeUndefined()
  })
})

describe('AuDHD changes', () => {
  const mk = (n: number, p: Partial<Entry> = {}) => Array.from({ length: n }, (_, i) => entry({ id: `e${i}`, trackerId: 'migraine', ...p }))
  it('suggests a trigger and symptom seen together 3 times, and saves nothing until kept', async () => {
    const { suggestPatterns, keepSuggestion, dismissSuggestion } = await import('./model')
    const d = data([
      ...mk(3, { triggers: ['Loud Room'], symptoms: [{ name: 'Headache', severity: 'moderate' }] }),
      entry({ trackerId: 'migraine', triggers: ['Stress'], symptoms: [{ name: 'Headache', severity: 'mild' }] }),
    ])
    const s = suggestPatterns(d, 'migraine')
    expect(s.map((x) => [x.trigger, x.symptom, x.count])).toEqual([['Loud Room', 'Headache', 3]])
    expect(d.patterns).toEqual([])
    const kept = keepSuggestion(d, s[0])
    expect(kept.patterns[0]).toMatchObject({ kind: 'trigger', trigger: 'Loud Room', symptom: 'Headache', severity: 'moderate' })
    expect(suggestPatterns(kept, 'migraine')).toEqual([])
    expect(suggestPatterns(dismissSuggestion(d, s[0]), 'migraine')).toEqual([])
  })

  it('removing a used category keeps its events, and an unused one goes', async () => {
    const { removeTracker, activeTrackers } = await import('./model')
    const d = removeTracker(removeTracker(data(mk(1)), 'migraine'), 'overwhelmed')
    expect(d.entries).toHaveLength(1)
    expect(d.trackers.find((t) => t.id === 'migraine')?.archived).toBe(true)
    expect(d.trackers.some((t) => t.id === 'overwhelmed')).toBe(false)
    expect(activeTrackers(d).some((t) => t.id === 'migraine')).toBe(false)
  })

  it('saves "I already know this helps" for the whole category, and takes it back', async () => {
    const { setKnownSupport, knownSupport } = await import('./model')
    const d = setKnownSupport(data([]), 'migraine', 'Dark Room', 'lot')
    expect(knownSupport(d, 'migraine', 'dark room')).toMatchObject({ kind: 'support', symptom: '', effect: 'lot' })
    expect(knownSupport(setKnownSupport(d, 'migraine', 'Dark Room', 'lot', true), 'migraine', 'Dark Room')).toBeUndefined()
  })

  it('counts what helped some or a lot for the plan, most often first', async () => {
    const { helpedCounts } = await import('./model')
    const d = data([
      ...mk(2, { tried: [{ name: 'Triptan', effect: 'lot' }, { name: 'Water', effect: 'some' }] }),
      entry({ trackerId: 'migraine', tried: [{ name: 'triptan', effect: 'some' }, { name: 'Coffee', effect: 'worse' }, { name: 'Ice' }] }),
    ])
    expect(helpedCounts(d, 'migraine')).toEqual([{ name: 'Triptan', count: 3 }, { name: 'Water', count: 2 }])
  })

  it('Help now saves an event to finish later, and checks steps off without a rating', async () => {
    const { helpNowEntry, toggleStep, addPlan, addPlanStep, movePlanStep, planFor } = await import('./model')
    const [d0, id] = addPlan(data([]), 'Migraine', 'migraine')
    let d = addPlanStep(addPlanStep(d0, id, 'Take triptan'), id, 'Quiet dark room')
    d = movePlanStep(d, id, 'Quiet dark room', -1)
    expect(planFor(d, 'migraine')?.steps).toEqual(['Quiet dark room', 'Take triptan'])
    const e = toggleStep(helpNowEntry('migraine'), 'Take triptan')
    expect(e.unfinished).toBe(true)
    expect(e.tried).toEqual([{ name: 'Take triptan' }])
    expect(toggleStep(e, 'take triptan').tried).toEqual([])
  })
})

describe('plans on their own', () => {
  it('makes a plan with no category, links it later, and moves older category plans into plans', async () => {
    const { addPlan, editPlan, planFor, removePlan } = await import('./model')
    const [d, id] = addPlan(data([]), 'Shutdown')
    expect(d.plans?.[0]).toMatchObject({ name: 'Shutdown', steps: [] })
    expect(d.plans?.[0].trackerId).toBeUndefined()
    const linked = editPlan(d, id, { trackerId: 'overwhelmed', name: '  ' })
    expect(planFor(linked, 'overwhelmed')?.name).toBe('Shutdown')
    expect(editPlan(linked, id, { trackerId: '' }).plans?.[0].trackerId).toBeUndefined()
    expect(removePlan(d, id).plans).toEqual([])
    const old = { ...defaultData(), trackers: defaultData().trackers.map((t) => (t.id === 'migraine' ? { ...t, plan: ['Take triptan'] } : t)) }
    const up = upgrade(old)
    expect(planFor(up, 'migraine')).toMatchObject({ name: 'Migraine', steps: ['Take triptan'] })
    expect(up.trackers.some((t) => t.plan)).toBe(false)
  })
})

describe('character review fixes', () => {
  const mk = (n: number, p: Partial<Entry> = {}) => Array.from({ length: n }, (_, i) => entry({ id: `r${i}`, trackerId: 'sensory', ...p }))

  it('suggests a support that helped some or a lot 3 times, saving nothing until kept', async () => {
    const { suggestSupports, keepSupport, dismissSupport, knownSupport } = await import('./model')
    const d = data([
      ...mk(2, { tried: [{ name: 'Headphones', effect: 'lot' }] }),
      entry({ trackerId: 'sensory', tried: [{ name: 'headphones', effect: 'some' }, { name: 'Leave', effect: 'little' }] }),
    ])
    const s = suggestSupports(d, 'sensory')
    expect(s.map((x) => [x.tried, x.count, x.effect])).toEqual([['Headphones', 3, 'lot']])
    expect(d.patterns).toEqual([])
    const kept = keepSupport(d, s[0])
    expect(knownSupport(kept, 'sensory', 'Headphones')).toMatchObject({ effect: 'lot' })
    expect(suggestSupports(kept, 'sensory')).toEqual([])
    expect(suggestSupports(dismissSupport(d, s[0]), 'sensory')).toEqual([])
  })

  it('offers what helped, then the category words, in Help now with no tools written', async () => {
    const { helpNowOptions } = await import('./model')
    const d = data([entry({ trackerId: 'sensory', tried: [{ name: 'Weighted Blanket', effect: 'lot' }] })])
    const opts = helpNowOptions(d, 'sensory')
    expect(opts[0]).toBe('Weighted Blanket')
    expect(opts).toContain('Headphones')
    expect(new Set(opts.map((x) => x.toLowerCase())).size).toBe(opts.length)
  })

  it('keeps a suggestion without a severity when none was picked', async () => {
    const { suggestPatterns, keepSuggestion } = await import('./model')
    const d = data(mk(3, { triggers: ['Crowds'], symptoms: [{ name: 'Overload' }] }))
    const kept = keepSuggestion(d, suggestPatterns(d, 'sensory')[0])
    expect(kept.patterns[0]).not.toHaveProperty('severity')
  })

  it('asks for a backup after 20 new events', async () => {
    const { backedUp, backupDue } = await import('./model')
    expect(backupDue(data(mk(19)))).toBe(false)
    const d = data(mk(20))
    expect(backupDue(d)).toBe(true)
    const saved = backedUp(d)
    expect(backupDue(saved)).toBe(false)
    expect(backupDue({ ...saved, entries: [...saved.entries, ...mk(20)] })).toBe(true)
  })
})

describe('two lists', () => {
  it('fills tools and triggers once from tool lists, kept patterns and senses, merging repeats', () => {
    const d: Data = { ...defaultData(), tools: undefined, triggers: undefined, listsMade: undefined,
      plans: [{ id: 'p', name: 'Calm', steps: ['Headphones', 'Walk'], trackerId: 'overwhelmed' }],
      patterns: [
        { id: 'a', trackerId: 'overwhelmed', kind: 'support', tried: 'walk', symptom: '', effect: 'lot' },
        { id: 'b', trackerId: 'overwhelmed', kind: 'trigger', trigger: 'Crowds', symptom: 'Tired' },
      ] as Data['patterns'],
      senses: [{ sense: 'sound', group: '', name: 'Quiet', pref: 'like' }, { sense: 'sight', group: '', name: 'Bright Light', pref: 'dislike' }] }
    const out = upgrade(d)
    expect(out.tools!.map((x) => x.name)).toEqual(['Headphones', 'Walk', 'Quiet'])
    expect(out.tools!.find((x) => x.name === 'Quiet')).toMatchObject({ sense: 'sound' })
    expect(out.tools!.find((x) => x.name === 'Quiet')!.cats).toBeUndefined()
    expect(out.tools!.find((x) => x.name === 'Walk')!.cats).toEqual(['overwhelmed'])
    expect(out.triggers!.map((x) => x.name)).toEqual(['Crowds', 'Bright Light'])
    expect(upgrade({ ...out, tools: [] }).tools).toEqual([])
  })

  it('shows items only in the categories they are put in, with groups inside a category', () => {
    let d = addToList(addToList(defaultData(), 'tools', 'Walk', { trackerId: 'migraine' }), 'tools', 'Water')
    expect(filterList(d.tools!, 'overwhelmed')).toEqual([])
    expect(filterList(d.tools!, 'migraine').map((x) => x.name)).toEqual(['Walk'])
    d = addToList(d, 'tools', 'walk', { trackerId: 'overwhelmed', group: 'Move' })
    expect(d.tools).toHaveLength(2)
    expect(d.tools![0]).toMatchObject({ cats: ['migraine', 'overwhelmed'], groups: { overwhelmed: 'Move' } })
    expect(groupsIn(d, 'tools', 'overwhelmed')).toEqual(['Move'])
    const id = d.tools![0].id
    d = editListItem(d, 'tools', id, { name: 'Long walk', sense: 'balance', group: { cat: 'migraine', name: 'Move' } })
    expect(d.tools![0]).toMatchObject({ name: 'Long walk', sense: 'balance', groups: { overwhelmed: 'Move', migraine: 'Move' } })
    d = leaveCat(d, 'tools', id, 'overwhelmed')
    expect(d.tools![0]).toMatchObject({ cats: ['migraine'], groups: { migraine: 'Move' } })
    expect(editListItem(d, 'tools', id, null).tools!.map((x) => x.name)).toEqual(['Water'])
  })

  it('moves an older single category into the list of categories', () => {
    const d = upgrade({ ...defaultData(), tools: [{ id: 'a', name: 'Walk', trackerId: 'migraine' }] })
    expect(d.tools).toEqual([{ id: 'a', name: 'Walk', cats: ['migraine'] }])
  })

  it('suggests a trigger seen 3 times only until it is kept or turned down', () => {
    const d = data([1, 2, 3].map(() => entry({ triggers: ['Sewing'] })))
    const [idea] = listIdeas(d, 'triggers')
    expect(idea).toMatchObject({ name: 'Sewing', trackerId: 'arthritis', n: 3, of: 3 })
    expect(d.triggers).toEqual([])
    expect(listIdeas(keepIdea(d, idea), 'triggers')).toEqual([])
    expect(keepIdea(d, idea).triggers![0]).toMatchObject({ name: 'Sewing', cats: ['arthritis'] })
    expect(listIdeas(dismissIdea(d, idea), 'triggers')).toEqual([])
  })

  it('notes a tap on the open event for that category, or starts one', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    let d = noteOnEvent(defaultData(), 'tools', 'Walk', 'migraine', now)
    expect(d.entries).toHaveLength(1)
    expect(d.entries[0]).toMatchObject({ trackerId: 'migraine', unfinished: true, tried: [{ name: 'Walk' }] })
    d = noteOnEvent(d, 'triggers', 'Light', 'migraine', new Date('2026-12-16T13:00:00Z'))
    d = noteOnEvent(d, 'tools', 'walk', 'migraine', new Date('2026-12-16T13:00:00Z'))
    expect(d.entries).toHaveLength(1)
    expect(d.entries[0].triggers).toEqual(['Light'])
    expect(d.entries[0].tried).toHaveLength(1)
    expect(noteOnEvent(d, 'tools', 'Walk', 'migraine', new Date('2026-12-16T18:00:00Z')).entries).toHaveLength(2)
    const later = new Date('2026-12-16T13:30:00Z')
    expect(onEvent(openEvent(d, 'migraine', later), 'triggers', 'light')).toBe(true)
    d = unnoteOnEvent(d, 'triggers', 'Light', 'migraine', later)
    expect(d.entries[0].triggers).toEqual([])
    expect(unnoteOnEvent(d, 'tools', 'Walk', 'migraine', later).entries).toHaveLength(0)
  })
})

describe('words inside words', () => {
  const base = () => {
    let d = addWord(oldBoard(), 'help', 'Home')
    const home = d.words!.find((c) => c.id === 'help')!.words.find((w) => w.text === 'Home')!.id
    d = addWord(d, 'help', 'Sam', home)
    d = addWord(d, 'help', 'Sam') // a different Sam, on top
    return { d, home, ws: () => d.words!.find((c) => c.id === 'help')!.words }
  }
  it('adds inside a word, and the same name can sit in two places', () => {
    const { d, home } = base()
    const ws = d.words!.find((c) => c.id === 'help')!.words
    expect(ws.filter((w) => w.text === 'Sam').map((w) => w.parent)).toEqual([home, undefined])
  })
  it('never puts a word inside itself or a word inside it', () => {
    const { d, home } = base()
    const ws = d.words!.find((c) => c.id === 'help')!.words
    const sam = ws.find((w) => w.parent === home)!.id
    const d2 = setWordParent(d, 'help', home, sam)
    expect(d2.words!.find((c) => c.id === 'help')!.words.find((w) => w.id === home)!.parent).toBeUndefined()
    expect(wordAndInside(ws, home)).toEqual([home, sam])
  })
  it('removing a word moves the words inside it up', () => {
    const { d, home } = base()
    const d2 = removeWord(d, 'help', home)
    expect(d2.words!.find((c) => c.id === 'help')!.words.filter((w) => w.text === 'Sam').every((w) => !w.parent)).toBe(true)
  })
})
