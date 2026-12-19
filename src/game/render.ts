import { GAME } from './constants'
import { scenery, type SceneryPalette } from './sceneryPalette'
import type {
  Avatar,
  Collectible,
  DecorItem,
  EngineState,
  Obstacle,
  PlayerState,
  Spark,
} from './types'

export interface Viewport {
  width: number
  height: number
}

interface Camera {
  colors: SceneryPalette
  width: number
  height: number
  cx: number
  horizonY: number
  baseY: number
  drop: number
  laneSpread: number
  attract: boolean
}

interface Projection {
  x: number
  y: number
  /** Pixels per world unit at this depth. */
  k: number
  s: number
}

const TAU = Math.PI * 2

export function computeCamera(width: number, height: number, attract: boolean, avatar: Avatar): Camera {
  const short = height < 560
  const horizonY = height * (attract ? 0.3 : 0.34)
  const baseY = height * (attract ? 0.6 : short ? 0.66 : 0.70)
  const laneSpread = Math.min(
    width * (attract ? 0.24 : 0.255),
    height * (attract ? 0.13 : short ? 0.14 : 0.155),
  )
  return {
    colors: scenery[avatar],
    width,
    height,
    cx: width / 2,
    horizonY,
    baseY,
    drop: baseY - horizonY,
    laneSpread,
    attract,
  }
}

function project(cam: Camera, xLane: number, z: number, heightWorld = 0): Projection {
  const s = GAME.camZ / (Math.max(z, -GAME.camZ + 0.4) + GAME.camZ)
  return {
    x: cam.cx + xLane * cam.laneSpread * s,
    y: cam.horizonY + cam.drop * s - heightWorld * cam.laneSpread * s,
    k: cam.laneSpread * s,
    s,
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function roundedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath()
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  ctx.roundRect(x, y, w, h, radius)
}

function circlePath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, r), 0, TAU)
}

function ellipsePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rotation = 0,
): void {
  ctx.beginPath()
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rotation, 0, TAU)
}

function starPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  points = 5,
  rotation = -Math.PI / 2,
): void {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = rotation + (i * Math.PI) / points
    const px = x + Math.cos(angle) * radius
    const py = y + Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

// -------------------------------------------------------------------- scene

export function drawScene(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  state: EngineState,
  avatar: Avatar,
): void {
  const cam = computeCamera(view.width, view.height, state.mode === 'attract', avatar)

  ctx.save()
  drawSky(ctx, cam, state.clock)
  drawCity(ctx, cam, state.distance)
  drawHills(ctx, cam)
  drawGround(ctx, cam)
  drawGrassStreaks(ctx, cam, state.distance)
  drawTrack(ctx, cam, state.distance)

  type Item = { z: number; draw: () => void }
  const items: Item[] = []

  for (const decor of state.decor) {
    items.push({ z: decor.z, draw: () => drawDecor(ctx, cam, decor, state.clock) })
  }
  for (const obstacle of state.obstacles) {
    items.push({ z: obstacle.z, draw: () => drawObstacle(ctx, cam, obstacle, state.clock) })
  }
  for (const star of state.collectibles) {
    if (star.collected) continue
    items.push({ z: star.z, draw: () => drawCollectible(ctx, cam, star, state.clock) })
  }
  for (const spark of state.sparks) {
    items.push({ z: spark.z, draw: () => drawSpark(ctx, cam, spark, state.clock) })
  }

  items.sort((a, b) => b.z - a.z)
  for (const item of items) item.draw()

  drawPlayer(ctx, cam, state, avatar)
  if (state.mode !== 'attract') drawFollower(ctx, cam, state)
  drawSoftVignette(ctx, cam)
  ctx.restore()
}

function drawFollower(ctx: CanvasRenderingContext2D, cam: Camera, state: EngineState): void {
  const caught = state.mode === 'over'
  const z = caught ? GAME.followerCatchZ : GAME.followerStartZ + state.player.stumbles * GAME.followerStumbleStep
  const x = caught ? state.player.visualX - 0.30 : state.followerX * 0.88 - 0.34
  const p = project(cam, x, z)
  const k = p.k
  const swing = Math.cos(state.player.runPhase)
  groundShadow(ctx, p.x, p.y, k * 0.31, k * 0.085)
  ctx.save()
  ctx.translate(p.x, p.y - Math.abs(swing) * k * 0.035)
  ctx.lineCap = 'round'
  drawRunnerLegs(ctx, k, true, swing, '#52683f')
  drawRunnerBody(ctx, k, 'ranger')
  drawRunnerArms(ctx, k, true, swing, '#397756')
  // Rear view: nape, brim, crown and a shoulder strap crossing the jacket.
  ctx.fillStyle = '#634637'
  ellipsePath(ctx, 0, -1.04*k, 0.23*k, 0.235*k)
  ctx.fill()
  ctx.fillStyle = '#52683f'
  ellipsePath(ctx, 0, -1.19*k, 0.34*k, 0.075*k)
  ctx.fill()
  roundedPath(ctx, -0.22*k, -1.43*k, 0.44*k, 0.25*k, 0.075*k)
  ctx.fill()
  ctx.fillStyle = '#b9b178'
  ctx.fillRect(-0.215*k, -1.24*k, 0.43*k, 0.05*k)
  ctx.strokeStyle = '#664f38'
  ctx.lineWidth = 0.055*k
  ctx.beginPath()
  ctx.moveTo(-0.13*k, -0.79*k)
  ctx.lineTo(0.16*k, -0.43*k)
  ctx.stroke()
  ctx.restore()
}

function drawSky(ctx: CanvasRenderingContext2D, cam: Camera, clock: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, cam.horizonY)
  sky.addColorStop(0, cam.colors.sky)
  sky.addColorStop(0.55, '#d6efff')
  sky.addColorStop(1, cam.colors.haze)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, cam.width, cam.horizonY + 2)

  // Sun with a soft glow.
  const sunX = cam.width * 0.8
  const sunY = cam.horizonY * 0.34
  const sunR = Math.max(22, Math.min(cam.width, cam.height * 1.2) * 0.058)
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 3)
  glow.addColorStop(0, 'rgba(255, 236, 160, 0.75)')
  glow.addColorStop(1, 'rgba(255, 236, 160, 0)')
  ctx.fillStyle = glow
  circlePath(ctx, sunX, sunY, sunR * 3)
  ctx.fill()
  ctx.fillStyle = '#ffe27a'
  circlePath(ctx, sunX, sunY, sunR)
  ctx.fill()
  ctx.fillStyle = '#fff2b8'
  circlePath(ctx, sunX - sunR * 0.18, sunY - sunR * 0.18, sunR * 0.62)
  ctx.fill()

  // Slow clouds.
  const cloudSpan = cam.width + 280
  for (let i = 0; i < 5; i += 1) {
    const drift = clock * (4.5 + i * 1.4)
    const base = (i * 0.23 + 0.06) * cam.width
    const x = ((base + drift) % cloudSpan) - 140
    const y = cam.horizonY * (0.18 + (i % 3) * 0.17)
    const r = Math.max(11, Math.min(cam.width, cam.height) * 0.036) * (0.75 + (i % 2) * 0.35)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)'
    ellipsePath(ctx, x, y, r * 1.25, r * 0.55)
    ctx.fill()
    ellipsePath(ctx, x - r * 0.85, y + r * 0.16, r * 0.72, r * 0.4)
    ctx.fill()
    ellipsePath(ctx, x + r * 0.82, y + r * 0.12, r * 0.78, r * 0.42)
    ctx.fill()
    ellipsePath(ctx, x + r * 0.12, y - r * 0.34, r * 0.7, r * 0.5)
    ctx.fill()
  }
}

function drawCity(ctx: CanvasRenderingContext2D, cam: Camera, distance: number): void {
  const unit = Math.min(cam.width / 12, cam.height / 15)
  const drift = Math.sin(distance / 90) * unit * 0.3
  for (let i = -1; i < cam.width / unit + 1; i++) {
    const x = i * unit + drift
    const h = (1.15 + 1.25 * Math.abs(Math.sin(i * 2.41))) * unit
    const y = cam.horizonY - h
    ctx.fillStyle = cam.colors.towers[Math.abs(i) % 3] ?? cam.colors.haze
    ctx.fillRect(x, y, unit * 0.88, h)
    ctx.fillStyle = 'rgba(255,250,230,.66)'
    for (let row = 0.2; row < h / unit; row += 0.39) {
      for (const col of [0.16, 0.5]) ctx.fillRect(x + unit * col, y + unit * row, unit * 0.16, unit * 0.15)
    }
  }
}

function hillCrest(u: number, amplitude: number, phase: number): number {
  return (
    amplitude *
    (0.55 + 0.27 * Math.sin(u * 8.5 + phase) + 0.18 * Math.sin(u * 17 + phase * 1.7))
  )
}

function drawHills(ctx: CanvasRenderingContext2D, cam: Camera): void {
  const layers = [
    { color: '#d3edd7', amplitude: cam.height * 0.075, phase: 0.6 },
    { color: cam.colors.hill, amplitude: cam.height * 0.045, phase: 2.4 },
  ]
  const segments = 56
  for (const layer of layers) {
    ctx.fillStyle = layer.color
    ctx.beginPath()
    ctx.moveTo(0, cam.horizonY + 4)
    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments
      const x = u * cam.width
      const y = cam.horizonY - hillCrest(u, layer.amplitude, layer.phase)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(cam.width, cam.horizonY + 4)
    ctx.closePath()
    ctx.fill()
  }

  // A few tiny distant trees along the front hill.
  ctx.fillStyle = 'rgba(140, 199, 152, 0.85)'
  for (let i = 0; i < 18; i += 1) {
    const u = (i + 0.5) / 18
    const x = u * cam.width + Math.sin(i * 12.3) * 12
    const y =
      cam.horizonY - hillCrest(u, cam.height * 0.045, 2.4) - (i % 3) * cam.height * 0.006
    const r = Math.max(3, cam.height * (0.006 + (i % 3) * 0.0022))
    circlePath(ctx, x, y, r)
    ctx.fill()
    ctx.fillRect(x - 1, y, 2, r * 0.9)
  }

  // Warm haze at the horizon.
  const haze = ctx.createLinearGradient(0, cam.horizonY - cam.height * 0.05, 0, cam.horizonY + cam.height * 0.03)
  haze.addColorStop(0, 'rgba(255, 244, 237, 0)')
  haze.addColorStop(0.6, 'rgba(255, 244, 237, 0.42)')
  haze.addColorStop(1, 'rgba(255, 244, 237, 0)')
  ctx.fillStyle = haze
  ctx.fillRect(0, cam.horizonY - cam.height * 0.05, cam.width, cam.height * 0.08)
}

function drawGround(ctx: CanvasRenderingContext2D, cam: Camera): void {
  const ground = ctx.createLinearGradient(0, cam.horizonY, 0, cam.height)
  ground.addColorStop(0, cam.colors.horizon)
  ground.addColorStop(1, cam.colors.lawn)
  ctx.fillStyle = ground
  ctx.fillRect(0, cam.horizonY, cam.width, cam.height - cam.horizonY)
}

/** Thin moving patches on the grass that sell the sense of speed. */
function drawGrassStreaks(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  distance: number,
): void {
  const period = 2.9
  const length = 1.35
  const lanes = [-3.65, -2.85, -2.2, 2.2, 2.85, 3.65]
  const from = Math.floor((distance - 2) / period)
  const to = Math.floor((distance + 27) / period)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
  for (const lane of lanes) {
    const offset = Math.abs(lane) * 0.37
    for (let n = from; n <= to; n += 1) {
      const zNear = n * period + offset - distance
      const zFar = zNear + length
      if (zFar < -2 || zNear > 28) continue
      groundQuad(ctx, cam, lane, 0.11, zNear, zFar)
    }
  }
}

function groundQuad(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  xCenter: number,
  halfWidth: number,
  zNear: number,
  zFar: number,
): void {
  const near = project(cam, xCenter, zNear)
  const far = project(cam, xCenter, zFar)
  const wn = halfWidth * near.k
  const wf = halfWidth * far.k
  ctx.beginPath()
  ctx.moveTo(near.x - wn, near.y)
  ctx.lineTo(near.x + wn, near.y)
  ctx.lineTo(far.x + wf, far.y)
  ctx.lineTo(far.x - wf, far.y)
  ctx.closePath()
  ctx.fill()
}

function corridorPath(ctx: CanvasRenderingContext2D, cam: Camera, halfWidth: number): void {
  const sBottom = (cam.height - cam.horizonY) / cam.drop
  const bottomHalf = halfWidth * cam.laneSpread * sBottom
  ctx.beginPath()
  ctx.moveTo(cam.cx, cam.horizonY)
  ctx.lineTo(cam.cx + bottomHalf, cam.height)
  ctx.lineTo(cam.cx - bottomHalf, cam.height)
  ctx.closePath()
}

function drawTrack(ctx: CanvasRenderingContext2D, cam: Camera, distance: number): void {
  ctx.fillStyle = cam.colors.curb
  corridorPath(ctx, cam, 1.82)
  ctx.fill()

  const path = ctx.createLinearGradient(0, cam.horizonY, 0, cam.height)
  path.addColorStop(0, cam.colors.pavement)
  path.addColorStop(1, cam.colors.road)
  ctx.fillStyle = path
  corridorPath(ctx, cam, 1.7)
  ctx.fill()
  for (const lane of [-1, 0, 1]) {
    ctx.fillStyle = cam.colors.sleepers
    for (let z = -(distance % 1.7) - 1.7; z < 32; z += 1.7) groundQuad(ctx, cam, lane, 0.32, z, z + 0.11)
    for (const edge of [-0.24, 0.24]) {
      ctx.fillStyle = cam.colors.rails
      groundQuad(ctx, cam, lane + edge, 0.021, -3, 160)
    }
  }

  // Soft band of light down the middle of the path.
  const sheen = ctx.createLinearGradient(cam.cx - cam.laneSpread * 0.6, 0, cam.cx + cam.laneSpread * 0.6, 0)
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0)')
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.32)')
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = sheen
  corridorPath(ctx, cam, 1.12)
  ctx.fill()

  // Dashed lane dividers.
  const period = 2.6
  const length = 1.15
  const from = Math.floor((distance - 2.2) / period)
  const to = Math.floor((distance + 27) / period)
  ctx.fillStyle = cam.colors.marker
  for (const side of [-0.5, 0.5]) {
    for (let n = from; n <= to; n += 1) {
      const zNear = n * period - distance
      const zFar = zNear + length
      if (zFar < -2.2 || zNear > 28) continue
      groundQuad(ctx, cam, side, 0.048, zNear, zFar)
    }
  }

  // Tiny decorative edge dots, like painted stones along the path.
  ctx.fillStyle = cam.colors.stones
  for (const side of [-1.7, 1.7]) {
    for (let n = from; n <= to; n += 1) {
      const z = n * period + 1.1 - distance
      if (z < -1.5 || z > 26) continue
      const p = project(cam, side, z)
      circlePath(ctx, p.x, p.y, Math.max(1, 0.06 * p.k))
      ctx.fill()
    }
  }
}

function drawSoftVignette(ctx: CanvasRenderingContext2D, cam: Camera): void {
  const vignette = ctx.createRadialGradient(
    cam.width / 2,
    cam.height * 0.55,
    Math.min(cam.width, cam.height) * 0.32,
    cam.width / 2,
    cam.height * 0.55,
    Math.max(cam.width, cam.height) * 0.78,
  )
  vignette.addColorStop(0, 'rgba(87, 54, 78, 0)')
  vignette.addColorStop(1, 'rgba(87, 54, 78, 0.14)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, cam.width, cam.height)
}

// -------------------------------------------------------------------- decor

function groundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.14,
): void {
  ctx.fillStyle = `rgba(60, 100, 70, ${alpha})`
  ellipsePath(ctx, x, y, rx, ry)
  ctx.fill()
}

function drawDecor(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  decor: DecorItem,
  clock: number,
): void {
  const p = project(cam, decor.x, decor.z)
  if (p.k < 0.6) return
  switch (decor.kind) {
    case 'tree':
      drawTree(ctx, p.x, p.y, p.k, decor.variant, clock, cam.colors)
      break
    case 'bush':
      drawBush(ctx, p.x, p.y, p.k, decor.variant)
      break
    case 'flowers':
      drawFlowers(ctx, p.x, p.y, p.k, decor.variant, decor.flip)
      break
    case 'lamp':
      drawLamp(ctx, p.x, p.y, p.k)
      break
  }
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  k: number,
  variant: number,
  clock: number,
  colors: SceneryPalette,
): void {
  const sc = 0.88 + variant * 0.32
  const kk = k * sc
  const sway = Math.sin(clock * 1.2 + variant * 9) * 0.035 * kk
  groundShadow(ctx, x, y + 0.02 * kk, 0.5 * kk, 0.13 * kk, 0.2)

  // Trunk.
  ctx.fillStyle = '#b9805f'
  roundedPath(ctx, x - 0.085 * kk, y - 0.98 * kk, 0.17 * kk, 1.0 * kk, 0.07 * kk)
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
  roundedPath(ctx, x - 0.06 * kk, y - 0.94 * kk, 0.05 * kk, 0.86 * kk, 0.03 * kk)
  ctx.fill()

  // Blossom canopy.
  const cx = x + sway
  const cy = y - 1.42 * kk
  ctx.fillStyle = colors.canopy
  circlePath(ctx, cx - 0.34 * kk, cy + 0.14 * kk, 0.38 * kk)
  ctx.fill()
  circlePath(ctx, cx + 0.35 * kk, cy + 0.08 * kk, 0.4 * kk)
  ctx.fill()
  circlePath(ctx, cx, cy + 0.22 * kk, 0.42 * kk)
  ctx.fill()
  ctx.fillStyle = colors.leaves
  circlePath(ctx, cx, cy - 0.14 * kk, 0.44 * kk)
  ctx.fill()
  circlePath(ctx, cx - 0.24 * kk, cy - 0.02 * kk, 0.3 * kk)
  ctx.fill()
  circlePath(ctx, cx + 0.22 * kk, cy - 0.06 * kk, 0.3 * kk)
  ctx.fill()
  ctx.fillStyle = colors.buds
  circlePath(ctx, cx - 0.2 * kk, cy - 0.24 * kk, 0.13 * kk)
  ctx.fill()
  circlePath(ctx, cx + 0.12 * kk, cy - 0.32 * kk, 0.1 * kk)
  ctx.fill()
  circlePath(ctx, cx + 0.3 * kk, cy - 0.02 * kk, 0.08 * kk)
  ctx.fill()
}

function drawBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  k: number,
  variant: number,
): void {
  const sc = 0.85 + variant * 0.4
  const kk = k * sc
  groundShadow(ctx, x, y + 0.01 * kk, 0.42 * kk, 0.1 * kk, 0.18)
  ctx.fillStyle = '#7cc796'
  circlePath(ctx, x - 0.22 * kk, y - 0.17 * kk, 0.24 * kk)
  ctx.fill()
  circlePath(ctx, x + 0.22 * kk, y - 0.15 * kk, 0.23 * kk)
  ctx.fill()
  circlePath(ctx, x, y - 0.27 * kk, 0.28 * kk)
  ctx.fill()
  ctx.fillStyle = '#a7dfb2'
  circlePath(ctx, x - 0.1 * kk, y - 0.3 * kk, 0.15 * kk)
  ctx.fill()
  circlePath(ctx, x + 0.14 * kk, y - 0.22 * kk, 0.13 * kk)
  ctx.fill()
  // Tiny blossoms.
  const dots: Array<[number, number, string]> = [
    [-0.2, -0.2, '#fff4ed'],
    [0.06, -0.36, '#ffd0e5'],
    [0.24, -0.17, '#fff0bc'],
  ]
  for (const [dx, dy, color] of dots) {
    ctx.fillStyle = color
    circlePath(ctx, x + dx * kk, y + dy * kk, 0.055 * kk)
    ctx.fill()
  }
}

function drawFlowers(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  k: number,
  variant: number,
  flip: boolean,
): void {
  const sc = 0.85 + variant * 0.35
  const kk = k * sc
  const dir = flip ? -1 : 1
  groundShadow(ctx, x, y + 0.01 * kk, 0.32 * kk, 0.08 * kk, 0.15)
  const palette = ['#f48eaa', '#ffd76a', '#c9b6f5']
  const stems: Array<[number, number, number]> = [
    [-0.17, 0.34, -0.06],
    [0.0, 0.46, 0.02],
    [0.17, 0.3, 0.08],
  ]
  stems.forEach(([dx, height, lean], index) => {
    const topX = x + (dx + lean * dir) * kk
    const topY = y - height * kk
    const baseX = x + dx * kk
    ctx.strokeStyle = '#62b97d'
    ctx.lineWidth = Math.max(1, 0.038 * kk)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(baseX, y)
    ctx.quadraticCurveTo(baseX, y - height * kk * 0.5, topX, topY)
    ctx.stroke()
    // Leaf.
    ctx.fillStyle = '#8fd3a0'
    ellipsePath(
      ctx,
      baseX + (0.08 + index * 0.015) * kk * dir,
      y - height * kk * 0.42,
      0.085 * kk,
      0.04 * kk,
      -0.6 * dir,
    )
    ctx.fill()
    // Petals.
    const color = palette[index % palette.length]!
    ctx.fillStyle = color
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = (petal / 5) * TAU + index * 0.4
      circlePath(ctx, topX + Math.cos(angle) * 0.07 * kk, topY + Math.sin(angle) * 0.07 * kk, 0.062 * kk)
      ctx.fill()
    }
    ctx.fillStyle = '#fff4ed'
    circlePath(ctx, topX, topY, 0.045 * kk)
    ctx.fill()
  })
}

function drawLamp(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  groundShadow(ctx, x, y + 0.02 * k, 0.2 * k, 0.07 * k, 0.18)
  ctx.fillStyle = '#9d7d98'
  roundedPath(ctx, x - 0.04 * k, y - 1.52 * k, 0.08 * k, 1.52 * k, 0.035 * k)
  ctx.fill()
  ctx.fillStyle = '#b090aa'
  roundedPath(ctx, x - 0.12 * k, y - 0.1 * k, 0.24 * k, 0.1 * k, 0.05 * k)
  ctx.fill()

  const glow = ctx.createRadialGradient(x, y - 1.68 * k, 0.02 * k, x, y - 1.68 * k, 0.42 * k)
  glow.addColorStop(0, 'rgba(255, 236, 150, 0.6)')
  glow.addColorStop(1, 'rgba(255, 236, 150, 0)')
  ctx.fillStyle = glow
  circlePath(ctx, x, y - 1.68 * k, 0.42 * k)
  ctx.fill()

  ctx.fillStyle = '#ffe38a'
  ctx.strokeStyle = '#ecc35e'
  ctx.lineWidth = Math.max(1, 0.028 * k)
  circlePath(ctx, x, y - 1.66 * k, 0.15 * k)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
  circlePath(ctx, x - 0.05 * k, y - 1.71 * k, 0.045 * k)
  ctx.fill()
  ctx.fillStyle = '#9d7d98'
  roundedPath(ctx, x - 0.13 * k, y - 1.86 * k, 0.26 * k, 0.07 * k, 0.035 * k)
  ctx.fill()
}

// ---------------------------------------------------------------- obstacles

function drawBus(ctx: CanvasRenderingContext2D, cam: Camera, bus: Obstacle): void {
  const { lane, z } = bus
  const h = GAME.roofHeight, length = GAME.busLength
  const near = Math.max(z, -2.8)
  if (z + length < near) return
  type Corner = [x: number, depth: number, height: number]
  const face = (color: string | CanvasGradient, corners: Corner[]) => {
    ctx.beginPath()
    corners.forEach(([x, depth, height], i) => {
      const p = project(cam, lane + x, depth, height)
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    })
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  const far = z + length, w = 0.44
  const side = lane > 0 ? -w : w
  face(cam.colors.side, [[side,near,0.15],[side,far,0.15],[side,far,h],[side,near,h]])
  for (let d = z + 0.2; d + 0.75 < far; d += 1.05) {
    if (d < near) continue
    face('#b8e5ed', [[side,d,0.72],[side,d+0.75,0.72],[side,d+0.75,1.25],[side,d,1.25]])
  }
  face(cam.colors.roof, [[-w,near,h],[w,near,h],[w,far,h],[-w,far,h]])
  if (near === z) {
    const p = project(cam, lane, z), k = p.k
    const rect = (x: number, y: number, width: number, height: number, color: string) => {
      roundedPath(ctx, p.x+x*k, p.y-y*k, width*k, height*k, k*0.05)
      ctx.fillStyle = color
      ctx.fill()
    }
    rect(-0.38,0.28,0.16,0.28,'#503e55')
    rect(0.22,0.28,0.16,0.28,'#503e55')
    rect(-w,h,2*w,h-0.12,cam.colors.bus)
    rect(-0.37,1.28,0.74,0.55,'#335769')
    rect(-0.32,1.22,0.27,0.41,'#92c8dc')
    rect(0.02,1.22,0.29,0.41,'#92c8dc')
    rect(-0.36,0.49,0.16,0.13,'#ffeb9b')
    rect(0.2,0.49,0.16,0.13,'#ffeb9b')
  }
  if (bus.kind !== 'rampBus' || z < -2.8) return
  const tip = Math.max(-2.8, z - GAME.rampLength)
  const rise = (depth: number) => h * (1 - (z - depth) / GAME.rampLength)
  face('#f3ae58', [[-w,tip,rise(tip)],[w,tip,rise(tip)],[w,z,h],[-w,z,h]])
  for (let d = z - 1; d > tip + 0.3; d -= 1.35) {
    face('#fff3cf', [[-0.33,d-0.3,rise(d-0.3)],[0,d+0.35,rise(d+0.35)],[0.33,d-0.3,rise(d-0.3)],[0,d,rise(d)]])
  }
}

/** Playful fast bus that targets player lane with cheerful flashing lights. */
function drawAggroBus(ctx: CanvasRenderingContext2D, cam: Camera, bus: Obstacle, clock: number): void {
  const { lane, z } = bus
  const h = GAME.roofHeight, length = GAME.busLength
  const near = Math.max(z, -2.8)
  if (z + length < near) return
  type Corner = [x: number, depth: number, height: number]
  const face = (color: string | CanvasGradient, corners: Corner[]) => {
    ctx.beginPath()
    corners.forEach(([x, depth, height], i) => {
      const p = project(cam, lane + x, depth, height)
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    })
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  const far = z + length, w = 0.44
  const side = lane > 0 ? -w : w
  // Friendly bus body - game palette colors (cream/rose/mint)
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, h)
  bodyGrad.addColorStop(0, '#fff4ed')
  bodyGrad.addColorStop(0.5, '#ffeef8')
  bodyGrad.addColorStop(1, '#fff0f5')
  face(bodyGrad, [[side,near,0.15],[side,far,0.15],[side,far,h],[side,near,h]])
  face(bodyGrad, [[-w,near,0.15],[-w,far,0.15],[-w,far,h],[-w,near,h]])
  // Windows - cheerful and bright
  for (let d = z + 0.3; d + 0.6 < far; d += 1.2) {
    if (d < near) continue
    const windowGrad = ctx.createLinearGradient(0, 0.72, 0, 1.25)
    windowGrad.addColorStop(0, 'rgba(255, 240, 250, 0.9)')
    windowGrad.addColorStop(1, 'rgba(255, 220, 240, 0.7)')
    face(windowGrad, [[side,d,0.72],[side,d+0.6,0.72],[side,d+0.6,1.25],[side,d,1.25]])
  }
  // Roof
  face('#fff4ed', [[-w,near,h],[w,near,h],[w,far,h],[-w,far,h]])
  // Front details at nearest point
  if (near === z) {
    const p = project(cam, lane, z), k = p.k
    const rect = (x: number, y: number, width: number, height: number, color: string) => {
      roundedPath(ctx, p.x+x*k, p.y-y*k, width*k, height*k, k*0.05)
      ctx.fillStyle = color
      ctx.fill()
    }
    // Headlights (friendly warm yellow)
    rect(-0.38,0.28,0.16,0.28,'#ffd24a')
    rect(0.22,0.28,0.16,0.28,'#ffd24a')
    rect(-w,h,2*w,h-0.12,'#fff4ed')
    rect(-0.37,1.28,0.74,0.55,'#fff0f5')
    // Cheerful flashing lights on top - pink/mint alternating (game colors!)
    const flashCycle = Math.floor(clock * 4) % 2
    const leftLightOn = flashCycle === 0
    const rightLightOn = flashCycle === 1
    // Left light (rose/pink)
    const leftColor = leftLightOn ? '#f48eaa' : '#ffd0e5'
    rect(-0.35, 1.55, 0.14, 0.14, leftColor)
    // Right light (mint)
    const rightColor = rightLightOn ? '#bcebc9' : '#d5f5e8'
    rect(0.21, 1.55, 0.14, 0.14, rightColor)
    // Light glow effect when on - soft game colors
    if (leftLightOn) {
      const glow = ctx.createRadialGradient(p.x - 0.28*k, p.y - 1.48*k, 0, p.x - 0.28*k, p.y - 1.48*k, 0.5*k)
      glow.addColorStop(0, 'rgba(244,142,170,0.5)')
      glow.addColorStop(1, 'rgba(244,142,170,0)')
      ctx.fillStyle = glow
      circlePath(ctx, p.x - 0.28*k, p.y - 1.48*k, 0.5*k)
      ctx.fill()
    }
    if (rightLightOn) {
      const glow = ctx.createRadialGradient(p.x + 0.28*k, p.y - 1.48*k, 0, p.x + 0.28*k, p.y - 1.48*k, 0.5*k)
      glow.addColorStop(0, 'rgba(188,235,201,0.5)')
      glow.addColorStop(1, 'rgba(188,235,201,0)')
      ctx.fillStyle = glow
      circlePath(ctx, p.x + 0.28*k, p.y - 1.48*k, 0.5*k)
      ctx.fill()
    }
    // Cute smile on front
    ctx.strokeStyle = '#a33270'
    ctx.lineWidth = Math.max(1, 0.025 * k)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(p.x, p.y - 0.9*k, 0.15*k, Math.PI * 0.2, Math.PI * 0.8)
    ctx.stroke()
    // Blush cheeks
    ctx.fillStyle = 'rgba(255, 143, 170, 0.4)'
    circlePath(ctx, p.x - 0.18*k, p.y - 0.95*k, 0.04*k)
    ctx.fill()
    circlePath(ctx, p.x + 0.18*k, p.y - 0.95*k, 0.04*k)
    ctx.fill()
  }
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  obstacle: Obstacle,
  clock: number,
): void {
  if (obstacle.kind === 'bus' || obstacle.kind === 'rampBus') {
    drawBus(ctx, cam, obstacle)
    return
  }
  if (obstacle.kind === 'aggroBus') {
    drawAggroBus(ctx, cam, obstacle, clock)
    return
  }
  const p = project(cam, obstacle.lane, obstacle.z)
  const k = p.k
  if (k < 0.5) return
  groundShadow(ctx, p.x, p.y + 0.02 * k, 0.43 * k, 0.115 * k, 0.2)
  switch (obstacle.kind) {
    case 'banner':
      // Friendly banner with game palette colors
      // Posts
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#e8c5a0'
        roundedPath(ctx, p.x + side * 0.44*k - 0.03*k, p.y - 1.35*k, 0.06*k, 1.35*k, 0.03*k)
        ctx.fill()
        // Post top decoration
        ctx.fillStyle = '#f48eaa'
        circlePath(ctx, p.x + side * 0.44*k, p.y - 1.38*k, 0.04*k)
        ctx.fill()
      }
      // Crossbar
      const barGrad = ctx.createLinearGradient(p.x - 0.48*k, 0, p.x + 0.48*k, 0)
      barGrad.addColorStop(0, '#fff4ed')
      barGrad.addColorStop(0.5, '#ffeef8')
      barGrad.addColorStop(1, '#fff0f5')
      ctx.fillStyle = barGrad
      roundedPath(ctx, p.x - 0.48*k, p.y - 1.48*k, 0.96*k, 0.55*k, 0.1*k)
      ctx.fill()
      // Decorative stripe
      ctx.fillStyle = '#ffd0e5'
      roundedPath(ctx, p.x - 0.48*k, p.y - 1.05*k, 0.96*k, 0.08*k, 0.04*k)
      ctx.fill()
      // Downward arrows (duck hint) - game colors
      for (let i = 0; i < 3; i++) {
        const x = p.x + (i - 1) * 0.30*k
        const arrowColor = i === 1 ? '#f48eaa' : '#ffd0e5'
        ctx.fillStyle = arrowColor
        roundedPath(ctx, x - 0.06*k, p.y - 1.43*k, 0.12*k, 0.23*k, 0.03*k)
        ctx.fill()
        ctx.beginPath()
        ctx.moveTo(x - 0.14*k, p.y - 1.23*k)
        ctx.lineTo(x + 0.14*k, p.y - 1.23*k)
        ctx.lineTo(x, p.y - 1.02*k)
        ctx.closePath()
        ctx.fill()
      }
      break
    case 'puddle':
      drawPuddle(ctx, p.x, p.y, k)
      break
    case 'cone':
      drawCone(ctx, p.x, p.y, k)
      break
    case 'bench':
      drawBench(ctx, p.x, p.y, k)
      break
    case 'planter':
      drawPlanter(ctx, p.x, p.y, k, cam.colors)
      break
    case 'balloon':
      drawBalloon(ctx, p.x, p.y, k, clock)
      break
    case 'snackCart':
      drawSnackCart(ctx, p.x, p.y, k, cam.colors, clock)
      break
  }
}

function drawPuddle(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  ctx.fillStyle = '#a5d7f6'
  ctx.strokeStyle = '#79bdea'
  ctx.lineWidth = Math.max(1, 0.032 * k)
  ellipsePath(ctx, x, y - 0.05 * k, 0.42 * k, 0.14 * k)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = 'rgba(124, 190, 236, 0.55)'
  ellipsePath(ctx, x - 0.04 * k, y - 0.045 * k, 0.25 * k, 0.078 * k)
  ctx.fill()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
  ellipsePath(ctx, x - 0.14 * k, y - 0.095 * k, 0.1 * k, 0.032 * k, -0.15)
  ctx.fill()
  ellipsePath(ctx, x + 0.15 * k, y - 0.03 * k, 0.05 * k, 0.018 * k)
  ctx.fill()
}

function drawCone(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  const w = 0.52 * k
  const bodyH = 0.68 * k
  const baseTop = y - 0.09 * k
  const apexY = y - bodyH

  // Base plate.
  ctx.fillStyle = '#e9813f'
  roundedPath(ctx, x - w * 0.56, y - 0.11 * k, w * 1.12, 0.11 * k, 0.045 * k)
  ctx.fill()

  // Cone body.
  const body = () => {
    ctx.beginPath()
    ctx.moveTo(x - w * 0.38, baseTop)
    ctx.lineTo(x - 0.045 * k, apexY + 0.02 * k)
    ctx.quadraticCurveTo(x, apexY - 0.02 * k, x + 0.045 * k, apexY + 0.02 * k)
    ctx.lineTo(x + w * 0.38, baseTop)
    ctx.quadraticCurveTo(x, baseTop + 0.03 * k, x - w * 0.38, baseTop)
    ctx.closePath()
  }

  const coneGradient = ctx.createLinearGradient(x - w * 0.4, 0, x + w * 0.4, 0)
  coneGradient.addColorStop(0, '#ffb27a')
  coneGradient.addColorStop(0.55, '#ff9a57')
  coneGradient.addColorStop(1, '#f0823f')
  body()
  ctx.fillStyle = coneGradient
  ctx.fill()

  ctx.save()
  body()
  ctx.clip()
  ctx.fillStyle = '#fff4ed'
  ctx.fillRect(x - w, y - 0.38 * k, w * 2, 0.115 * k)
  ctx.restore()

  body()
  ctx.strokeStyle = '#d97434'
  ctx.lineWidth = Math.max(1, 0.028 * k)
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  roundedPath(ctx, x - 0.045 * k, apexY + 0.08 * k, 0.035 * k, 0.16 * k, 0.017 * k)
  ctx.fill()
}

function drawBench(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  const w = 0.86 * k
  const left = x - w / 2
  const topY = y - 0.84 * k

  // Legs.
  ctx.fillStyle = '#8f5f45'
  roundedPath(ctx, left + 0.08 * k, y - 0.36 * k, 0.1 * k, 0.36 * k, 0.04 * k)
  ctx.fill()
  roundedPath(ctx, left + w - 0.18 * k, y - 0.36 * k, 0.1 * k, 0.36 * k, 0.04 * k)
  ctx.fill()

  // Backrest.
  ctx.fillStyle = '#eeb98d'
  ctx.strokeStyle = '#c48a63'
  ctx.lineWidth = Math.max(1, 0.026 * k)
  roundedPath(ctx, left + 0.04 * k, topY, w - 0.08 * k, 0.36 * k, 0.08 * k)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#d29a70'
  ctx.lineWidth = Math.max(1, 0.03 * k)
  ctx.lineCap = 'round'
  for (const frac of [0.33, 0.62]) {
    ctx.beginPath()
    ctx.moveTo(left + 0.13 * k, topY + 0.36 * k * frac)
    ctx.lineTo(left + w - 0.13 * k, topY + 0.36 * k * frac)
    ctx.stroke()
  }
  // Cute heart carved in the middle slat.
  ctx.fillStyle = '#e17f9d'
  circlePath(ctx, x - 0.035 * k, topY + 0.235 * k, 0.036 * k)
  ctx.fill()
  circlePath(ctx, x + 0.035 * k, topY + 0.235 * k, 0.036 * k)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - 0.068 * k, topY + 0.25 * k)
  ctx.lineTo(x, topY + 0.315 * k)
  ctx.lineTo(x + 0.068 * k, topY + 0.25 * k)
  ctx.closePath()
  ctx.fill()

  // Seat.
  ctx.fillStyle = '#e2a576'
  ctx.strokeStyle = '#b97b53'
  roundedPath(ctx, left, y - 0.44 * k, w, 0.14 * k, 0.05 * k)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
  roundedPath(ctx, left + 0.06 * k, y - 0.42 * k, w - 0.12 * k, 0.045 * k, 0.022 * k)
  ctx.fill()
}

function drawPlanter(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, colors: SceneryPalette): void {
  // Foliage behind the rim.
  ctx.fillStyle = '#65b884'
  circlePath(ctx, x - 0.18 * k, y - 0.62 * k, 0.22 * k)
  ctx.fill()
  circlePath(ctx, x + 0.19 * k, y - 0.6 * k, 0.22 * k)
  ctx.fill()
  circlePath(ctx, x, y - 0.76 * k, 0.26 * k)
  ctx.fill()
  ctx.fillStyle = '#8bd49d'
  circlePath(ctx, x - 0.1 * k, y - 0.78 * k, 0.17 * k)
  ctx.fill()
  circlePath(ctx, x + 0.14 * k, y - 0.66 * k, 0.15 * k)
  ctx.fill()
  ctx.fillStyle = '#b6e7bd'
  circlePath(ctx, x - 0.02 * k, y - 0.88 * k, 0.1 * k)
  ctx.fill()

  // Little blossoms in the leaves.
  const blossoms: Array<[number, number, string]> = [
    [-0.16, -0.7, '#ffd76a'],
    [0.08, -0.86, '#fff4ed'],
    [0.22, -0.58, '#ffd0e5'],
  ]
  for (const [dx, dy, color] of blossoms) {
    ctx.fillStyle = color
    circlePath(ctx, x + dx * k, y + dy * k, 0.06 * k)
    ctx.fill()
  }

  // Pot.
  const pot = ctx.createLinearGradient(x - 0.28 * k, 0, x + 0.28 * k, 0)
  pot.addColorStop(0, colors.light)
  pot.addColorStop(0.6, colors.flower)
  pot.addColorStop(1, colors.shade)
  ctx.fillStyle = pot
  ctx.beginPath()
  ctx.moveTo(x - 0.27 * k, y - 0.44 * k)
  ctx.lineTo(x + 0.27 * k, y - 0.44 * k)
  ctx.lineTo(x + 0.2 * k, y)
  ctx.lineTo(x - 0.2 * k, y)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = colors.shade
  ctx.lineWidth = Math.max(1, 0.026 * k)
  ctx.lineJoin = 'round'
  ctx.stroke()

  // Rim.
  ctx.fillStyle = colors.light
  roundedPath(ctx, x - 0.31 * k, y - 0.52 * k, 0.62 * k, 0.12 * k, 0.05 * k)
  ctx.fill()
  ctx.strokeStyle = colors.shade
  ctx.stroke()

  // Painted heart on the pot.
  ctx.fillStyle = '#fff4ed'
  circlePath(ctx, x - 0.045 * k, y - 0.27 * k, 0.05 * k)
  ctx.fill()
  circlePath(ctx, x + 0.045 * k, y - 0.27 * k, 0.05 * k)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - 0.092 * k, y - 0.25 * k)
  ctx.lineTo(x, y - 0.16 * k)
  ctx.lineTo(x + 0.092 * k, y - 0.25 * k)
  ctx.closePath()
  ctx.fill()
}

function drawBalloon(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, clock: number): void {
  const bob = Math.sin(clock * 2) * 0.07 * k
  const cx = x
  const cy = y - 1.2 * k + bob
  const r = 0.38 * k
  // String.
  ctx.strokeStyle = '#888'
  ctx.lineWidth = Math.max(1, 0.012 * k)
  ctx.beginPath()
  ctx.moveTo(cx, cy + r)
  ctx.lineTo(cx, cy + r + 0.9 * k)
  ctx.stroke()
  // Balloon body.
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
  grad.addColorStop(0, '#ff6b9d')
  grad.addColorStop(0.6, '#e84a80')
  grad.addColorStop(1, '#c03765')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.moveTo(cx, cy + r)
  ctx.quadraticCurveTo(cx - r, cy + r * 0.4, cx - r * 0.85, cy - r * 0.3)
  ctx.quadraticCurveTo(cx - r * 0.6, cy - r * 0.9, cx, cy - r * 1.15)
  ctx.quadraticCurveTo(cx + r * 0.6, cy - r * 0.9, cx + r * 0.85, cy - r * 0.3)
  ctx.quadraticCurveTo(cx + r, cy + r * 0.4, cx, cy + r)
  ctx.closePath()
  ctx.fill()
  // Highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  ctx.beginPath()
  ctx.ellipse(cx - r * 0.2, cy - r * 0.4, r * 0.22, r * 0.15, -0.3, 0, Math.PI * 2)
  ctx.fill()
}

function drawSnackCart(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, _colors: SceneryPalette, clock: number): void {
  const w = 1.1 * k
  const h = 1.5 * k
  const baseY = y - 0.15 * k
  const cartY = y - h

  // Wheels (two wheels with bounce animation)
  const wheelR = 0.18 * k
  ctx.fillStyle = '#2a2a3e'
  circlePath(ctx, x - w * 0.35, baseY, wheelR)
  ctx.fill()
  circlePath(ctx, x + w * 0.35, baseY, wheelR)
  ctx.fill()
  // Wheel hubs
  ctx.fillStyle = '#ffd24a'
  circlePath(ctx, x - w * 0.35, baseY, wheelR * 0.45)
  ctx.fill()
  circlePath(ctx, x + w * 0.35, baseY, wheelR * 0.45)
  ctx.fill()
  // Wheel spokes
  ctx.strokeStyle = '#4a4a6e'
  ctx.lineWidth = Math.max(1, 0.015 * k)
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + clock * 4
    for (const wx of [-w * 0.35, w * 0.35]) {
      ctx.beginPath()
      ctx.moveTo(wx, baseY)
      ctx.lineTo(wx + Math.cos(angle) * wheelR * 0.8, baseY + Math.sin(angle) * wheelR * 0.8)
      ctx.stroke()
    }
  }

  // Cart body - rounded white with pastel accent
  const bodyGrad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0)
  bodyGrad.addColorStop(0, '#fff8f0')
  bodyGrad.addColorStop(0.5, '#fffef7')
  bodyGrad.addColorStop(1, '#fff8f0')
  ctx.fillStyle = bodyGrad
  roundedPath(ctx, x - w / 2, cartY, w, h - 0.15 * k, 0.12 * k)
  ctx.fill()

  // Pastel stripe around middle
  ctx.fillStyle = '#ffeef8'
  roundedPath(ctx, x - w * 0.45, cartY + 0.3 * k, w * 0.9, 0.15 * k, 0.05 * k)
  ctx.fill()

  // Canopy / umbrella top - striped awning
  const canopyColors = ['#ff6b9d', '#ffd24a', '#7dd3fc', '#a5f3fc', '#fbcfe8']
  const stripeCount = 9
  for (let i = 0; i < stripeCount; i++) {
    const stripeColor = canopyColors[i % canopyColors.length]
    const stripeW = w / stripeCount
    const sx = x - w / 2 + i * stripeW
    ctx.fillStyle = stripeColor
    ctx.beginPath()
    ctx.moveTo(sx, cartY)
    ctx.lineTo(sx + stripeW, cartY)
    ctx.lineTo(sx + stripeW * 0.7, cartY - 0.35 * k)
    ctx.lineTo(sx + stripeW * 0.3, cartY - 0.35 * k)
    ctx.closePath()
    ctx.fill()
  }
  // Canopy fringe
  ctx.fillStyle = '#fff4ed'
  for (let i = 0; i < stripeCount; i++) {
    const sx = x - w / 2 + i * (w / stripeCount) + (w / stripeCount) / 2
    ctx.beginPath()
    ctx.moveTo(sx - 0.02 * k, cartY - 0.35 * k)
    ctx.lineTo(sx + 0.02 * k, cartY - 0.35 * k)
    ctx.lineTo(sx, cartY - 0.45 * k)
    ctx.closePath()
    ctx.fill()
  }
  // Canopy top ball
  ctx.fillStyle = '#ffd24a'
  circlePath(ctx, x, cartY - 0.48 * k, 0.06 * k)
  ctx.fill()

  // Display window with ice creams
  const winW = w * 0.7
  const winH = 0.7 * k
  const winX = x - winW / 2
  const winY = cartY + 0.2 * k
  // Window frame
  ctx.fillStyle = '#e8c5a0'
  roundedPath(ctx, winX - 0.02 * k, winY - 0.02 * k, winW + 0.04 * k, winH + 0.04 * k, 0.04 * k)
  ctx.fill()
  // Glass
  const glassGrad = ctx.createLinearGradient(0, winY, 0, winY + winH)
  glassGrad.addColorStop(0, 'rgba(255, 240, 250, 0.9)')
  glassGrad.addColorStop(1, 'rgba(255, 220, 240, 0.7)')
  ctx.fillStyle = glassGrad
  roundedPath(ctx, winX, winY, winW, winH, 0.03 * k)
  ctx.fill()

  // Ice creams in display (animated bobbing)
  const iceCreamColors = [
    '#ff6b9d', // strawberry
    '#ffe066', // lemon
    '#a8e6a3', // mint
    '#ffb347', // orange
    '#d4a5f7', // grape
  ]
  for (let i = 0; i < 5; i++) {
    const ix = x + (i - 2) * (winW / 5)
    const iy = winY + winH / 2 + Math.sin(clock * 3 + i) * 0.03 * k
    // Cone
    ctx.fillStyle = '#d4a574'
    ctx.beginPath()
    ctx.moveTo(ix - 0.05 * k, iy + 0.12 * k)
    ctx.lineTo(ix, iy - 0.15 * k)
    ctx.lineTo(ix + 0.05 * k, iy + 0.12 * k)
    ctx.closePath()
    ctx.fill()
    // Scoop
    ctx.fillStyle = iceCreamColors[i]
    circlePath(ctx, ix, iy - 0.18 * k, 0.065 * k)
    ctx.fill()
    // Sprinkles on top
    ctx.fillStyle = '#fff4ed'
    for (let s = 0; s < 3; s++) {
      circlePath(ctx, ix + (s - 1) * 0.02 * k, iy - 0.22 * k, 0.01 * k)
      ctx.fill()
    }
  }

  // Side handle
  ctx.strokeStyle = '#c9b896'
  ctx.lineWidth = Math.max(1, 0.025 * k)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x + w * 0.48, cartY + 0.5 * k)
  ctx.quadraticCurveTo(x + w * 0.65, cartY + 0.3 * k, x + w * 0.6, cartY + 0.1 * k)
  ctx.stroke()

  // Little flag on top bouncing
  const flagWave = Math.sin(clock * 5) * 0.04 * k
  ctx.fillStyle = '#ff6b9d'
  ctx.beginPath()
  ctx.moveTo(x + flagWave, cartY - 0.48 * k)
  ctx.lineTo(x + 0.18 * k + flagWave * 0.5, cartY - 0.58 * k)
  ctx.lineTo(x + flagWave, cartY - 0.68 * k)
  ctx.closePath()
  ctx.fill()

  // Shadow under cart
  ctx.fillStyle = 'rgba(60, 100, 70, 0.18)'
  ellipsePath(ctx, x, baseY + 0.02 * k, w * 0.45, 0.07 * k)
  ctx.fill()
}

// -------------------------------------------------------------- collectibles

function drawCollectible(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  star: Collectible,
  clock: number,
): void {
  const bob = Math.sin(clock * 4 + star.id * 1.7) * 0.05
  const p = project(cam, star.lane, star.z, star.y + bob)
  const k = p.k
  if (k < 0.4) return

  // Power-up specific rendering
  if (star.power) {
    const r = k * 0.31
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(r, r)

    const powerColors: Record<string, { bg: string; accent: string; icon: 'shield' | 'magnet' | 'doubleStars' | 'slowMo' | 'ghost' | 'wing' }> = {
      shield: { bg: '#2b806a', accent: '#bcebc9', icon: 'shield' },
      magnet: { bg: '#a33270', accent: '#ffd0e5', icon: 'magnet' },
      doubleStars: { bg: '#e67e22', accent: '#fff2a6', icon: 'doubleStars' },
      slowMo: { bg: '#3498db', accent: '#aed6f1', icon: 'slowMo' },
      ghost: { bg: '#9b59b6', accent: '#d7bde2', icon: 'ghost' },
      wing: { bg: '#1abc9c', accent: '#a2d9ce', icon: 'wing' },
    }
    const colors = powerColors[star.power] ?? powerColors.shield

    // Background circle with pulse
    const pulse = 1 + Math.sin(clock * 4 + star.id) * 0.08
    ctx.scale(pulse, pulse)
    circlePath(ctx, 0, 0, 1)
    ctx.fillStyle = colors.bg
    ctx.fill()
    ctx.strokeStyle = '#fff4ed'
    ctx.lineWidth = 0.08
    ctx.stroke()

    // Icon drawing
    ctx.fillStyle = colors.accent
    ctx.strokeStyle = colors.accent
    ctx.lineWidth = 0.12
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    switch (colors.icon) {
      case 'shield': {
        ctx.moveTo(0, -0.63)
        ctx.lineTo(0.54, -0.4)
        ctx.quadraticCurveTo(0.58, 0.36, 0, 0.65)
        ctx.quadraticCurveTo(-0.58, 0.36, -0.54, -0.4)
        ctx.closePath()
        ctx.fill()
        // Inner shine
        ctx.fillStyle = 'rgba(255,255,255,0.3)'
        ctx.beginPath()
        ctx.moveTo(-0.15, -0.2)
        ctx.lineTo(0.15, -0.1)
        ctx.lineTo(0.1, 0.3)
        ctx.lineTo(-0.2, 0.15)
        ctx.closePath()
        ctx.fill()
        break
      }
      case 'magnet': {
        // U-shape magnet
        ctx.moveTo(-0.42, -0.48)
        ctx.lineTo(-0.42, 0.1)
        ctx.arc(0, 0.1, 0.42, Math.PI, 0, true)
        ctx.lineTo(0.42, -0.48)
        ctx.stroke()
        // Magnetic field lines
        ctx.lineWidth = 0.06
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath()
          ctx.moveTo(i * 0.25, -0.3)
          ctx.quadraticCurveTo(i * 0.25, 0.1, 0, 0.2)
          ctx.stroke()
        }
        break
      }
      case 'doubleStars': {
        // Two overlapping stars
        for (const offset of [-0.25, 0.25]) {
          ctx.save()
          ctx.translate(offset, 0)
          ctx.scale(0.7, 0.7)
          starPath(ctx, 0, 0, 0.7, 0.35)
          ctx.fill()
          ctx.restore()
        }
        // "x2" text hint
        ctx.fillStyle = '#fff4ed'
        ctx.font = 'bold 0.35px ui-rounded'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('x2', 0, 0.05)
        break
      }
      case 'slowMo': {
        // Clock face with slow hands
        circlePath(ctx, 0, 0, 0.55)
        ctx.stroke()
        // Hour hand (pointing up)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0, -0.35)
        ctx.stroke()
        // Minute hand (pointing right)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0.25, 0)
        ctx.stroke()
        // Center dot
        circlePath(ctx, 0, 0, 0.05)
        ctx.fill()
        // Slow motion lines
        ctx.lineWidth = 0.04
        for (let i = 0; i < 3; i++) {
          ctx.beginPath()
          ctx.moveTo(-0.5, -0.15 + i * 0.15)
          ctx.lineTo(-0.2, -0.15 + i * 0.15)
          ctx.stroke()
        }
        break
      }
      case 'ghost': {
        // Ghost shape
        ctx.beginPath()
        ctx.moveTo(-0.35, 0.2)
        ctx.lineTo(-0.35, -0.3)
        ctx.quadraticCurveTo(-0.35, -0.5, 0, -0.5)
        ctx.quadraticCurveTo(0.35, -0.5, 0.35, -0.3)
        ctx.lineTo(0.35, 0.2)
        // Wavy bottom
        for (let i = 0; i < 3; i++) {
          const wx = -0.35 + i * 0.35
          ctx.quadraticCurveTo(wx + 0.175, 0.4, wx + 0.35, 0.2)
        }
        ctx.closePath()
        ctx.fill()
        // Eyes
        ctx.fillStyle = colors.bg
        circlePath(ctx, -0.12, -0.15, 0.06)
        ctx.fill()
        circlePath(ctx, 0.12, -0.15, 0.06)
        ctx.fill()
        break
      }
      case 'wing': {
        // Wing pair
        for (const side of [-1, 1] as const) {
          ctx.beginPath()
          ctx.moveTo(0, -0.1)
          ctx.quadraticCurveTo(side * 0.2, -0.4, side * 0.6, -0.1)
          ctx.quadraticCurveTo(side * 0.4, 0.1, side * 0.1, 0.2)
          ctx.quadraticCurveTo(side * 0.05, 0, 0, -0.1)
          ctx.closePath()
          ctx.fill()
          // Feather lines
          ctx.strokeStyle = 'rgba(255,255,255,0.4)'
          ctx.lineWidth = 0.04
          for (let f = 0; f < 3; f++) {
            ctx.beginPath()
            ctx.moveTo(side * 0.1, -0.05 + f * 0.1)
            ctx.lineTo(side * 0.5, -0.2 + f * 0.1)
            ctx.stroke()
          }
        }
        break
      }
    }
    ctx.restore()
    return
  }

  // Regular star
  const r = 0.2 * k
  const squash = 0.62 + 0.38 * Math.abs(Math.cos(clock * 2.6 + star.id * 0.7))
  const tilt = Math.sin(clock * 1.9 + star.id) * 0.16

  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.2)
  glow.addColorStop(0, 'rgba(255, 226, 122, 0.5)')
  glow.addColorStop(1, 'rgba(255, 226, 122, 0)')
  ctx.fillStyle = glow
  circlePath(ctx, p.x, p.y, r * 2.2)
  ctx.fill()

  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(squash, 1)
  ctx.rotate(tilt)
  const fill = ctx.createLinearGradient(0, -r, 0, r)
  fill.addColorStop(0, '#fff2a6')
  fill.addColorStop(0.55, '#ffd24a')
  fill.addColorStop(1, '#ffb52e')
  starPath(ctx, 0, 0, r, r * 0.5)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = '#e39a22'
  ctx.lineWidth = Math.max(1, 0.032 * k)
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
  circlePath(ctx, -r * 0.28, -r * 0.34, r * 0.13)
  ctx.fill()
  ctx.restore()
}

function drawSpark(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  spark: Spark,
  clock: number,
): void {
  if (spark.life <= 0) return
  const p = project(cam, spark.x, spark.z, spark.y)
  const alpha = clamp01(spark.life / spark.maxLife)
  const r = spark.size * p.k * (0.7 + 0.5 * alpha)
  if (r < 0.4) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = spark.color
  starPath(ctx, p.x, p.y, r * 1.5, r * 0.5, 4, alpha * 2.2 + clock + spark.id)
  ctx.fill()
  ctx.restore()
}

/** Draws active power-up icons with timers above the player's head. */
function drawPowerUpIndicators(ctx: CanvasRenderingContext2D, k: number, player: PlayerState): void {
  const activePowers: Array<{ key: keyof PlayerState; label: string; time: number; color: string; icon: string }> = []

  if (player.shield) activePowers.push({ key: 'shield', label: 'Escudo', time: 999, color: '#42b992', icon: 'shield' })
  if (player.magnetTime > 0) activePowers.push({ key: 'magnetTime', label: 'Imán', time: player.magnetTime, color: '#f48eaa', icon: 'magnet' })
  if (player.doubleStarsTime > 0) activePowers.push({ key: 'doubleStarsTime', label: 'x2', time: player.doubleStarsTime, color: '#e67e22', icon: 'doubleStars' })
  if (player.slowMoTime > 0) activePowers.push({ key: 'slowMoTime', label: 'Lento', time: player.slowMoTime, color: '#3498db', icon: 'slowMo' })
  if (player.ghostTime > 0) activePowers.push({ key: 'ghostTime', label: 'Fantasma', time: player.ghostTime, color: '#9b59b6', icon: 'ghost' })
  if (player.wingTime > 0) activePowers.push({ key: 'wingTime', label: 'Alas', time: player.wingTime, color: '#1abc9c', icon: 'wing' })

  if (activePowers.length === 0) return

  const startX = -((activePowers.length - 1) * 0.45 * k) / 2
  const baseY = -1.45 * k

  activePowers.forEach((power, index) => {
    const x = startX + index * 0.45 * k
    const y = baseY

    // Background bubble
    const bubbleR = 0.22 * k
    ctx.fillStyle = 'rgba(255, 244, 237, 0.95)'
    ctx.strokeStyle = power.color
    ctx.lineWidth = Math.max(1, 0.025 * k)
    circlePath(ctx, x, y, bubbleR)
    ctx.fill()
    ctx.stroke()

    // Icon
    ctx.fillStyle = power.color
    ctx.strokeStyle = power.color
    ctx.lineWidth = 0.08 * k
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.save()
    ctx.translate(x, y - 0.02 * k)
    ctx.scale(0.18 * k, 0.18 * k)

    switch (power.icon) {
      case 'shield': {
        ctx.moveTo(0, -0.63)
        ctx.lineTo(0.54, -0.4)
        ctx.quadraticCurveTo(0.58, 0.36, 0, 0.65)
        ctx.quadraticCurveTo(-0.58, 0.36, -0.54, -0.4)
        ctx.closePath()
        ctx.fill()
        break
      }
      case 'magnet': {
        ctx.moveTo(-0.42, -0.48)
        ctx.lineTo(-0.42, 0.1)
        ctx.arc(0, 0.1, 0.42, Math.PI, 0, true)
        ctx.lineTo(0.42, -0.48)
        ctx.stroke()
        break
      }
      case 'doubleStars': {
        for (const offset of [-0.25, 0.25]) {
          ctx.save()
          ctx.translate(offset, 0)
          ctx.scale(0.7, 0.7)
          starPath(ctx, 0, 0, 0.7, 0.35)
          ctx.fill()
          ctx.restore()
        }
        break
      }
      case 'slowMo': {
        circlePath(ctx, 0, 0, 0.55)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0, -0.35)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0.25, 0)
        ctx.stroke()
        circlePath(ctx, 0, 0, 0.05)
        ctx.fill()
        break
      }
      case 'ghost': {
        ctx.beginPath()
        ctx.moveTo(-0.35, 0.2)
        ctx.lineTo(-0.35, -0.3)
        ctx.quadraticCurveTo(-0.35, -0.5, 0, -0.5)
        ctx.quadraticCurveTo(0.35, -0.5, 0.35, -0.3)
        ctx.lineTo(0.35, 0.2)
        for (let i = 0; i < 3; i++) {
          const wx = -0.35 + i * 0.35
          ctx.quadraticCurveTo(wx + 0.175, 0.4, wx + 0.35, 0.2)
        }
        ctx.closePath()
        ctx.fill()
        break
      }
      case 'wing': {
        for (const side of [-1, 1] as const) {
          ctx.beginPath()
          ctx.moveTo(0, -0.1)
          ctx.quadraticCurveTo(side * 0.2, -0.4, side * 0.6, -0.1)
          ctx.quadraticCurveTo(side * 0.4, 0.1, side * 0.1, 0.2)
          ctx.quadraticCurveTo(side * 0.05, 0, 0, -0.1)
          ctx.closePath()
          ctx.fill()
        }
        break
      }
    }
    ctx.restore()

    // Timer text
    if (power.time < 999) {
      const seconds = Math.ceil(power.time)
      ctx.fillStyle = power.color
      ctx.font = `bold ${Math.max(9, 0.13 * k)}px ui-rounded`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`${seconds}s`, x, y + 0.28 * k)
    } else {
      // Infinity symbol for shield
      ctx.fillStyle = power.color
      ctx.font = `bold ${Math.max(9, 0.13 * k)}px ui-rounded`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('∞', x, y + 0.28 * k)
    }
  })
}

// ------------------------------------------------------------------- player

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  state: EngineState,
  avatar: Avatar,
): void {
  const player = state.player
  const p = project(cam, player.visualX, 0)
  const k = cam.laneSpread
  const jump = Math.max(0, player.jumpY + player.floorY)
  const grounded = !player.airborne
  const phase = player.runPhase
  const swinging = Math.sin(phase)
  const over = state.mode === 'over'

  // Ground shadow shrinks and fades while jumping.
  const shadowScale = Math.max(0.55, 1 - jump * 0.32)
  ctx.save()
  ctx.globalAlpha = Math.max(0.25, 0.95 - jump * 0.45)
  ctx.fillStyle = '#5b3b52'
  ellipsePath(ctx, p.x, p.y + 0.02 * k, 0.32 * k * shadowScale, 0.09 * k * shadowScale)
  ctx.fill()
  ctx.restore()

  const bounce = grounded ? Math.abs(swinging) * 0.028 * k : 0
  const lean = grounded
    ? Math.max(-0.3, Math.min(0.3, (player.lane - player.visualX) * 0.5))
    : 0

  ctx.save()
  ctx.translate(p.x, p.y - jump * k - bounce)
  if (player.duckTime > 0) ctx.scale(1.14, 0.52)
  if (player.shield || player.magnetTime > 0) {
    // Smaller, less intrusive shield/magnet aura
    const auraScale = 1 + Math.sin(state.clock * 8) * 0.08
    ellipsePath(ctx, 0, -0.75*k, 0.38*k * auraScale, 0.55*k * auraScale)
    ctx.fillStyle = player.shield ? 'rgba(98,211,171,0.15)' : 'rgba(244,142,170,0.15)'
    ctx.fill()
    ctx.strokeStyle = player.shield ? '#42b992' : '#cd5298'
    ctx.lineWidth = Math.max(1, 0.025*k)
    ctx.stroke()
  }
  ctx.rotate(lean)
  if (player.recovery > 0) ctx.rotate(0.16 * Math.sin(player.recovery * 20) * player.recovery / GAME.stumbleRecovery)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  drawRunnerLegs(ctx, k, grounded, swinging, cam.colors.flower)
  drawRunnerBody(ctx, k, avatar)
  drawRunnerArms(ctx, k, grounded, swinging, avatar === 'girl' ? '#f48eaa' : '#5197cc')
  drawRunnerHead(ctx, k, { grounded, over }, avatar)
  if (state.mode === 'run') {
    drawPowerUpIndicators(ctx, k, player)
  }
  if (state.mode === 'run') {
    // From behind, the satchel and hair read clearly against the approaching traffic.
    ctx.fillStyle = '#6b4130'
    ellipsePath(ctx, 0, -1.07*k, 0.25*k, 0.26*k)
    ctx.fill()
    ctx.fillStyle = avatar === 'boy' ? '#337c92' : '#ae4978'
    roundedPath(ctx, -0.16*k, -0.8*k, 0.32*k, 0.39*k, 0.09*k)
    ctx.fill()
    starPath(ctx, 0, -0.60*k, 0.078*k, 0.038*k)
    ctx.fillStyle = '#ffdf85'
    ctx.fill()
  }

  ctx.restore()
}

function drawRunnerLegs(
  ctx: CanvasRenderingContext2D,
  s: number,
  grounded: boolean,
  swinging: number,
  sole: string,
): void {
  const drawLeg = (side: -1 | 1) => {
    const hipX = side * 0.1 * s
    const lift = grounded ? Math.max(0, side * swinging) * 0.11 * s : 0
    const footX = grounded
      ? hipX + side * 0.02 * s + swinging * side * 0.045 * s
      : side * 0.19 * s
    const footY = grounded ? -0.075 * s - lift : -0.21 * s

    ctx.strokeStyle = '#f7c6a3'
    ctx.lineWidth = 0.105 * s
    ctx.beginPath()
    ctx.moveTo(hipX, -0.34 * s)
    ctx.lineTo(footX, footY)
    ctx.stroke()

    ctx.fillStyle = '#fff8f1'
    roundedPath(ctx, footX - 0.095 * s, footY - 0.05 * s, 0.19 * s, 0.115 * s, 0.055 * s)
    ctx.fill()
    ctx.fillStyle = sole
    roundedPath(ctx, footX - 0.095 * s, footY + 0.012 * s, 0.19 * s, 0.052 * s, 0.026 * s)
    ctx.fill()
  }
  drawLeg(-1)
  drawLeg(1)
}

function drawRunnerBody(ctx: CanvasRenderingContext2D, s: number, style: Avatar | 'ranger'): void {
  // Shorts.
  ctx.fillStyle = '#8f7fe6'
  roundedPath(ctx, -0.2 * s, -0.44 * s, 0.4 * s, 0.17 * s, 0.075 * s)
  ctx.fill()

  // Shirt.
  const shirt = ctx.createLinearGradient(0, -0.82 * s, 0, -0.36 * s)
  shirt.addColorStop(0, style === 'girl' ? '#f9a3bc' : style === 'boy' ? '#88c4ea' : '#79a982')
  shirt.addColorStop(1, style === 'girl' ? '#ef7f9d' : style === 'boy' ? '#4583bc' : '#397756')
  roundedPath(ctx, -0.215 * s, -0.83 * s, 0.43 * s, 0.46 * s, 0.15 * s)
  ctx.fillStyle = shirt
  ctx.fill()

  // Little collar.
  ctx.fillStyle = '#fff4ed'
  roundedPath(ctx, -0.085 * s, -0.835 * s, 0.17 * s, 0.07 * s, 0.035 * s)
  ctx.fill()

  // Star emblem on the chest.
  ctx.fillStyle = '#fff4ed'
  starPath(ctx, 0, -0.585 * s, 0.082 * s, 0.04 * s)
  ctx.fill()
}

function drawRunnerArms(
  ctx: CanvasRenderingContext2D,
  s: number,
  grounded: boolean,
  swinging: number,
  sleeve: string,
): void {
  const drawArm = (side: -1 | 1) => {
    const shoulderX = side * 0.185 * s
    const shoulderY = -0.73 * s
    const handX = grounded
      ? side * (0.31 + 0.025 * Math.abs(swinging)) * s
      : side * 0.38 * s
    const handY = grounded
      ? (-0.47 - side * swinging * 0.1) * s
      : -0.94 * s

    ctx.strokeStyle = '#f7c6a3'
    ctx.lineWidth = 0.085 * s
    ctx.beginPath()
    ctx.moveTo(shoulderX, shoulderY)
    ctx.lineTo(handX, handY)
    ctx.stroke()

    // Hand.
    ctx.fillStyle = '#ffd8bf'
    circlePath(ctx, handX, handY, 0.058 * s)
    ctx.fill()

    // Sleeve cap.
    ctx.fillStyle = sleeve
    circlePath(ctx, shoulderX, shoulderY + 0.01 * s, 0.088 * s)
    ctx.fill()
  }
  drawArm(-1)
  drawArm(1)
}

function drawRunnerHead(
  ctx: CanvasRenderingContext2D,
  s: number,
  pose: { grounded: boolean; over: boolean },
  avatar: Avatar,
): void {
  const headY = -1.05 * s
  const hairColor = '#6b4130'

  // Ears.
  ctx.fillStyle = '#f7c6a3'
  circlePath(ctx, -0.232 * s, headY + 0.02 * s, 0.058 * s)
  ctx.fill()
  circlePath(ctx, 0.232 * s, headY + 0.02 * s, 0.058 * s)
  ctx.fill()

  // Hair base.
  ctx.fillStyle = hairColor
  circlePath(ctx, 0, headY - 0.05 * s, 0.272 * s)
  ctx.fill()

  // Buns and ties.
  if (avatar === 'girl') for (const side of [-1, 1] as const) {
    ctx.fillStyle = hairColor
    circlePath(ctx, side * 0.24 * s, headY - 0.24 * s, 0.118 * s)
    ctx.fill()
    ctx.fillStyle = '#85543f'
    circlePath(ctx, side * 0.22 * s, headY - 0.27 * s, 0.045 * s)
    ctx.fill()
    ctx.fillStyle = '#ff9ab5'
    circlePath(ctx, side * 0.2 * s, headY - 0.16 * s, 0.042 * s)
    ctx.fill()
  }

  // Face.
  ctx.fillStyle = '#ffd8bf'
  circlePath(ctx, 0, headY, 0.235 * s)
  ctx.fill()

  // Side-swept fringe.
  ctx.fillStyle = hairColor
  ellipsePath(ctx, 0.075 * s, headY - 0.15 * s, 0.17 * s, 0.078 * s, 0.32)
  ctx.fill()
  ellipsePath(ctx, -0.15 * s, headY - 0.12 * s, 0.095 * s, 0.065 * s, -0.5)
  ctx.fill()

  // Blush.
  ctx.fillStyle = 'rgba(255, 143, 170, 0.55)'
  circlePath(ctx, -0.152 * s, headY + 0.085 * s, 0.048 * s)
  ctx.fill()
  circlePath(ctx, 0.152 * s, headY + 0.085 * s, 0.048 * s)
  ctx.fill()

  if (pose.over) {
    // Dizzy eyes and an "o" mouth after a bump.
    ctx.strokeStyle = '#4a2c3f'
    ctx.lineWidth = 0.032 * s
    for (const side of [-1, 1] as const) {
      const ex = side * 0.085 * s
      const ey = headY + 0.03 * s
      const r = 0.04 * s
      ctx.beginPath()
      ctx.moveTo(ex - r, ey - r)
      ctx.lineTo(ex + r, ey + r)
      ctx.moveTo(ex + r, ey - r)
      ctx.lineTo(ex - r, ey + r)
      ctx.stroke()
    }
    ctx.fillStyle = '#b04661'
    ellipsePath(ctx, 0, headY + 0.115 * s, 0.042 * s, 0.055 * s)
    ctx.fill()
    return
  }

  // Eyes.
  ctx.fillStyle = '#4a2c3f'
  ellipsePath(ctx, -0.085 * s, headY + 0.03 * s, 0.034 * s, 0.046 * s)
  ctx.fill()
  ellipsePath(ctx, 0.085 * s, headY + 0.03 * s, 0.034 * s, 0.046 * s)
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
  circlePath(ctx, -0.097 * s, headY + 0.014 * s, 0.013 * s)
  ctx.fill()
  circlePath(ctx, 0.073 * s, headY + 0.014 * s, 0.013 * s)
  ctx.fill()

  // Mouth: open "o" while jumping, cheerful smile while running.
  if (!pose.grounded) {
    ctx.fillStyle = '#b04661'
    ellipsePath(ctx, 0, headY + 0.105 * s, 0.045 * s, 0.055 * s)
    ctx.fill()
  } else {
    ctx.strokeStyle = '#b04661'
    ctx.lineWidth = 0.03 * s
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(0, headY + 0.085 * s, 0.065 * s, Math.PI * 0.16, Math.PI * 0.84)
    ctx.stroke()
  }
}
