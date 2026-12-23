import { describe, expect, it } from 'vitest'
import { mineAfterFive, valueDeck } from './inner'

describe('values sort', () => {
  it('keeps my own values in the deck', () => {
    const deck = valueDeck({ sort: { 'Quiet mornings': 'very' }, mine: [{ name: 'Cats' }] })
    expect(deck.slice(-2).map(([n]) => n)).toEqual(['Quiet mornings', 'Cats'])
  })
  it('puts the top five first and keeps any value I wrote on', () => {
    const mine = mineAfterFive({ sort: {}, mine: [{ name: 'Fun' }, { name: 'Rest', step: 'Nap' }, { name: 'Order', looks: 'Tidy desk' }] }, ['Peace', 'Rest'])
    expect(mine).toEqual([{ name: 'Peace' }, { name: 'Rest', step: 'Nap' }, { name: 'Order', looks: 'Tidy desk' }])
  })
})
