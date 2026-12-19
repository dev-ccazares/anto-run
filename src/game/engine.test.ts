import { describe, expect, it } from 'vitest'
import { GAME, OBSTACLE_INFO } from './constants'
import { RunnerEngine } from './engine'
import type { HudState, ObstacleKind, RunResult, SoundCue } from './types'

const STEP = 1 / 120

function setup(seed = 42) {
  const engine = new RunnerEngine(seed)
  const hud: HudState[] = []
  const cues: Array<{ cue: SoundCue; value?: number }> = []
  const gameOvers: RunResult[] = []
  engine.callbacks = {
    onHud: (state) => hud.push(state),
    onCue: (cue, value) => cues.push({ cue, value }),
    onGameOver: (result) => gameOvers.push(result),
  }
  let nextObstacleId = 10_000
  let nextStarId = 20_000

  const advance = (seconds: number, step = STEP) => {
    let elapsed = 0
    while (elapsed < seconds - 1e-9 && engine.state.mode !== 'over') {
      engine.update(step)
      elapsed += step
    }
  }

  const addObstacle = (kind: ObstacleKind, lane: -1 | 0 | 1, z: number) => {
    const info = OBSTACLE_INFO[kind]
    engine.state.obstacles.push({
      id: nextObstacleId++,
      kind,
      lane,
      z,
      jumpable: info.jumpable,
      clearance: info.clearance,
      resolved: false,
    })
  }

  const addStar = (lane: -1 | 0 | 1, z: number, y: number = GAME.groundStarHeight) => {
    engine.state.collectibles.push({
      id: nextStarId++,
      lane,
      z,
      y,
      collected: false,
    })
  }

  return { engine, hud, cues, gameOvers, advance, addObstacle, addStar }
}

function startEngine(seed = 42) {
  const context = setup(seed)
  context.advance(0.5)
  context.engine.startRun()
  context.hud.length = 0
  context.cues.length = 0
  return context
}

describe('RunnerEngine modes', () => {
  it('starts in attract mode with decor and keeps wandering without crashing', () => {
    const { engine, advance, gameOvers } = setup(7)
    expect(engine.state.mode).toBe('attract')
    expect(engine.state.decor.length).toBeGreaterThan(8)
    advance(8)
    expect(engine.state.mode).toBe('attract')
    expect(engine.state.distance).toBeGreaterThan(40)
    expect(engine.state.obstacles).toHaveLength(0)
    expect(gameOvers).toHaveLength(0)
    // Attract mode is silent and ignores gameplay input.
    expect(engine.input('jump')).toBe(false)
    expect(engine.input('left')).toBe(false)
  })

  it('startRun resets the run and announces score zero plus a start cue', () => {
    const { engine, hud, cues } = setup()
    engine.startRun()
    expect(engine.state.mode).toBe('run')
    expect(engine.state.score).toBe(0)
    expect(engine.state.collectedStars).toBe(0)
    expect(engine.state.obstacles).toHaveLength(0)
    expect(hud).toEqual([{ score: 0, stars: 0 }])
    expect(cues.map((entry) => entry.cue)).toContain('start')
  })

  it('pausing freezes the simulation and resuming continues it', () => {
    const { engine, advance } = startEngine()
    engine.setPaused(true)
    const distance = engine.state.distance
    advance(1)
    expect(engine.state.distance).toBe(distance)
    expect(engine.input('right')).toBe(false)
    engine.setPaused(false)
    advance(0.5)
    expect(engine.state.distance).toBeGreaterThan(distance)
  })

  it('enterAttract clears the course and returns to attract mode', () => {
    const { engine, advance, addObstacle } = startEngine()
    addObstacle('bench', -1, 5)
    advance(0.5)
    engine.enterAttract()
    expect(engine.state.mode).toBe('attract')
    expect(engine.state.obstacles).toHaveLength(0)
    expect(engine.state.collectibles).toHaveLength(0)
    expect(engine.state.player.lane).toBe(0)
  })
})

describe('RunnerEngine input and physics', () => {
  it('changes lanes one step at a time and respects the edges', () => {
    const { engine, advance } = startEngine()
    expect(engine.input('left')).toBe(true)
    expect(engine.state.player.lane).toBe(-1)
    expect(engine.input('left')).toBe(false)
    expect(engine.input('right')).toBe(true)
    expect(engine.state.player.lane).toBe(0)
    expect(engine.input('right')).toBe(true)
    expect(engine.state.player.lane).toBe(1)
    expect(engine.input('right')).toBe(false)
    advance(0.4)
    expect(engine.state.player.visualX).toBe(1)
  })

  it('jumps to the expected apex, cannot double jump and lands', () => {
    const { engine, cues } = startEngine()
    expect(engine.input('jump')).toBe(true)
    expect(engine.state.player.airborne).toBe(true)
    expect(engine.input('jump')).toBe(false)

    let peak = 0
    for (let i = 0; i < 240 && engine.state.player.airborne; i += 1) {
      engine.update(STEP)
      peak = Math.max(peak, engine.state.player.jumpY)
    }
    const expected = (GAME.jumpVelocity * GAME.jumpVelocity) / (2 * GAME.gravity)
    expect(peak).toBeGreaterThan(expected * 0.95)
    expect(peak).toBeLessThan(expected * 1.05)
    expect(engine.state.player.airborne).toBe(false)
    expect(engine.state.player.jumpY).toBe(0)
    expect(cues.map((entry) => entry.cue)).toContain('jump')
    expect(cues.map((entry) => entry.cue)).toContain('land')
  })

  it('fast-falls when down is pressed in the air', () => {
    const { engine, advance } = startEngine()
    engine.input('jump')
    advance(0.1)
    expect(engine.state.player.airborne).toBe(true)
    expect(engine.input('down')).toBe(true)
    let time = 0
    while (engine.state.player.airborne && time < 1) {
      engine.update(STEP)
      time += STEP
    }
    // Without fast-fall the full jump lasts about 0.77 s.
    expect(time).toBeLessThan(0.45)
    expect(engine.input('down')).toBe(true)
    expect(engine.state.player.duckTime).toBeGreaterThan(0)
  })

  it('clamps huge frame gaps so the tab cannot skip ahead', () => {
    const { engine } = startEngine()
    const before = engine.state.distance
    engine.update(10)
    expect(engine.state.distance - before).toBeLessThanOrEqual(
      GAME.startSpeed * GAME.maxStep + 0.001,
    )
    engine.update(Number.NaN)
    engine.update(-1)
    expect(engine.state.distance - before).toBeLessThanOrEqual(
      GAME.startSpeed * GAME.maxStep + 0.001,
    )
  })
})

describe('RunnerEngine obstacles and stars', () => {
  it('passes under bunting only during a duck', () => {
    const { engine, advance, addObstacle } = startEngine()
    engine.input('down')
    addObstacle('banner', 0, 1)
    advance(0.3)
    expect(engine.state.mode).toBe('run')
    expect(engine.state.player.stumbles).toBe(0)
    advance(GAME.duckSeconds)
    addObstacle('banner', 0, 1)
    advance(0.3)
    expect(engine.state.hitKind).toBe('banner')
    expect(engine.state.player.stumbles).toBe(1)
  })

  it('consumes one shield and attracts stars for a limited time', () => {
    const { engine, advance, addObstacle, addStar } = startEngine()
    for (const power of ['shield', 'magnet'] as const) {
      engine.state.collectibles.push({ id: 700, power, collected: false, y: 0.7, z: 1, lane: 0 })
    }
    advance(0.1)
    addStar(1, 1)
    addObstacle('bench', 0, 1)
    advance(0.2)
    expect(engine.state.collectedStars).toBe(1)
    expect(engine.state.player.shield).toBe(false)
    expect(engine.state.player.stumbles).toBe(0)
    expect(engine.state.player.magnetTime).toBeGreaterThan(7)
    engine.setPaused(true)
    const before = engine.state.player.magnetTime
    advance(1)
    expect(engine.state.player.magnetTime).toBe(before)
    engine.setPaused(false)
    addObstacle('bench', 0, 1)
    advance(0.2)
    expect(engine.state.hitKind).toBe('bench')
    engine.startRun()
    expect(engine.state.player.magnetTime).toBe(0)
  })

  it('climbs a ramp, collects roof stars, and drops when changing lane', () => {
    const { engine, advance, addObstacle, addStar } = startEngine()
    addObstacle('rampBus', 0, GAME.rampLength)
    addStar(0, GAME.rampLength + 1, GAME.roofHeight + GAME.groundStarHeight)
    advance(0.22)
    expect(engine.state.player.floorY).toBeGreaterThan(0.4)
    advance(0.38)
    expect(engine.state.mode).toBe('run')
    expect(engine.state.player.floorY).toBe(GAME.roofHeight)
    expect(engine.state.collectedStars).toBe(1)
    engine.input('right')
    advance(0.02)
    expect(engine.state.player.airborne).toBe(true)
    advance(0.65)
    expect(engine.state.player.floorY + engine.state.player.jumpY).toBe(0)
    addObstacle('bus', 1, 1)
    advance(0.2)
    expect(engine.state.hitKind).toBe('bus')
  })
  it('continues after two stumbles, is caught on the third and resets on replay', () => {
    const { engine, advance, addObstacle, gameOvers, cues } = startEngine()
    for (let hit = 1; hit <= 2; hit++) {
      addObstacle('bus', 0, 1)
      advance(1)
      expect(engine.state.player.stumbles).toBe(hit)
      expect(engine.state.mode).toBe('run')
      expect(gameOvers).toHaveLength(0)
    }
    addObstacle('bench', 0, 2.2)
    advance(1)
    expect(engine.state.mode).toBe('over')
    expect(engine.state.hitKind).toBe('bench')
    expect(gameOvers).toHaveLength(1)
    expect(gameOvers[0]!.hitKind).toBe('bench')
    expect(gameOvers[0]!.score).toBeGreaterThan(0)
    expect(cues[cues.length - 1]!.cue).toBe('crash')
    const distance = engine.state.distance
    advance(0.5)
    expect(engine.state.distance).toBe(distance)
    expect(gameOvers).toHaveLength(1)
    engine.startRun()
    expect(engine.state.player.stumbles).toBe(0)
    expect(engine.state.player.recovery).toBe(0)
  })

  it('warns only in the banner lane and calls for a duck within the safe window', () => {
    const { engine, advance, addObstacle } = startEngine()
    addObstacle('banner', 1, 16)
    expect(engine.getDuckHint()).toBeNull()
    engine.input('right')
    expect(engine.getDuckHint()).toBe('prepare')
    advance(0.8)
    expect(engine.getDuckHint()).toBe('now')
    engine.input('down')
    advance(0.8)
    expect(engine.state.player.stumbles).toBe(0)
    expect(engine.getDuckHint()).toBeNull()
  })

  it('dodges a bench by changing lanes', () => {
    const { engine, advance, addObstacle, gameOvers } = startEngine()
    addObstacle('bench', 0, 2.5)
    engine.input('right')
    advance(0.7)
    expect(gameOvers).toHaveLength(0)
    expect(engine.state.mode).toBe('run')
    expect(engine.state.distance).toBeGreaterThan(5)
  })

  it('clears a puddle when jumping in time but stumbles when grounded', () => {
    const jump = startEngine()
    jump.addObstacle('puddle', 0, 2.6)
    expect(jump.engine.input('jump')).toBe(true)
    jump.advance(0.6)
    expect(jump.gameOvers).toHaveLength(0)
    expect(jump.engine.state.mode).toBe('run')
    expect(jump.engine.state.player.stumbles).toBe(0)

    const grounded = startEngine()
    grounded.addObstacle('puddle', 0, 2.6)
    grounded.advance(0.6)
    expect(grounded.engine.state.mode).toBe('run')
    expect(grounded.engine.state.player.stumbles).toBe(1)
    expect(grounded.engine.state.hitKind).toBe('puddle')
  })

  it('stumbles into a puddle when the jump is too low', () => {
    const { engine, addObstacle, gameOvers } = startEngine()
    addObstacle('puddle', 0, 0.45)
    engine.state.player.airborne = true
    engine.state.player.jumpY = 0.1
    engine.state.player.vy = -2
    engine.update(0.01)
    expect(gameOvers).toHaveLength(0)
    expect(engine.state.hitKind).toBe('puddle')
    expect(engine.state.player.stumbles).toBe(1)
  })

  it('cannot clear a tall obstacle by jumping', () => {
    const { engine, advance, addObstacle, gameOvers } = startEngine()
    addObstacle('planter', 0, 1.5)
    engine.input('jump')
    advance(0.4)
    expect(gameOvers).toHaveLength(0)
    expect(engine.state.hitKind).toBe('planter')
    expect(engine.state.player.stumbles).toBe(1)
  })

  it('detects a crash even on a coarser step', () => {
    const { engine, addObstacle, gameOvers } = startEngine()
    engine.state.player.stumbles = GAME.maxStumbles - 1
    addObstacle('bench', 0, 0.9)
    engine.update(0.05)
    expect(gameOvers).toHaveLength(1)
  })

  it('collects stars in the same lane, rising in pitch, for ten points each', () => {
    const { engine, advance, addStar, cues } = startEngine()
    addStar(0, 1.0)
    addStar(0, 2.2)
    addStar(0, 3.4)
    advance(0.7)
    expect(engine.state.collectedStars).toBe(3)
    expect(engine.state.collectibles).toHaveLength(0)
    expect(engine.state.score).toBe(Math.floor(engine.state.distance) + 30)
    const starCues = cues.filter((entry) => entry.cue === 'star')
    // With octave progression: 0, 1, then 2+12=14
    expect(starCues.map((entry) => entry.value)).toEqual([0, 1, 14])
    expect(engine.state.sparks.length).toBeGreaterThan(0)
  })

  it('ignores stars in other lanes and collects only on the jump arc height', () => {
    const { engine, advance, addStar } = startEngine()
    addStar(-1, 1.2)
    addStar(0, 1.2, 2.6)
    advance(0.5)
    expect(engine.state.collectedStars).toBe(0)
    expect(engine.state.collectibles).toHaveLength(0)
  })

  it('collects an arc of stars while jumping over a puddle', () => {
    const { engine, advance, addObstacle, addStar, gameOvers } = startEngine()
    addObstacle('puddle', 0, 3.2)
    for (const offset of GAME.arcOffsets) {
      const t = offset / GAME.arcSpan
      addStar(0, 3.2 + offset, GAME.arcBase + (1 - t * t) * GAME.arcLift)
    }
    // A well-timed jump: just before the puddle (roughly 0.18 s later).
    advance(0.07)
    engine.input('jump')
    advance(1.2)
    expect(gameOvers).toHaveLength(0)
    expect(engine.state.collectedStars).toBeGreaterThanOrEqual(3)
  })

  it('cancels the run and emits a consistent final HUD value on crash', () => {
    const { engine, advance, addObstacle, addStar, hud, gameOvers } = startEngine()
    engine.state.player.stumbles = GAME.maxStumbles - 1
    addStar(0, 0.8)
    addObstacle('bench', 0, 1.8)
    advance(0.5)
    const final = hud[hud.length - 1]!
    expect(gameOvers).toHaveLength(1)
    expect(final.score).toBe(gameOvers[0]!.score)
    expect(final.stars).toBe(1)
    expect(final.score).toBe(Math.floor(gameOvers[0]!.distance) + 10)
    expect(engine.state.score).toBe(final.score)
  })
})

describe('RunnerEngine progression', () => {
  it('speeds up over time, respects the cap, and scores distance plus stars', () => {
    const { engine, addStar } = startEngine(11)
    addStar(0, 0.8)
    let lastGood = 0
    for (let i = 0; i < 80 * 120; i += 1) {
      // Keep the course clear so the run can be measured over a long time.
      engine.state.obstacles.length = 0
      engine.update(STEP)
      expect(engine.state.speed).toBeGreaterThanOrEqual(lastGood)
      lastGood = engine.state.speed
    }
    expect(engine.state.elapsed).toBeGreaterThan(79)
    expect(engine.state.speed).toBeCloseTo(GAME.maxSpeed, 5)
    expect(engine.state.score).toBe(Math.floor(engine.state.distance) + 10 * engine.state.collectedStars)
  })

  it('spawns rows ahead of the player that always leave an escape lane', () => {
    const { engine, advance } = startEngine(5)
    // The first row takes about 4 s to reach the runner, so 3.5 s is safe
    // even without steering and leaves freshly spawned rows on screen.
    advance(3.5)
    expect(engine.state.mode).toBe('run')
    const lanesByRow = new Map<number, Set<number>>()
    for (const obstacle of engine.state.obstacles) {
      const key = Math.round(obstacle.z * 10)
      const lanes = lanesByRow.get(key) ?? new Set<number>()
      lanes.add(obstacle.lane)
      lanesByRow.set(key, lanes)
    }
    expect(lanesByRow.size).toBeGreaterThan(0)
    expect(engine.state.collectibles.length).toBeGreaterThan(0)
    for (const lanes of lanesByRow.values()) {
      expect(lanes.size).toBeLessThanOrEqual(2)
    }
  })
})
