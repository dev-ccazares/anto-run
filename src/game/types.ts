export type Lane = -1 | 0 | 1
export const LANES: readonly Lane[] = [-1, 0, 1]

export type JumpableKind = 'puddle' | 'cone' | 'balloon'
export type TallKind = 'bench' | 'planter' | 'snackCart'
export type ObstacleKind = JumpableKind | TallKind | 'banner' | 'bus' | 'rampBus' | 'aggroBus'
export type Avatar = 'girl' | 'boy'
export type Power = 'shield' | 'magnet' | 'doubleStars' | 'slowMo' | 'ghost' | 'wing'
export type DuckHint = 'prepare' | 'now' | null
export type DecorKind = 'tree' | 'bush' | 'flowers' | 'lamp'

export type GameAction = 'left' | 'right' | 'jump' | 'down'
export type SoundCue =
  | 'jump'
  | 'land'
  | 'lane'
  | 'star'
  | 'crash'
  | 'start'
  | 'record'
  | 'click'
  | 'heartBack'
  | 'stumble'
  | 'duck'
  | 'shield'
  | 'magnet'
  | 'doubleStars'
  | 'slowMo'
  | 'ghost'
  | 'wing'

export type EngineMode = 'attract' | 'run' | 'over'

export interface Obstacle {
  id: number
  kind: ObstacleKind
  lane: Lane
  z: number
  jumpable: boolean
  /** Minimum jump height (world units) needed to clear a jumpable obstacle. */
  clearance: number
  resolved: boolean
}

export interface Collectible {
  power?: Power
  id: number
  lane: Lane
  z: number
  /** Height above the ground in world units. */
  y: number
  collected: boolean
}

export interface DecorItem {
  id: number
  kind: DecorKind
  /** Lateral world position in lane widths (negative = left, positive = right). */
  x: number
  z: number
  variant: number
  flip: boolean
}

export interface Spark {
  id: number
  x: number
  z: number
  y: number
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  color: string
  size: number
}

export interface PlayerState {
  stumbles: number
  recovery: number
  floorY: number
  duckTime: number
  magnetTime: number
  shield: boolean
  doubleStarsTime: number
  slowMoTime: number
  ghostTime: number
  wingTime: number
  /** Target lane for collisions and controls. */
  lane: Lane
  /** Smoothed lateral position used for drawing. */
  visualX: number
  jumpY: number
  vy: number
  airborne: boolean
  runPhase: number
}

export interface EngineState {
  followerX: number
  mode: EngineMode
  paused: boolean
  /** Animation clock; frozen while paused or after a crash. */
  clock: number
  elapsed: number
  distance: number
  speed: number
  score: number
  collectedStars: number
  hitKind: ObstacleKind | null
  player: PlayerState
  obstacles: Obstacle[]
  collectibles: Collectible[]
  decor: DecorItem[]
  sparks: Spark[]
}

export interface HudState {
  score: number
  stars: number
}

export interface RunResult {
  score: number
  stars: number
  distance: number
  duration: number
  hitKind: ObstacleKind | null
}

export interface EngineCallbacks {
  onHud?: (hud: HudState) => void
  onGameOver?: (result: RunResult) => void
  onCue?: (cue: SoundCue, value?: number) => void
}
