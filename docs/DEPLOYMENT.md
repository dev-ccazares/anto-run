# Deployment

Anto Run is a **static PWA**. Production needs only the files inside `dist/`.
There is no Node.js runtime, database server or API to deploy.

The GitHub Pages workflow deploys to the repository's Pages URL (for example
`https://<user>.github.io/anto-run/`). Any static host works as long as HTTPS is
enabled.

## GitHub Pages

1. In the repository, open **Settings → Pages → Build and deployment** and
   select **GitHub Actions** as the source.
2. Work on development branches. Pushing to them or opening a pull request does
   not publish the app. Merging into `main` or pushing directly to `main`
   triggers `.github/workflows/pages.yml`.
3. Check **Actions → Deploy to GitHub Pages**. Tests, lint, the audit and the
   production build must pass before the `deploy` job publishes `dist/`.

The workflow uses the base path reported by Pages. To reproduce the project
site build locally, run `npm run build -- --base /anto-run/`. For a custom
domain or root host, use the regular root build below. Different origins have
separate browser storage, so records do not move between them.

## 1. Build

```bash
npm ci
npm audit --audit-level=moderate
npm test
npm run build
```

Pages runs the same audit, including build dependencies. The scoped `glob`
override in `package.json` keeps Workbox 7.4.1 on a patched matcher; revisit it
when upgrading Workbox and verify the generated service worker.

Bump `version` in `package.json` before building a release. Vite injects it
into the app and uses it in the versioned worker URL, so releasing a new build
is what makes devices pick up the update.

`npm run build` runs `tsc -b` and Vite, then generates:

- `dist/index.html`, hashed JS/CSS assets
- `dist/manifest.webmanifest`
- `dist/version.json` (deployed version used by the update check)
- `dist/sw.js` + Workbox runtime
- `dist/icons/*`, `dist/apple-touch-icon.png`, `dist/favicon.svg`
- `dist/.htaccess` (copied from `public/`)

## 2. Upload to a static host (Hostinger or similar)

1. Open the host's file manager for the domain or subdomain.
2. Enter the document root (`public_html` on Hostinger).
3. Upload the **contents** of `dist/`, not the `dist` folder itself:
   - `index.html`
   - `assets/`
   - `icons/`
   - `manifest.webmanifest`
   - `version.json`
   - `sw.js`
   - `workbox-*.js`
   - `favicon.svg`, `apple-touch-icon.png`
   - `.htaccess` (Apache/LiteSpeed hosts)
4. Confirm hidden files show `.htaccess` and keep default permissions
   (files 644, directories 755).
5. Remove stale hashed `assets/` from earlier builds only after the new files
   are in place; `index.html` points at the new hashes and the service worker
   cleans outdated caches on activate.

Alternatively, zip the contents of `dist/` and use **Upload → Extract**.

## 3. HTTPS and domain

1. Enable the host's free SSL certificate.
2. Force HTTPS.
3. Open the site over `https://` and confirm the padlock.

Service workers, install prompts, Wake Lock and reliable audio unlock need a
secure context. `http://` and raw IP addresses won't provide the full PWA
experience.

## 4. `.htaccess`

`public/.htaccess` is included in the build. It:

- serves `index.html` for unknown paths (SPA fallback),
- sets `Cache-Control: no-cache, no-store` on `index.html`, `sw.js` and
  `version.json`,
- sets `Service-Worker-Allowed: /`,
- avoids caching `manifest.webmanifest`,
- caches hashed `/assets/*` files for a year with `immutable`.

If the host uses LiteSpeed, the `mod_rewrite`/`mod_headers` blocks are still
supported. If the site is in a subfolder on Apache, update `RewriteBase` and
Vite's `base` together.

## 5. Verify the deployment

```bash
curl -I https://example.com/
curl -I https://example.com/sw.js
curl -I https://example.com/version.json
curl -I https://example.com/manifest.webmanifest
curl -s https://example.com/version.json
```

Expected:

- `/` returns `200` and `text/html`.
- `/sw.js` returns `200` with `Cache-Control: no-cache`.
- `/version.json` returns `200` with `application/json`, `no-store`, and the
  version that was just built.
- `manifest.webmanifest` returns `200` with a JSON content type.
- `manifest.webmanifest` lists `icons/icon-192.png`, `icons/icon-512.png` and
  `icons/icon-maskable-512.png`; all three resolve under the same base path.

## 6. Updating

1. Bump `version` in `package.json` (for example `npm version patch --no-git-tag-version`).
2. Run `npm test`, `npm run lint`, `npm run build`.
3. Upload the new `dist/` contents, replacing hashed assets.
4. Purge the host/CDN cache. Hostinger can serve `/sw.js` with
   `Cache-Control: public, max-age=604800` even when `.htaccess` asks for
   no-cache. The app registers `sw.js?v=<version>` so each release has a fresh
   cache key, but purging makes the update immediate.
5. Players with the app open and **idle on the home screen or Game Over** see
   “Actualizando…” briefly and the app reloads on its own.
6. If a run is active or paused, the reload waits until the player returns to
   the home screen or Game Over; a toast explains that the new version will be
   applied after the run. The game never reloads mid-run.
7. When the new worker activates, the page reloads once. Best score, total
   stars and sound preference live in `localStorage` and survive the update.

The update button in the top-right corner of the home screen (“Buscar
actualización”) forces a fresh check against `version.json` and clears the
one-shot reload guard, so it can be used to retry a failed update.

If a device is stuck on a build from before the versioned worker URL existed,
the only way to get that first update is to purge the CDN cache (or unregister
the old worker from DevTools, which does not clear records). After that hop,
future releases use the versioned worker URL automatically.

If an old service worker appears stuck during development, use DevTools →
Application → Service Workers → **Update/Unregister**, or clear site data. This
is not expected for normal players.

## 7. Manual test checklist

These checks require real devices and were **not** executed as part of the
automated test suite.

### Phone (portrait)

- [ ] Home screen shows the title, the park with the running character in the
      window, the **¡A correr!** button, best score and star chips.
- [ ] Tapping **¡A correr!** starts the run with music and no page scroll or
      zoom; double-tap does not zoom.
- [ ] Swiping left/right changes lanes; swiping up jumps; the on-screen
      left / **Salta** / right buttons do the same.
- [ ] Puddles and cones can be jumped; benches and planters must be dodged.
- [ ] Stars add 10 points each and the chime rises while chaining.
- [ ] Pause button opens Pausa; **Seguir** resumes; **Inicio** returns to the
      menu; sound can be toggled there.
- [ ] Hiding the app or locking the screen pauses the run.
- [ ] Crashing shows the Game Over dialog with score, stars, distance and best;
      **Otra vez** starts a new run; **Volver al inicio** returns to the menu.
- [ ] “Nuevo récord” appears only when the best score is beaten.
- [ ] Reloading keeps the best score, stars and sound preference.

### Tablet (portrait and landscape)

- [ ] Home panel and attract scene both fit without scrolling in portrait and
      landscape.
- [ ] The road lanes, obstacles and controls scale cleanly; nothing is cut off
      by rounded corners or safe areas.
- [ ] Touch targets remain large and comfortably reachable with two thumbs.
- [ ] Rotating the device during the menu or a run keeps the canvas sharp and
      the HUD/controls positioned correctly.
- [ ] Physical keyboard (if attached) works for lanes/jump/pause.

### Desktop

- [ ] Arrow keys / WASD / Space control the runner; Esc or P toggles pause.
- [ ] Space does not scroll the page; buttons show focus rings for keyboard
      navigation.
- [ ] Mute toggle persists after reload; audio does not play before the first
      interaction.

### PWA and offline

- [ ] Install prompt / “Añadir a pantalla de inicio” works; installed app opens
      standalone with the correct icon and splash colour.
- [ ] After one load, airplane mode still opens the app and lets you play.
- [ ] Deleting/clearing the installed app's data resets records (expected);
      updating does not.
- [ ] Maskable icon looks correct on Android.
- [ ] Sound unlocks on the first tap on iOS Safari; music stops when paused and
      on Game Over.
- [ ] Wake Lock keeps the screen awake while running on Android Chrome (best
      effort on iOS).

### Update flow (requires two deployed versions)

- [ ] Deploy a newer `version` while a device sits on the home screen: within
      the check interval (or when returning to the app) it shows
      “Actualizando…”, reloads once and runs the new build; records survive.
- [ ] Trigger an update while a run is active: the run continues, a toast says
      the update waits for the end of the run, and applying happens after
      returning to home or Game Over.
- [ ] `version.json` is requested from the network (no HTTP/SW cache).
- [ ] The home-screen update button reports “Ya tienes la última versión.”
      when versions match and recovers if a previous attempt did not apply.
- [ ] If the browser refuses the waiting worker, the guard prevents a reload
      loop and the home-screen button can retry.
- [ ] `index.html`, `sw.js`, `version.json` and `manifest.webmanifest` are not
      served from cache; hashed `/assets/*` files are cached.
- [ ] With the project-site base path (`/anto-run/`), manifest icons,
      `version.json` and `sw.js?v=…` all resolve under that path.

## 8. Rollback

Keep the previous `dist/` build. To roll back, upload the previous files again
and bump `version` above the broken build (or purge the CDN cache). Because
assets are hashed, replacing `index.html`, `sw.js`, `version.json` and
`assets/` is enough.

## 9. Troubleshooting

| Symptom | Check |
| --- | --- |
| Blank page after upload | Upload the **contents** of `dist/`, not the folder; check `assets/` paths and `.htaccess` |
| 404 on refresh | `.htaccess` missing or rewrite module disabled |
| No sound | Device muted, sound toggled off, or first gesture not performed (iOS requires a tap/keypress) |
| Music continues after pause | Confirm `screen` changed and `stopMusic()` ran; hard-reload once |
| Update never appears | `sw.js` cached by host/CDN or proxy; purge the cache, then hard-refresh once. The app uses `sw.js?v=<version>` to skip stale CDN entries |
| “Actualizando…” repeats only once then stops | The one-shot reload guard worked; tap the update button on the home screen to retry |
| Update waits forever | A run is paused in the background; return to Pause → Inicio or finish the run with a crash |
| Icons missing on project-site URL | Rebuild with `--base <repo>/`; manifest icon paths are relative to the manifest URL |
| High battery drain / low fps | Cap DPR remains 2; close other tabs; check reduced-motion only affects UI animations, not the game loop |
| Records disappeared | Storage was cleared, private mode is active, or the site origin/base path changed (records are per origin) |
