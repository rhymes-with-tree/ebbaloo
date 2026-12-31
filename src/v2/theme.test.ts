import { expect, it } from 'vitest'
import { SECTIONS } from './theme'

const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)

it('white words are easy to read on every section color', () => {
  const low = Object.values(SECTIONS).filter((s) => 1.05 / (light(s.color) + 0.05) < 4.5).map((s) => s.name)
  expect(low).toEqual([])
})
