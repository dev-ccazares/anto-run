import { GAME, OBSTACLE_INFO } from './constants'
import type { Rng } from './rng'
import {
  LANES,
  type JumpableKind,
  type Lane,
  type ObstacleKind,
  type Power,
  type TallKind,
} from './types'

export interface ObstacleSpec {
  kind: ObstacleKind
  lane: Lane
  z: number
}

export interface StarSpec {
  lane: Lane
  z: number
  y: number
  power?: Power
}

export interface RowSpec {
  obstacles: ObstacleSpec[]
  stars: StarSpec[]
}

const JUMPABLE_KINDS: readonly JumpableKind[] = ['puddle', 'cone', 'balloon']
const TALL_KINDS: readonly TallKind[] = ['bench', 'planter', 'snackCart']
const POWER_KINDS: readonly Power[] = ['shield', 'magnet', 'doubleStars', 'slowMo', 'ghost', 'wing']

function pick<T>(rng: Rng, list: readonly T[]): T {
  const index = Math.min(list.length - 1, Math.floor(rng() * list.length))
  return list[index]!
}

function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const a = copy[i]!
    copy[i] = copy[j]!
    copy[j] = a
  }
  return copy
}

function isJumpable(kind: ObstacleKind): kind is JumpableKind {
  return OBSTACLE_INFO[kind].jumpable
}

function starLine(lane: Lane, startZ: number, count: number): StarSpec[] {
  const stars: StarSpec[] = []
  for (let i = 0; i < count; i += 1) {
    stars.push({
      lane,
      z: startZ + i * GAME.starLineGap,
      y: GAME.groundStarHeight,
    })
  }
  return stars
}

/** A gentle arc of stars that follows the runner's jump trajectory. */
function starArc(lane: Lane, obstacleZ: number): StarSpec[] {
  return GAME.arcOffsets.map((offset) => {
    const t = offset / GAME.arcSpan
    return {
      lane,
      z: obstacleZ + offset,
      y: GAME.arcBase + (1 - t * t) * GAME.arcLift,
    }
  })
}

/**
 * Builds one row of the course. Rows are generated ahead of the runner and
 * always leave a safe way through: at most two lanes ever hold obstacles, so
 * there is always a free lane, and jumpable obstacles can also be hopped over.
 */
export function generateRow(
  rng: Rng,
  difficulty: number,
  spawnZ: number,
  rowNumber?: number,
  playerLane: Lane = 0,
): RowSpec {
  // Every 3rd row: rampBus + bus with stars on roof
  if (rowNumber !== undefined && rowNumber % 3 === 1) {
    const [ramp, bus] = shuffled(rng, LANES) as [Lane, Lane, Lane]
    return {
      obstacles: [{ kind: 'rampBus', lane: ramp, z: spawnZ }, { kind: 'bus', lane: bus, z: spawnZ }],
      stars: starLine(ramp, spawnZ + 1, 4).map(s => ({ ...s, y: GAME.roofHeight + s.y })),
    }
  }

  const d = Math.min(1, Math.max(0, difficulty))
  const roll = rng()
  const starRowChance = 0.1
  const powerUpRowChance = 0.08
  const aggroBusChance = 0.05 + 0.08 * d
  const doubleChance = 0.2 + 0.22 * d

  // Power-up row: random power in free lane
  if (roll < powerUpRowChance) {
    const lane = pick(rng, LANES)
    const power = pick(rng, POWER_KINDS)
    return {
      obstacles: [],
      stars: starLine(lane, spawnZ + 1.1, 3 + Math.floor(rng() * 2)).map(s => ({ ...s, power })),
    }
  }

  // Aggressive bus: targets player's lane, flashes lights
  if (roll < powerUpRowChance + aggroBusChance) {
    const targetLane = playerLane
    const otherLanes = LANES.filter(l => l !== targetLane)
    const decoyLane = pick(rng, otherLanes)
    const decoyKind = rng() < 0.5 ? 'bus' : pick(rng, TALL_KINDS)
    return {
      obstacles: [
        { kind: 'aggroBus', lane: targetLane, z: spawnZ },
        { kind: decoyKind, lane: decoyLane, z: spawnZ },
      ],
      stars: [],
    }
  }

  // Star row
  if (roll < powerUpRowChance + aggroBusChance + starRowChance) {
    const lane = pick(rng, LANES)
    const count = 4 + Math.floor(rng() * 2)
    return { obstacles: [], stars: starLine(lane, spawnZ + 1.1, count) }
  }

  // Double obstacle row
  if (roll < powerUpRowChance + aggroBusChance + starRowChance + doubleChance) {
    const [blockA, blockB, free] = shuffled(rng, LANES) as [Lane, Lane, Lane]
    const kindA: ObstacleKind =
      rng() < 0.4 ? pick(rng, TALL_KINDS) : pick(rng, JUMPABLE_KINDS)
    const kindB: ObstacleKind =
      rng() < 0.4 ? pick(rng, TALL_KINDS) : pick(rng, JUMPABLE_KINDS)
    const obstacles: ObstacleSpec[] = [
      { kind: kindA, lane: blockA, z: spawnZ },
      { kind: kindB, lane: blockB, z: spawnZ },
    ]
    const stars: StarSpec[] = []
    const hasTall = !isJumpable(kindA) || !isJumpable(kindB)
    if (hasTall) {
      if (rng() < 0.6) {
        stars.push(...starLine(free, spawnZ + 1.3, 3 + Math.floor(rng() * 2)))
      }
    } else if (rng() < 0.65) {
      stars.push(...starArc(blockA, spawnZ))
    }
    return { obstacles, stars }
  }

  // Single obstacle
  const lane = pick(rng, LANES)
  if (rng() < 0.6 + 0.05 * d) {
    const kind = pick(rng, JUMPABLE_KINDS)
    const stars = rng() < 0.72 ? starArc(lane, spawnZ) : []
    return { obstacles: [{ kind, lane, z: spawnZ }], stars }
  }

  // Banner or tall obstacle
  const kind = rng() < 0.4 ? 'banner' : pick(rng, TALL_KINDS)
  const freeLanes = LANES.filter((candidate) => candidate !== lane)
  const stars =
    rng() < 0.55
      ? starLine(pick(rng, freeLanes), spawnZ + 1.2, 3 + Math.floor(rng() * 2))
      : []
  return { obstacles: [{ kind, lane, z: spawnZ }], stars }
}