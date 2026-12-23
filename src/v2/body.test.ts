import { describe, expect, it } from 'vitest'
import { BODY, RING, SHAPES, areaOn, bodyGroup } from './body'
import { addBodyWord } from './bodyPage'
import { emptyRedesign, newEvent } from './data'

describe('body', () => {
  it('has an area for every shape, front and back', () => {
    for (const [shape] of SHAPES) for (const v of ['front', 'back'] as const) expect(areaOn(v, shape).shape).toBe(shape)
  })
  it('never repeats a word inside one area', () => {
    for (const a of BODY) { const ws = a.lines.flatMap((l) => l.words); expect(new Set(ws).size).toBe(ws.length) }
  })
  it('logs a word as a symptom, reusing one with the same name', () => {
    const r0 = emptyRedesign()
    const [r1, e1] = addBodyWord(r0, newEvent(), 'Heart racing')
    const item = r1.items.find((x) => x.name === 'Heart racing')!
    expect(item).toMatchObject({ kind: 'symptom', group: bodyGroup('Heart racing') })
    expect(e1.symptoms).toEqual([{ id: item.id }])
    const [r2, e2] = addBodyWord(r1, e1, 'heart racing')
    expect(r2.items.length).toBe(r1.items.length)
    expect(e2.symptoms.length).toBe(1)
  })
})

describe('body circles', () => {
  it('fits round one circle, or opens to named lines that each fit', () => {
    for (const a of BODY) {
      const n = a.lines.flatMap((l) => l.words).length
      if (n <= RING) continue
      expect(a.lines.length).toBeLessThanOrEqual(RING)
      for (const l of a.lines) { expect(l.name).toBeTruthy(); expect(l.words.length).toBeLessThanOrEqual(RING) }
    }
  })
})
