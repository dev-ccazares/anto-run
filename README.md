# Anto Run

A React + Vite + TypeScript PWA endless runner made for kids: **Anto Run ·
¡Carrera por el parque!**.

Choose a girl or boy and race the park ranger along three urban lanes. Ride ramps onto bus roofs, duck under bunting, and collect shields, star magnets and stars. It works on phones, tablets and desktop, installs as a
PWA and plays offline after the first load.

- **No backend, no accounts, no ads, no external APIs.** A static folder is the
  whole deployment.
- **Canvas 2D pseudo-3D game** with a DOM-free engine (`RunnerEngine`) that is
  covered by unit tests.
- **Synthesised audio** (WebAudio): music and sound effects are generated in the
  browser, so there are no audio files to download.
- **Kid-friendly Spanish UI** with large touch targets, icon labels, keyboard
  support and reduced-motion handling.
- **Local progress**: best score, total stars and sound preference are stored in
  `localStorage` on the device.

## Requirements

- Node.js 20+ and npm.
- A modern browser with Canvas, WebAudio and ES modules.
- HTTPS for installation, offline caching and Wake Lock.

## Development

```bash
npm install
npm run dev
```

Open the printed URL. The app is fully playable in the browser.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Change lane | Swipe left / right, or arrow buttons | ← / → or A / D |
| Jump | Swipe up, or **Salta** button | ↑, W or Space |
| Duck / land quickly | Swipe down | ↓ or S |
| Pause / resume | Pause button | Esc or P |

Touch devices show a swipe guide; tap **Ver botones** for an optional pad. Leaving the app pauses the run and silences the music and sound effects. After returning to a run, tap **Seguir** to resume.

## How it plays

- You always run forward; speed rises gradually up to a cap.
- Three hearts per run: each unshielded stumble brings the ranger closer, and the third ends the chase. Duck under the low bars marked with downward arrows.
- Score is `floor(metres) + 10 × stars`.
- **Puddles and cones** can be jumped over with good timing. **Benches and
  planters** are too tall to jump: change lanes instead.
- Stars appear in lines and in arcs over jumpable obstacles; the rising chime
  rewards chained pickups.

## Checks

```bash
npm test        # Vitest: spawner, engine physics/scoring, records, store, PWA update guard
npm run lint    # Oxlint
npm run build   # tsc -b + production build into dist/
```

## Production

```bash
npm ci
npm run build
```

The [live game](https://dev-ccazares.github.io/anto-run/) is served from the root of the `gh-pages` branch. Build with `npm run build -- --base /anto-run/` and publish the contents of `dist/` there. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for
the static-host notes, PWA update flow and real-device test checklist.

## Project layout

```
src/
  game/
    types.ts        shared game types
    constants.ts    tunable physics/spawn/score values and obstacle info
    rng.ts          seeded deterministic random numbers
    spawner.ts      builds obstacle/star rows
    engine.ts       DOM-free simulation, collisions, scoring, HUD/cues
    render.ts       Canvas 2D pseudo-3D renderer
    input.ts        tiny bridge between controls and the canvas
    audio.ts        WebAudio music and synthesised cues
    GameCanvas.tsx  canvas, rAF loop, swipes, keyboard, auto-pause
  components/       HomeScreen, Hud, ControlPad, PauseModal, GameOverModal
  services/
    records.ts      validated localStorage records/settings + run folding
    pwa/register.ts versioned service-worker registration and update flow
  stores/gameStore.ts  screen state, HUD, records, sound, PWA state
  hooks/useWakeLock.ts screen Wake Lock while playing
  utils/            version constant and number/time formatting
  test/setup.ts     localStorage/sessionStorage shims for Node tests
public/
  favicon.svg, apple-touch-icon.png, icons/icon-*.png, .htaccess
scripts/
  icon-source.svg   source artwork used to rasterise the PNG app icons
```

## Generated app icons

The PNG icons in `public/` and `public/icons/` were rendered from
`scripts/icon-source.svg` with headless Chrome and resized with `sips` on
macOS. If the artwork changes, re-render at 512×512 and downsample to 192×192
and 180×180 (`apple-touch-icon.png`); `icon-maskable-512.png` is currently the
same full-bleed artwork, which is safe for Android's maskable safe zone.

## Documentation

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — static hosting, PWA update flow and
  manual device checklist.
- [AGENTS.md](AGENTS.md) — conventions for future contributors and agents.
