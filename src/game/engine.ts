import { GAME, OBSTACLE_INFO, STAR_COLORS } from './constants'
import { createRng, randomSeed, type Rng } from './rng'
import { generateRow, type StarSpec } from './spawner'
import {
  LANES,
  type Collectible,
  type DecorItem,
  type DecorKind,
  type DuckHint,
  type EngineCallbacks,
  type EngineState,
  type GameAction,
  type Lane,
  type Obstacle,
  type PlayerState,
  type Power,
  type SoundCue,
} from './types'

function clampLane(value: number): Lane {
  return Math.max(-1, Math.min(1, value)) as Lane
}

function makePlayer(): PlayerState {
  return { lane: 0, visualX: 0, jumpY: 0, vy: 0, airborne: false, runPhase: 0,
    stumbles: 0, recovery: 0, floorY: 0, duckTime: 0, magnetTime: 0, shield: false,
    doubleStarsTime: 0, slowMoTime: 0, ghostTime: 0, wingTime: 0 }
}

/**
 * The whole runner simulation: player physics, course generation, collisions,
 * scoring and ambient scenery. It has no DOM dependencies so it can be unit
 * tested in Node; the canvas renderer and React only read `state` and react to
 * callbacks.
 */
export class RunnerEngine {
  readonly state: EngineState
  callbacks: EngineCallbacks = {}

  private readonly rng: Rng
  private nextId = 1
  private nextSpawnAt: number = GAME.firstSpawnDistance
  private lastHudScore = -1
  private lastHudStars = -1
  private hudCooldown = 0
  private starChain = 0
  private starChainTimer = 0
  private rowNumber = 0
  private attractTimer = 1
  private decorCountdown = 0
  private distanceAtLastHeart = 0

  constructor(seed: number = randomSeed()) {
    this.rng = createRng(seed)
    this.state = {
      mode: 'attract',
      followerX: 0,
      paused: false,
      clock: 0,
      elapsed: 0,
      distance: 0,
      speed: GAME.attractSpeed,
      score: 0,
      collectedStars: 0,
      hitKind: null,
      player: makePlayer(),
      obstacles: [],
      collectibles: [],
      decor: [],
      sparks: [],
    }
    this.seedDecor()
  }

  // ---------------------------------------------------------------- controls

  input(action: GameAction): boolean {
    const state = this.state
    if (state.mode !== 'run' || state.paused) return false

    switch (action) {
      case 'left':
        return this.moveToLane(clampLane(state.player.lane - 1), true)
      case 'right':
        return this.moveToLane(clampLane(state.player.lane + 1), true)
      case 'jump':
        return this.jump(true)
      case 'down':
        if (!state.player.airborne) {
          if (state.player.duckTime > 0) return false
          state.player.duckTime = GAME.duckSeconds
          this.cue('lane')
          return true
        }
        return this.fastFall()
    }
  }

  private moveToLane(target: Lane, sound: boolean): boolean {
    const player = this.state.player
    if (target === player.lane) return false
    player.lane = target
    if (sound) this.cue('lane')
    return true
  }

  private jump(sound: boolean): boolean {
    const player = this.state.player
    if (player.airborne) return false
    player.airborne = true
    player.duckTime = 0
    player.vy = GAME.jumpVelocity
    if (sound) this.cue('jump')
    return true
  }

  private fastFall(): boolean {
    const player = this.state.player
    if (!player.airborne) return false
    if (player.vy <= GAME.fastFallVelocity) return false
    player.vy = GAME.fastFallVelocity
    return true
  }

  // ------------------------------------------------------------ mode changes

  /** Resets gameplay state and starts a fresh run (decor keeps scrolling). */
  startRun(): void {
    const state = this.state
    state.mode = 'run'
    state.paused = false
    state.elapsed = 0
    state.distance = 0
    state.speed = GAME.startSpeed
    state.score = 0
    state.collectedStars = 0
    state.hitKind = null
    state.obstacles = []
    state.collectibles = []
    state.sparks = []
    Object.assign(state.player, makePlayer())
    state.followerX = 0
    this.rowNumber = 0
    this.distanceAtLastHeart = 0

    this.nextSpawnAt = GAME.firstSpawnDistance
    this.starChain = 0
    this.starChainTimer = 0
    this.hudCooldown = 0
    this.lastHudScore = 0
    this.lastHudStars = 0

    this.callbacks.onHud?.({ score: 0, stars: 0 })
    this.cue('start')
  }

  /** Back to the calm, obstacle-free attract mode shown behind the home screen. */
  enterAttract(): void {
    const state = this.state
    state.mode = 'attract'
    state.paused = false
    state.hitKind = null
    state.score = 0
    state.collectedStars = 0
    state.obstacles = []
    state.collectibles = []
    state.sparks = []
    Object.assign(state.player, makePlayer())
    this.attractTimer = 1
    this.decorCountdown = 0
  }

  setPaused(paused: boolean): void {
    if (this.state.mode !== 'run') return
    this.state.paused = paused
  }

  // ---------------------------------------------------------------- main step

  update(rawDt: number): void {
    if (!Number.isFinite(rawDt) || rawDt <= 0) return
    const state = this.state
    if (state.paused || state.mode === 'over') return

    const dt = Math.min(rawDt, GAME.maxStep)
    state.clock += dt
    if (state.mode === 'attract') this.updateAttract(dt)
    else this.updateRun(dt)
  }

  private updateAttract(dt: number): void {
    const state = this.state
    const player = state.player
    const speed = GAME.attractSpeed
    const move = speed * dt
    state.speed = speed
    state.distance += move
    player.runPhase += move * 1.2

    this.updateJump(dt, null)
    this.updateVisualX(dt)

    this.attractTimer -= dt
    if (this.attractTimer <= 0) {
      this.attractTimer = 1.5 + this.rng() * 1.9
      const roll = this.rng()
      if (!player.airborne && roll < 0.32) {
        this.jump(false)
      } else if (roll < 0.84) {
        const options = LANES.filter((lane) => lane !== player.lane)
        const target = options[Math.floor(this.rng() * options.length)] ?? 0
        this.moveToLane(target, false)
      }
    }

    this.updateSparks(dt, move)
    this.updateDecor(dt, speed)
  }

  private updateRun(dt: number): void {
    const state = this.state
    const player = state.player

    state.elapsed += dt
    player.recovery = Math.max(0, player.recovery - dt)
    player.duckTime = Math.max(0, player.duckTime - dt)
    player.magnetTime = Math.max(0, player.magnetTime - dt)
    player.doubleStarsTime = Math.max(0, player.doubleStarsTime - dt)
    player.slowMoTime = Math.max(0, player.slowMoTime - dt)
    player.ghostTime = Math.max(0, player.ghostTime - dt)
    player.wingTime = Math.max(0, player.wingTime - dt)
    state.followerX += (player.visualX - state.followerX) * (1 - Math.exp(-3 * dt))
    this.updateFollowerObstacleAvoidance(dt)
    state.speed = Math.min(
      GAME.maxSpeed,
      GAME.startSpeed + GAME.acceleration * state.elapsed,
    )
    const move = state.speed * dt
    state.distance += move
    player.runPhase += move * 1.15

    this.starChainTimer -= dt
    if (this.starChainTimer <= 0) {
      if (this.starChain > 0) this.resetStarChain()
    }

    this.updateJump(dt, 'land')
    this.updateVisualX(dt)

    // Recover a heart when far enough ahead and not at max.
    const gained = Math.floor((state.distance - this.distanceAtLastHeart) / GAME.heartRecoveryDistance)
    if (gained > 0 && player.stumbles > 0) {
      player.stumbles = Math.max(0, player.stumbles - gained)
      this.distanceAtLastHeart += gained * GAME.heartRecoveryDistance
      if (player.stumbles < GAME.maxStumbles) this.cue('heartBack')
    }

    while (state.distance >= this.nextSpawnAt) {
      const difficulty = Math.min(1, state.distance / GAME.difficultyDistance)
      const row = generateRow(this.rng, difficulty, GAME.spawnZ, this.rowNumber, state.player.lane)
      this.rowNumber++
      for (const spec of row.obstacles) {
        const info = OBSTACLE_INFO[spec.kind]
        state.obstacles.push({
          id: this.nextId++,
          kind: spec.kind,
          lane: spec.lane,
          z: spec.z,
          jumpable: info.jumpable,
          clearance: info.clearance,
          resolved: false,
        })
      }
      for (const spec of row.stars) {
        const star: Collectible = {
          id: this.nextId++,
          lane: spec.lane,
          z: spec.z,
          y: spec.y,
          collected: false,
        }
        const specWithPower = spec as StarSpec & { power?: Power }
        if (specWithPower.power) {
          star.power = specWithPower.power
        }
        state.collectibles.push(star)
      }
      const interval =
        GAME.startInterval + (GAME.minInterval - GAME.startInterval) * difficulty
      this.nextSpawnAt = state.distance + state.speed * interval
    }

    this.moveObstacles(move)
    if (state.mode === 'over') return

    this.moveCollectibles(move)
    state.obstacles = state.obstacles.filter(o =>
      o.z + (o.kind === 'bus' || o.kind === 'rampBus' ? GAME.busLength : 0) > GAME.removeZ)
    state.collectibles = state.collectibles.filter(
      (star) => !star.collected && star.z > GAME.removeZ,
    )

    this.updateSparks(dt, move)
    this.updateDecor(dt, state.speed)

    state.score = this.computeScore()
    this.pushHud(dt, false)
  }

  private moveObstacles(move: number): void {
    const state = this.state
    const player = state.player

    let floor = 0
    for (const obstacle of state.obstacles) {
      obstacle.z -= move
      if (obstacle.kind === 'bus' || obstacle.kind === 'rampBus') {
        if (obstacle.resolved || obstacle.lane !== player.lane) continue
        const front = obstacle.z - GAME.hitZ
        if (obstacle.kind === 'rampBus' && front > 0 && front <= GAME.rampLength) {
          floor = GAME.roofHeight * (1 - front / GAME.rampLength)
          continue
        }
        if (front > 0 || front < -GAME.busLength) continue
        if (player.floorY + player.jumpY >= GAME.roofHeight - 0.02 ||
            (obstacle.kind === 'rampBus' && player.floorY > 0 && front >= -move)) {
          floor = GAME.roofHeight
          continue
        }
        // Side-entry below roof height counts as a hit as well.
      }
      if (obstacle.resolved || obstacle.z > GAME.hitZ) continue
      obstacle.resolved = true
      if (obstacle.lane !== player.lane) continue
      if (obstacle.jumpable && player.jumpY >= obstacle.clearance) continue
      if (obstacle.kind === 'banner' && player.duckTime > 0 && !player.airborne) {
        this.cue('duck')
        continue
      }
      if (player.recovery > 0) continue
      // Ghost power: phase through obstacles
      if (player.ghostTime > 0) {
        this.createStarSparks({ id: 0, lane: player.lane, y: 0.8, z: 0, collected: false } as any)
        this.cue('ghost')
        continue
      }
      if (player.shield) {
        player.shield = false
        this.createCrashSparks(player.lane)
        this.cue('shield')
        continue
      }
      player.stumbles++
      state.hitKind = obstacle.kind
      if (player.stumbles >= GAME.maxStumbles) {
        this.crash(obstacle)
        return
      }
      player.recovery = GAME.stumbleRecovery
      this.createCrashSparks(player.lane)
      this.cue('stumble')
    }
    if (floor < player.floorY) {
      player.jumpY += player.floorY - floor
      player.airborne = true
      player.duckTime = 0
    } else if (player.airborne && floor > player.floorY) {
      player.jumpY = Math.max(0, player.jumpY - (floor - player.floorY))
    }
    player.floorY = floor
  }

  /** Makes the ranger avoid obstacles by shifting laterally when one is in its lane ahead. */
  private updateFollowerObstacleAvoidance(dt: number): void {
    const state = this.state
    if (state.mode !== 'run') return

    const followerZ = this.getFollowerZ()
    const followerLane = Math.round(state.followerX) as Lane
    const avoidDistance = 2.5 // How far ahead to look for obstacles

    for (const obstacle of state.obstacles) {
      // Only consider obstacles ahead of the follower but not too far
      const dz = obstacle.z - followerZ
      if (dz < 0 || dz > avoidDistance) continue
      if (obstacle.kind === 'bus' || obstacle.kind === 'rampBus') continue // Buses are tall, ranger goes under

      // If obstacle is in the follower's lane, try to shift to a free lane
      if (obstacle.lane === followerLane) {
        const freeLanes = LANES.filter(l => l !== followerLane)
        // Prefer the lane the player is moving towards, or the closest free lane
        const targetLane = freeLanes.find(l => l === state.player.lane) ?? freeLanes[0]
        if (targetLane !== undefined) {
          // Smoothly move followerX toward the target lane
          const avoidStrength = 1 - Math.exp(-dt * 8)
          state.followerX += (targetLane - state.followerX) * avoidStrength
        }
        break // Only avoid the closest obstacle
      }
    }
  }

  getDuckHint(): DuckHint {
    const { obstacles, player, speed, mode } = this.state
    if (mode !== 'run') return null
    let seconds = Infinity
    for (const obstacle of obstacles) {
      if (obstacle.kind === 'banner' && !obstacle.resolved && obstacle.lane === player.lane) {
        seconds = Math.min(seconds, (obstacle.z - GAME.hitZ) / speed)
      }
    }
    // "Now" fits inside the actual duck window, even if the player reacts immediately.
    return seconds < GAME.duckSeconds - 0.1 ? 'now' : seconds < 1.6 ? 'prepare' : null
  }

  private moveCollectibles(move: number): void {
    const state = this.state
    const player = state.player
    const center = player.floorY + player.jumpY + GAME.playerCenterHeight

    for (const star of state.collectibles) {
      const previousZ = star.z
      star.z -= move
      if (star.collected) continue
      if (previousZ < -GAME.starHitZ || star.z > GAME.starHitZ) continue
      const attracted = !star.power && player.magnetTime > 0
      if (!attracted && (star.lane !== player.lane || Math.abs(star.y - center) > GAME.starReach)) continue

      star.collected = true
      if (star.power) {
        switch (star.power) {
          case 'shield':
            player.shield = true
            this.cue('shield')
            break
          case 'magnet':
            player.magnetTime = GAME.magnetSeconds
            this.cue('magnet')
            break
          case 'doubleStars':
            player.doubleStarsTime = 10
            this.cue('doubleStars')
            break
          case 'slowMo':
            player.slowMoTime = 6
            this.cue('slowMo')
            break
          case 'ghost':
            player.ghostTime = 5
            this.cue('ghost')
            break
          case 'wing':
            player.wingTime = 7
            player.airborne = true
            player.vy = GAME.jumpVelocity * 0.7
            player.floorY = 0
            this.cue('wing')
            break
        }
        this.createStarSparks(star)
        continue
      }
      state.collectedStars += 1
      this.starChainTimer = GAME.starChainWindow
      const chainValue = this.starChain + Math.floor(this.starChain / GAME.starChainOctaves) * 12
      this.cue('star', chainValue)
      this.starChain += 1
      this.createStarSparks(star)
    }
  }

  getFollowerZ(): number {
    const caught = this.state.mode === 'over'
    if (caught) return GAME.followerCatchZ
    return GAME.followerStartZ + this.state.player.stumbles * GAME.followerStumbleStep
  }

  getFollowerX(): number {
    const caught = this.state.mode === 'over'
    return caught ? this.state.player.visualX - 0.30 : this.state.followerX * 0.88 - 0.34
  }

  getStarChain(): number {
    return this.starChain
  }

  resetStarChain(): void {
    this.starChain = 0
    this.starChainTimer = 0
  }

  private crash(obstacle: Obstacle): void {
    const state = this.state
    state.mode = 'over'
    state.hitKind = obstacle.kind
    state.score = this.computeScore()
    this.createCrashSparks(obstacle.lane)

    this.lastHudScore = state.score
    this.lastHudStars = state.collectedStars
    this.callbacks.onHud?.({ score: state.score, stars: state.collectedStars })
    this.cue('crash')
    this.callbacks.onGameOver?.({
      score: state.score,
      stars: state.collectedStars,
      distance: state.distance,
      duration: state.elapsed,
      hitKind: obstacle.kind,
    })
  }

  // ------------------------------------------------------------------ physics

  private updateJump(dt: number, landCue: SoundCue | null): void {
    const player = this.state.player
    if (!player.airborne) return

    const gravity = player.wingTime > 0 ? GAME.gravity * 0.25 : GAME.gravity
    const minVy = player.wingTime > 0 ? -1.5 : -Infinity

    player.jumpY += player.vy * dt
    player.vy -= gravity * dt
    if (player.vy < minVy) player.vy = minVy

    if (player.jumpY <= 0 && player.vy < 0) {
      player.jumpY = 0
      player.vy = 0
      player.airborne = false
      if (landCue) this.cue(landCue)
    }
  }

  private updateVisualX(dt: number): void {
    const player = this.state.player
    const blend = 1 - Math.exp(-dt * 24)
    player.visualX += (player.lane - player.visualX) * blend
    if (Math.abs(player.lane - player.visualX) < 0.005) player.visualX = player.lane
  }

  // -------------------------------------------------------------------- decor

  private spawnDecorItem(z: number): void {
    const side = this.rng() < 0.5 ? -1 : 1
    const roll = this.rng()
    const kind: DecorKind =
      roll < 0.42 ? 'tree' : roll < 0.62 ? 'bush' : roll < 0.82 ? 'flowers' : 'lamp'
    const item: DecorItem = {
      id: this.nextId++,
      kind,
      x: side * (2.15 + this.rng() * 2.4),
      z,
      variant: this.rng(),
      flip: this.rng() < 0.5,
    }
    this.state.decor.push(item)
  }

  private seedDecor(): void {
    for (let z = 2; z <= GAME.spawnZ; z += 3.4) {
      this.spawnDecorItem(z + this.rng() * 2.4)
      if (this.rng() < 0.55) this.spawnDecorItem(z + this.rng() * 3)
    }
  }

  private updateDecor(dt: number, speed: number): void {
    const state = this.state
    this.decorCountdown -= dt
    while (this.decorCountdown <= 0) {
      const count = this.rng() < 0.35 ? 2 : 1
      for (let i = 0; i < count; i += 1) {
        this.spawnDecorItem(GAME.spawnZ + this.rng() * 4)
      }
      this.decorCountdown += GAME.decorStepSeconds
    }

    const move = speed * dt
    for (const item of state.decor) item.z -= move
    state.decor = state.decor.filter((item) => item.z > -3)
  }

  // ------------------------------------------------------------------- sparks

  private createStarSparks(star: Collectible): void {
    for (let i = 0; i < 9; i += 1) {
      const angle = (Math.PI * 2 * i) / 9 + this.rng() * 0.5
      const speed = 0.8 + this.rng() * 1.6
      const life = 0.45 + this.rng() * 0.3
      this.state.sparks.push({
        id: this.nextId++,
        x: star.lane,
        y: star.y,
        z: Math.min(0, star.z),
        vx: Math.cos(angle) * speed,
        vy: Math.abs(Math.sin(angle)) * speed * 0.8 + 0.5,
        vz: (this.rng() - 0.5) * 1.2,
        life,
        maxLife: life,
        color: STAR_COLORS[Math.floor(this.rng() * STAR_COLORS.length)] ?? '#ffd24a',
        size: 0.07 + this.rng() * 0.08,
      })
    }
  }

  private createCrashSparks(lane: Lane): void {
    const colors = ['#ffd24a', '#ff8fa8', '#fff4ed', '#f48eaa', '#bcebc9']
    for (let i = 0; i < 16; i += 1) {
      const angle = (Math.PI * 2 * i) / 16 + this.rng() * 0.4
      const speed = 1.2 + this.rng() * 2.2
      const life = 0.5 + this.rng() * 0.4
      this.state.sparks.push({
        id: this.nextId++,
        x: lane + Math.cos(angle) * 0.15,
        y: 0.6 + Math.abs(Math.sin(angle)) * 0.4,
        z: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.abs(Math.sin(angle)) * speed + 0.8,
        vz: (this.rng() - 0.5) * 1.6,
        life,
        maxLife: life,
        color: colors[Math.floor(this.rng() * colors.length)] ?? '#ffd24a',
        size: 0.08 + this.rng() * 0.09,
      })
    }
  }

  private updateSparks(dt: number, move: number): void {
    const state = this.state
    for (const spark of state.sparks) {
      spark.life -= dt
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
      spark.z -= move * 0.35 - spark.vz * dt
      spark.vy -= 2.4 * dt
    }
    state.sparks = state.sparks.filter((spark) => spark.life > 0 && spark.y > -0.1)
  }

  // ------------------------------------------------------------------ scoring

  private computeScore(): number {
    const state = this.state
    return Math.floor(state.distance) + state.collectedStars * GAME.starPoints
  }

  private pushHud(dt: number, force: boolean): void {
    const state = this.state
    this.hudCooldown = Math.max(0, this.hudCooldown - dt)
    if (!force && this.hudCooldown > 0) return
    if (state.score === this.lastHudScore && state.collectedStars === this.lastHudStars) {
      return
    }
    this.lastHudScore = state.score
    this.lastHudStars = state.collectedStars
    this.hudCooldown = 0.07
    this.callbacks.onHud?.({ score: state.score, stars: state.collectedStars })
  }

  private cue(cue: SoundCue, value?: number): void {
    this.callbacks.onCue?.(cue, value)
  }
}
