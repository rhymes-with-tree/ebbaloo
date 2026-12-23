import { describe, expect, it } from 'vitest'
import { emptyRedesign } from './data'
import { routinesOf } from './daily'
import { SKILLS, practiceSkill, routineSkill, skillOf } from './skills'

describe('skills', () => {
  it('adds a skill to Practice Exercises once, under SKILLS, opening the skill', () => {
    const stop = skillOf('stop')!
    const [r1, ex] = practiceSkill(emptyRedesign(), stop)
    expect(ex).toMatchObject({ name: 'STOP', group: 'SKILLS', skill: 'stop' })
    const [r2] = practiceSkill(r1, stop)
    expect(r2).toBe(r1)
    expect(r2.practice!.exs).toHaveLength(1)
  })
  it('adds a skill as the last step of a routine, linked to the skill', () => {
    const r = emptyRedesign()
    const rt = routinesOf(r)[0]
    const r2 = routineSkill(r, rt.id, skillOf('anchor')!)
    const steps = routinesOf(r2).find((x) => x.id === rt.id)!.steps
    expect(steps).toHaveLength(rt.steps.length + 1)
    expect(steps.at(-1)).toMatchObject({ name: 'Dropping anchor', link: { name: 'skill', id: 'anchor' } })
  })
  it('has every skill in a group', () => {
    expect(SKILLS.every((s) => ['HARD MOMENT', 'BIG FEELING', 'PEOPLE', 'THOUGHTS'].includes(s.group))).toBe(true)
  })
})
