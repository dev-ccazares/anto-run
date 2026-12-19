# AGENTS.md

Guidance for anyone (human or AI) working on **Anto Run**.

## What this project is

A static React + Vite + TypeScript PWA endless runner for kids: *Anto Run ·
¡Carrera por el parque!*. The runner moves automatically through three lanes;
the player changes lanes, jumps over short obstacles and collects stars.

**Hard constraints**

- No backend, server database, Supabase, Firebase, Vercel, SSR, Next.js,
  external APIs, accounts or telemetry.
- Static Vite build to `dist/` only. No audio, image or font downloads at
  runtime: artwork is Canvas/SVG/lucide-react and audio is synthesised.
- Palette and typography follow Anto Market: cream `#fff4ed`, ink `#57364e`,
  rose `#f48eaa`, berry `#a33270`, blush `#ffd0e5`, mint `#bcebc9`, rounded
  system font (`ui-rounded`).
- UI copy is kid-friendly Spanish with correct accents. No emoji characters in
  UI — use `lucide-react` icons or canvas/SVG art.
- No DOM, timers or browser globals inside `src/game/engine.ts`, `spawner.ts`,
  `rng.ts` or `constants.ts`: keep the simulation deterministic and testable.
- Mobile-first, but it must also feel good on tablets in portrait and landscape:
  large touch targets, safe-area insets, responsive HUD and control pad.

## Commands

```bash
npm install
npm run dev       # Vite dev server
npm test          # Vitest unit tests (Node environment)
npm run lint      # Oxlint
npm run build     # tsc -b && vite build -> dist/
npm run preview   # serve dist/
```

`npm run build` runs `tsc -b` first, so type errors fail the build. Keep
`tsconfig.app.json` strict. `__APP_VERSION__` is injected from `package.json`
by both `vite.config.ts` and `vitest.config.ts`.

## Architecture at a glance

```
src/
  game/
    types.ts         Lanages, obstacles, collectibles, engine state/callbacks
    constants.ts     GAME tunables, OBSTACLE_INFO, STAR_COLORS (as const)
    rng.ts           mulberry32-style seeded RNG + randomSeed()
    spawner.ts       generateRow(rng, difficulty, spawnZ) — pure
    engine.ts        RunnerEngine: modes attract/run/over, physics, collisions
    render.ts        drawScene(ctx, view, state) / computeCamera
    input.ts         setGameInputHandler / sendGameAction bridge
    audio.ts         GameAudio singleton: unlock, cues, looping melody
    GameCanvas.tsx   canvas, rAF loop, pointer swipes, keyboard, auto-pause
  components/        HomeScreen (+HowToModal), Hud, ControlPad, PauseModal,
                     GameOverModal
  services/
    records.ts       localStorage records/settings + applyRunToRecords
    pwa/register.ts  versioned SW registration, update check/apply, guard
  stores/gameStore.ts zustand store: screen, HUD, records, sound, PWA state
  hooks/useWakeLock.ts
  utils/             version.ts, format.ts
  test/setup.ts      window/localStorage/sessionStorage shims for Node tests
```

### Engine rules

- World units are lane widths. The camera is at `z = -camZ`; projection scale
  is `s = camZ / (z + camZ)`. Player is at `z = 0`, target lane `player.lane`,
  `player.visualX` smooths toward it for rendering only.
- Input actions: `left`, `right`, `jump`, `down`.
  - `left`/`right` step one lane, clamped to −1…1; return `false` at the edge.
  - `jump` only when grounded (`player.airborne === false`).
  - `down` while airborne fast-falls; on the ground it ducks briefly under bunting.
  - Orange ramps lead onto bus roofs. A shield absorbs one collision; a magnet collects stars across lanes for eight seconds of game time.
- Obstacles are tested once at `hitZ` (`z <= GAME.hitZ`), only against the
  current `player.lane`. Jumpable kinds (`puddle`, `cone`) are cleared when
  `player.jumpY >= clearance`; tall kinds (`bench`, `planter`) have
  `clearance: Infinity` and always crash.
- Stars are collected at `starHitZ` when in the player lane and either grounded
  near `GAME.groundStarHeight` or airborne within `GAME.starReach` of the jump
  arc height. Each star adds `starPoints` (10) and increments `score` and
  `collectedStars`.
- Unshielded collisions consume one of three hearts, with a brief recovery period. Only the third stumble lets the ranger catch the player and freezes the simulation (`mode: 'over'`), emitting a final `onHud`, the
  `crash` cue and `onGameOver(RunResult)`. `onGameOver` must fire exactly once
  per run.
- `startRun()` resets the course, score, stars, chain and speed, emits HUD
  `{ score: 0, stars: 0 }` and the `start` cue. `enterAttract()` clears the
  course and returns to the menu camera. Attract mode never spawns obstacles,
  never crashes and ignores input.
- `update(dt)` clamps non-finite/negative `dt` to 0 and splits steps larger
  than `GAME.maxStep` (0.05 s) so a stalled tab cannot tunnel the runner.
  Paused or `over` engines do not advance.
- Difficulty ramps from 0 to 1 over `difficultyDistance` metres; rows spawn
  every `lerp(startInterval, minInterval, difficulty)` seconds after
  `firstSpawnDistance` metres. Rows never block all three lanes.
- Spawner randomness goes through the seeded RNG only; never `Math.random()`
  in `spawner.ts` or `engine.ts`. `randomSeed()` is only used for a new game.

### Audio

- `gameAudio` is a module singleton. It never creates an `AudioContext` before a
  user gesture (`unlock()` is called on first pointerdown/keydown and on the
  Play button).
- Music loops on `menu` and `playing` in the foreground only. Leaving the app silences all audio. After returning to a paused run the player explicitly resumes.
- `SoundCue` from the engine: `jump`, `land`, `lane`, `star` (value = star
  chain index → pentatonic pitch), `crash`, `start`. The app also uses `record`
  and `click` in `audio.ts` only; the engine never emits those.
- Sound preference lives in `localStorage` (`anto-run:settings`).

### Records and state

- `localStorage` keys: `anto-run:records` (`bestScore`, `totalStars`,
  `gamesPlayed`) and `anto-run:settings` (`soundOn`). All reads are validated
  and fall back to defaults if missing or corrupt; writes fail silently.
- `gameStore.finishRun(result)` only records a run when `screen === 'playing'`,
  then transitions to `gameover`. Repeated or late callbacks must be ignored.
- A run is a new record only when `score > bestScore && score > 0`.
- Screens: `menu` → `playing` ⇄ `paused` → `playing` / `gameover` → `playing`
  or `menu`. `GameCanvas` syncs these screens to `RunnerEngine` modes.

### PWA updates

- `registerType: 'prompt'`, `injectRegister: false`; the app registers the
  worker itself from `src/services/pwa/register.ts`.
- The worker URL is versioned: `sw.js?v=<version>` (falling back to the
  published `version.json` version when newer) so CDN-cached `sw.js` entries
  cannot block updates.
- `version.json` is emitted at build time, is never precached and is fetched
  with `cache: 'no-store'`.
- Workbox has `skipWaiting: false` and `clientsClaim: false`; applying an update
  posts `{ type: 'SKIP_WAITING' }` to the waiting worker, then reloads once on
  `controllerchange`.
- **Never reload during an active run** (`screen === 'playing' || 'paused'`).
  Updates wait until the run ends, so a crash cannot be caused by a reload.
  The store screen shows “Actualizando…” briefly before reloading.
- A one-shot `sessionStorage` guard (`anto-run:update-attempt` keyed by
  `APP_VERSION`) prevents a reload loop if the update is rejected. The manual
  “Buscar actualización” button clears the guard and is the explicit retry.
- Bump `version` in `package.json` for every release. Both the worker URL and
  the update check compare against it.

## Non-negotiable behaviours

1. The game is always playable with touch alone: swipe gestures on the canvas
   and the on-screen left / **Salta** / right buttons. Never make a control
   hover-only.
2. Keyboard controls (arrows, WASD, Space, Esc/P) work alongside touch and do
   not scroll or zoom the page (`touch-action: none`, `preventDefault`).
3. A crash pauses nothing else: Game Over shows score, stars, distance, best and
   a primary **Otra vez** button, with **Volver al inicio** as secondary.
4. Auto-pause when `document.visibilityState === 'hidden'` or `window` blurs
   while playing. Resuming is always an explicit user action.
5. Records and settings persist across reloads and updates. Never clear storage
   on update.
6. All buttons have accessible Spanish labels; icon-only buttons need
   `aria-label`; toggles expose `aria-pressed`; modals use `role="dialog"`,
   `aria-modal`, and a heading label; status messages use `role="status"`.
7. Respect `prefers-reduced-motion`: CSS animations collapse to near-zero
   duration; canvas motion is the core game and remains, but avoid adding
   non-essential JS-driven UI animation.
8. Keep safe-area padding on the HUD, modals, home panel and control pad.
9. Canvas DPR is capped at 2; resize via `ResizeObserver` plus window/orientation
   events; never assume a fixed aspect ratio.
10. No emoji glyphs in rendered UI. `lucide-react` icons and canvas/SVG art only.

## Style

- TypeScript strict, no `any`, no non-null assertions unless truly unreachable.
- Small pure helpers in `services/records.ts`, `spawner.ts`, `rng.ts`; side
  effects isolated in `engine.ts`, `GameCanvas.tsx`, `audio.ts`, `register.ts`.
- Tailwind CSS 4 with `@theme` tokens declared in `src/index.css`; avoid
  arbitrary one-off colors when a token exists.
- Component class names are plain Tailwind utilities; canvas-only details stay
  in `render.ts`. Responsive overrides for landscape phones and tablets live in
  `src/index.css` (`.home-*`, `.pad-btn*` selectors).
- Keep comments focused on *why* (collision timing, CDN cache keys, gesture
  unlocking), not restating code.

## Testing

- Unit tests run in Node (`vitest.config.ts`, `environment: 'node'`).
  `src/test/setup.ts` installs `window.localStorage` and `window.sessionStorage`
  shims — no browser or canvas is required for engine tests.
- Tests to keep green: `spawner.test.ts` (determinism, invariant that rows never
  block all three lanes, arc height reachable), `engine.test.ts` (modes,
  input/physics, collisions, stars, progression), `records.test.ts` (sanitising,
  folding runs, persistence), `gameStore.test.ts` (screen transitions,
  once-only run recording, sound toggle), `register.test.ts` (PWA one-shot
  update guard and manual-clear behaviour).
- When changing physics, spawn rules, scoring or records, update tests and
  rerun `npm test`, `npm run lint` and `npm run build` before claiming done.
- Real-device behaviour (swipe feel, audio unlock on iOS, PWA installation,
  Wake Lock, update flow across two deployed versions) is listed in
  `docs/DEPLOYMENT.md` and must be tested on actual hardware; do not report it
  as verified from unit tests alone.
