import { describe, expect, it } from 'vitest'
import { GAME, OBSTACLE_INFO } from './constants'
import { createRng } from './rng'
import { generateRow } from './spawner'
import { LANES } from './types'

describe('generateRow', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng(1234)
    const b = createRng(1234)
    for (let i = 0; i < 200; i += 1) {
      expect(generateRow(a, 0.5, GAME.spawnZ)).toEqual(generateRow(b, 0.5, GAME.spawnZ))
    }
  })

  it('never blocks all three lanes and keeps lanes unique', () => {
    const rng = createRng(99)
    for (const difficulty of [0, 0.25, 0.5, 0.75, 1]) {
      for (let i = 0; i < 800; i += 1) {
        const row = generateRow(rng, difficulty, GAME.spawnZ)
        expect(row.obstacles.length).toBeLessThanOrEqual(2)
        const lanes = new Set(row.obstacles.map((obstacle) => obstacle.lane))
        expect(lanes.size).toBe(row.obstacles.length)
        for (const obstacle of row.obstacles) {
          expect(LANES).toContain(obstacle.lane)
          expect(OBSTACLE_INFO[obstacle.kind]).toBeDefined()
          expect(obstacle.z).toBe(GAME.spawnZ)
        }
        for (const star of row.stars) {
          expect(LANES).toContain(star.lane)
          expect(star.y).toBeGreaterThan(0)
          expect(star.z).toBeGreaterThan(0)
        }
      }
    }
  })

  it('produces single, double and star-only rows across difficulties', () => {
    const rng = createRng(7)
    let singles = 0
    let doubles = 0
    let starOnly = 0
    let withStars = 0
    for (let i = 0; i < 1500; i += 1) {
      const row = generateRow(rng, i / 1500, GAME.spawnZ)
      if (row.obstacles.length === 0) starOnly += 1
      if (row.obstacles.length === 1) singles += 1
      if (row.obstacles.length === 2) doubles += 1
      if (row.stars.length > 0) withStars += 1
    }
    expect(singles).toBeGreaterThan(200)
    expect(doubles).toBeGreaterThan(200)
    expect(starOnly).toBeGreaterThan(100)
    expect(withStars).toBeGreaterThan(300)
  })

  it('stacks an arc of stars over jumpable obstacles at a reachable height', () => {
    const rng = createRng(2024)
    let foundArc = false
    for (let i = 0; i < 2000 && !foundArc; i += 1) {
      const row = generateRow(rng, 0.5, GAME.spawnZ)
      const jumpable = row.obstacles.find((obstacle) => OBSTACLE_INFO[obstacle.kind].jumpable)
      if (!jumpable) continue
      const arc = row.stars.filter((star) => star.lane === jumpable.lane)
      if (arc.length === 4) {
        foundArc = true
        const peak = Math.max(...arc.map((star) => star.y))
        const apex = (GAME.jumpVelocity * GAME.jumpVelocity) / (2 * GAME.gravity)
        // The highest star is reachable at the top of a jump...
        expect(Math.abs(peak - (apex + GAME.playerCenterHeight))).toBeLessThan(GAME.starReach)
        // ...and the arc is sorted by height in a smooth hump.
        expect(arc.map((star) => Math.round(star.y * 10) / 10)).toEqual([
          1.5,
          2.1,
          2.1,
          1.5,
        ])
      }
    }
    expect(foundArc).toBe(true)
  })
})
