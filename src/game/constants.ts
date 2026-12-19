import type { ObstacleKind } from './types'

/**
 * World units are lane widths. The player stands at z = 0 and the camera sits
 * `camZ` units behind, so projected scale is camZ / (z + camZ).
 */
export const GAME = {
  /** Camera distance behind the player (world units). Larger = flatter perspective, characters further from camera. */
  camZ: 8.5,
  /** Distance ahead where rows and scenery appear. */
  spawnZ: 32,
  /** An obstacle is tested when its centre enters this distance from the player. */
  hitZ: 0.35,
  removeZ: -1.6,
  jumpVelocity: 5.4,
  gravity: 14,
  fastFallVelocity: -8.5,
  duckSeconds: 0.85,
  maxStumbles: 3,
  stumbleRecovery: 0.75,
  stumbleRecoveryInterval: 10,
  /** Distance needed to recover one heart (increased to make recovery harder). */
  heartRecoveryDistance: 220,
  /** Ranger starts further behind the player so it appears smaller (behind player on track). */
  followerStartZ: -5.5,
  /** Ranger gets closer with each stumble - more dramatic approach. */
  followerStumbleStep: 0.85,
  followerCatchZ: -0.2,
  magnetSeconds: 8,
  roofHeight: 1.48,
  busLength: 7,
  rampLength: 5,
  /** Approximate centre of the runner's body above the feet. */
  playerCenterHeight: 0.86,
  startSpeed: 11,
  maxSpeed: 24,
  acceleration: 0.17,
  /** Seconds between rows at the start / at maximum difficulty. */
  startInterval: 1.75,
  minInterval: 1.05,
  /** Distance over which difficulty ramps from 0 to 1. */
  difficultyDistance: 1000,
  /** First row appears once the run has covered this distance. */
  firstSpawnDistance: 15,
  starHitZ: 0.55,
  starReach: 0.62,
  groundStarHeight: 0.62,
  starPoints: 10,
  starChainWindow: 1.1,
  starChainOctaves: 2,
  decorStepSeconds: 0.42,
  /** Space between stars in a straight line. */
  starLineGap: 1.3,
  /** Star arc over a jumpable obstacle (offsets relative to the obstacle). */
  arcOffsets: [-1.25, -0.42, 0.42, 1.25] as const,
  arcBase: 1.12,
  arcLift: 1.0,
  arcSpan: 1.65,
  attractSpeed: 6.5,
  /** Largest simulation step, so a stalled tab cannot tunnel the runner. */
  maxStep: 0.05,
} as const

export interface ObstacleInfo {
  jumpable: boolean
  clearance: number
  label: string
}

export const OBSTACLE_INFO: Record<ObstacleKind, ObstacleInfo> = {
  banner: { jumpable: false, clearance: Infinity, label: 'barra baja' },
  bus: { jumpable: false, clearance: Infinity, label: 'bus' },
  rampBus: { jumpable: false, clearance: Infinity, label: 'bus con rampa' },
  aggroBus: { jumpable: false, clearance: Infinity, label: '¡bus loco!' },
  balloon: { jumpable: true, clearance: 0.55, label: 'globo' },
  snackCart: { jumpable: false, clearance: Number.POSITIVE_INFINITY, label: 'carrito de helados' },
  puddle: { jumpable: true, clearance: 0.26, label: 'charco' },
  cone: { jumpable: true, clearance: 0.4, label: 'cono' },
  bench: { jumpable: false, clearance: Number.POSITIVE_INFINITY, label: 'banco' },
  planter: { jumpable: false, clearance: Number.POSITIVE_INFINITY, label: 'maceta' },
}

export const STAR_COLORS = ['#ffd24a', '#ffe680', '#ffb52e', '#fff2b8'] as const
