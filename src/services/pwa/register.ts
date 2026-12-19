import { APP_VERSION } from '../../utils/version'

export type PwaEvent =
  | { type: 'need-refresh' }
  | { type: 'offline-ready' }

export type PwaCheckResult =
  | { status: 'update-available'; version: string | null }
  | { status: 'current'; version: string }
  | { status: 'error'; message: string }

/** How often we look for a new build while the app is visible. */
export const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000
const UPDATE_WAIT_MS = 12_000

type Listener = (event: PwaEvent) => void
const listeners = new Set<Listener>()

let registered = false
let registration: ServiceWorkerRegistration | null = null
let checkTimer: number | null = null
let checking = false
let refreshPending = false
let reloadRequested = false
let reloading = false
let offlineReadySent = false
const watched = new WeakSet<ServiceWorkerRegistration>()

function emit(event: PwaEvent): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener(event)
    } catch (error) {
      console.error('[anto-run] pwa listener error', error)
    }
  }
}

function pwaSupported(): boolean {
  return (
    import.meta.env.PROD &&
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator
  )
}

/**
 * The worker URL carries the version. Hostinger's CDN can cache `/sw.js` for
 * several days, so a new query string is a new cache key that reaches origin.
 */
function workerUrl(version: string): string {
  const url = new URL(`${import.meta.env.BASE_URL}sw.js`, window.location.href)
  url.searchParams.set('v', version)
  return url.href
}

function markRefresh(target: ServiceWorkerRegistration): void {
  registration = target
  if (refreshPending) return
  refreshPending = true
  emit({ type: 'need-refresh' })
}

function markOfflineReady(): void {
  if (offlineReadySent) return
  offlineReadySent = true
  emit({ type: 'offline-ready' })
}

/**
 * Watches a registration for a new worker. When an old worker still controls
 * the page, an installed worker stays in `waiting`; that is our update signal.
 */
function watchRegistration(target: ServiceWorkerRegistration): void {
  if (watched.has(target)) return
  watched.add(target)

  if (target.waiting && navigator.serviceWorker.controller) markRefresh(target)

  const watchInstalling = (installing: ServiceWorker | null) => {
    if (!installing) return
    const hadController = Boolean(navigator.serviceWorker.controller)

    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        markRefresh(target)
      }
      if (installing.state === 'activated' && !hadController) markOfflineReady()
    })
  }

  watchInstalling(target.installing)
  target.addEventListener('updatefound', () => watchInstalling(target.installing))
}

async function ensureRegistration(
  preferredVersion?: string,
): Promise<ServiceWorkerRegistration | null> {
  if (registration) return registration

  const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
  const version =
    preferredVersion && preferredVersion !== APP_VERSION ? preferredVersion : APP_VERSION
  const target =
    existing ??
    (await navigator.serviceWorker.register(workerUrl(version), {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none',
    }))

  registration = target
  watchRegistration(target)
  return target
}

function isControllingVersion(version: string): boolean {
  const controller = navigator.serviceWorker.controller
  return Boolean(controller && controller.scriptURL === workerUrl(version))
}

function isTargetVersion(target: ServiceWorkerRegistration, version: string): boolean {
  const url = workerUrl(version)
  return [target.active, target.waiting, target.installing].some(
    (worker) => worker?.scriptURL === url,
  )
}

function isInstalledVersion(target: ServiceWorkerRegistration, version: string): boolean {
  const url = workerUrl(version)
  return target.active?.scriptURL === url || target.waiting?.scriptURL === url
}

async function installVersion(version: string): Promise<boolean> {
  if (isControllingVersion(version)) return true

  let target = registration
  if (!target || !isTargetVersion(target, version)) {
    target = await navigator.serviceWorker.register(workerUrl(version), {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none',
    })
    registration = target
  }
  watchRegistration(target)

  if (isInstalledVersion(target, version)) return true
  if (await waitForWaitingWorker(target)) return true
  return isInstalledVersion(target, version)
}

function startPeriodicChecks(): void {
  if (checkTimer !== null || typeof window === 'undefined') return
  if (document.visibilityState !== 'visible') return
  checkTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') void checkForUpdate()
  }, UPDATE_CHECK_INTERVAL_MS)
}

function stopPeriodicChecks(): void {
  if (checkTimer === null) return
  window.clearInterval(checkTimer)
  checkTimer = null
}

/**
 * Automatic check: first compares the published `version.json` (always fetched
 * from the network) and, when it differs, installs the versioned worker.
 */
async function checkForUpdate(): Promise<void> {
  if (checking || !pwaSupported()) return
  checking = true

  try {
    const published = await readPublishedVersion()
    const publishedIsNewer = published.ok && published.version !== APP_VERSION
    const target = await ensureRegistration(
      publishedIsNewer ? published.version : undefined,
    )
    if (!target) return

    if (target.waiting) {
      markRefresh(target)
      return
    }

    if (publishedIsNewer) {
      if (isInstalledVersion(target, published.version)) {
        markRefresh(target)
        return
      }
      if (await installVersion(published.version)) markRefresh(registration ?? target)
      return
    }

    if (target.installing || (published.ok && isInstalledVersion(target, published.version))) return

    await target.update()
    if (target.waiting) markRefresh(target)
  } catch (error) {
    // Offline or flaky networks must not break the game; the next check retries.
    console.warn('[anto-run] no se pudo comprobar la actualización', error)
  } finally {
    checking = false
  }
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    startPeriodicChecks()
    void checkForUpdate()
  } else {
    stopPeriodicChecks()
  }
}

function handleOnline(): void {
  void checkForUpdate()
}

function handlePageShow(): void {
  void checkForUpdate()
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

async function waitForWaitingWorker(target: ServiceWorkerRegistration): Promise<boolean> {
  if (target.waiting) return true

  const startedAt = Date.now()
  let installing = target.installing

  while (Date.now() - startedAt < UPDATE_WAIT_MS) {
    if (target.waiting) return true

    installing = target.installing ?? installing
    if (installing) {
      if (
        installing.state === 'installed' ||
        installing.state === 'redundant' ||
        installing.state === 'activated'
      ) {
        await delay(50)
        return Boolean(target.waiting)
      }
    } else if (Date.now() - startedAt > 1500) {
      return false
    }

    await delay(100)
  }

  return Boolean(target.waiting)
}

type PublishedVersion = { ok: true; version: string } | { ok: false }

/**
 * Reads the version written to `dist/version.json` at build time. The file is
 * not precached and is requested with `cache: 'no-store'`.
 */
async function readPublishedVersion(): Promise<PublishedVersion> {
  try {
    const url = new URL(`${import.meta.env.BASE_URL}version.json`, window.location.origin)
    url.searchParams.set('t', String(Date.now()))
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    })
    if (!response.ok) return { ok: false }

    const data: unknown = await response.json()
    if (typeof data !== 'object' || data === null) return { ok: false }
    const value = (data as { version?: unknown }).version
    return typeof value === 'string' && value.length > 0
      ? { ok: true, version: value }
      : { ok: false }
  } catch {
    return { ok: false }
  }
}

/**
 * Manual update check used by the home screen. It compares the deployed
 * `version.json` with the running build and installs the published worker when
 * the CDN is still serving an old `/sw.js`. It never applies the update itself.
 */
export async function checkForPwaUpdateNow(): Promise<PwaCheckResult> {
  clearUpdateAttempt()

  if (!pwaSupported()) {
    return {
      status: 'error',
      message: 'Buscar actualizaciones está disponible en la app publicada.',
    }
  }

  let target: ServiceWorkerRegistration | null = null
  const published = await readPublishedVersion()
  const publishedIsNewer = published.ok && published.version !== APP_VERSION

  try {
    target = await ensureRegistration(publishedIsNewer ? published.version : undefined)
  } catch {
    target = null
  }

  if (!target) {
    return {
      status: 'error',
      message: 'La app aún no está lista para actualizarse. Recarga la página e inténtalo de nuevo.',
    }
  }

  if (publishedIsNewer) {
    if (isInstalledVersion(target, published.version)) {
      markRefresh(target)
      return { status: 'update-available', version: published.version }
    }

    let installed = false
    try {
      installed = await installVersion(published.version)
    } catch {
      installed = false
    }

    if (installed) {
      markRefresh(registration ?? target)
      return { status: 'update-available', version: published.version }
    }

    const current = registration ?? target
    if (isTargetVersion(current, published.version)) {
      return {
        status: 'error',
        message: 'La versión nueva se está descargando. Espera unos segundos y vuelve a intentarlo.',
      }
    }

    return {
      status: 'error',
      message:
        'Hay una versión nueva publicada, pero el navegador no pudo descargarla. Revisa tu conexión e inténtalo de nuevo.',
    }
  }

  if (published.ok && !target.waiting && !target.installing && isInstalledVersion(target, published.version)) {
    return { status: 'current', version: published.version }
  }
  if (!target.waiting) {
    try {
      await target.update()
    } catch {
      // The published version still gives a useful answer.
    }
  }

  if (target.waiting || (await waitForWaitingWorker(target))) {
    markRefresh(target)
    return { status: 'update-available', version: published.ok ? published.version : null }
  }

  if (published.ok) {
    return { status: 'current', version: published.version }
  }

  return {
    status: 'error',
    message: 'No pudimos comprobar la versión publicada. Revisa tu conexión e inténtalo de nuevo.',
  }
}

const UPDATE_ATTEMPT_KEY = 'anto-run:update-attempt'

/** True when this build already tried to update and reloaded once. */
export function updateAlreadyAttempted(): boolean {
  try {
    return window.sessionStorage.getItem(UPDATE_ATTEMPT_KEY) === APP_VERSION
  } catch {
    return false
  }
}

/** Manual checks are an explicit retry, so they clear the one-shot guard. */
export function clearUpdateAttempt(): void {
  try {
    window.sessionStorage.removeItem(UPDATE_ATTEMPT_KEY)
  } catch {
    // Private mode or blocked storage: updating still works without the guard.
  }
}

function markUpdateAttempt(): void {
  try {
    window.sessionStorage.setItem(UPDATE_ATTEMPT_KEY, APP_VERSION)
  } catch {
    // Ignore storage failures; the update itself does not depend on this.
  }
}

/** True when a new worker is waiting or `need-refresh` already fired. */
export function hasPendingPwaUpdate(): boolean {
  return refreshPending || Boolean(registration?.waiting)
}

function reloadNow(): void {
  if (reloading) return
  reloading = true
  window.location.reload()
}

function handleControllerChange(): void {
  if (reloadRequested) reloadNow()
}

export function registerPwa(): void {
  if (registered || typeof window === 'undefined') return
  registered = true
  if (!pwaSupported()) return

  navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange)

  window.addEventListener('online', handleOnline)
  window.addEventListener('pageshow', handlePageShow)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  startPeriodicChecks()
  void checkForUpdate()
}

export function subscribePwa(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function applyPwaUpdate(): void {
  markUpdateAttempt()
  reloadRequested = true
  const waiting = registration?.waiting

  if (!waiting) {
    // No worker to activate: the new build is already controlling the page.
    if (refreshPending) reloadNow()
    return
  }

  waiting.postMessage({ type: 'SKIP_WAITING' })
}
