import { useEffect, useLayoutEffect } from 'react'
import { Sparkles } from 'lucide-react'
import { ControlPad } from './components/ControlPad'
import { GameOverModal } from './components/GameOverModal'
import { HomeScreen } from './components/HomeScreen'
import { Hud } from './components/Hud'
import { PauseModal } from './components/PauseModal'
import { GameCanvas } from './game/GameCanvas'
import { gameAudio } from './game/audio'
import { applyPwaUpdate, updateAlreadyAttempted } from './services/pwa/register'
import { useGameStore } from './stores/gameStore'

export default function App() {
  const avatar = useGameStore(s => s.avatar)
  useLayoutEffect(() => {
    document.documentElement.dataset.avatar = avatar
    const color = getComputedStyle(document.documentElement).getPropertyValue('--color-blush').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  }, [avatar])
  const screen = useGameStore((state) => state.screen)
  const soundOn = useGameStore((state) => state.soundOn)
  const lastRun = useGameStore((state) => state.lastRun)
  const needRefresh = useGameStore((state) => state.needRefresh)
  const retryToken = useGameStore((state) => state.retryToken)
  const offlineReady = useGameStore((state) => state.offlineReady)
  const updateMessage = useGameStore((state) => state.updateMessage)
  const initializePwa = useGameStore((state) => state.initializePwa)
  const dismissOfflineReady = useGameStore((state) => state.dismissOfflineReady)
  const dismissUpdateMessage = useGameStore((state) => state.dismissUpdateMessage)

  const gameActive = screen === 'playing' || screen === 'paused'
  const attempted = updateAlreadyAttempted()
  // A pending update is applied automatically, but never in the middle of a run.
  const applying = needRefresh && !gameActive && !attempted
  const updateBlocked = needRefresh && !gameActive && attempted
  const updateWaiting = needRefresh && gameActive

  useEffect(() => {
    initializePwa()
  }, [initializePwa])

  useEffect(() => {
    gameAudio.setEnabled(soundOn)
  }, [soundOn])

  useEffect(() => {
    // Browsers only allow audio after a real gesture; unlock on the first one.
    const unlock = () => gameAudio.forceUnlock()
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true })
    window.addEventListener('keydown', unlock, { capture: true })
    window.addEventListener('click', unlock, { capture: true, passive: true })
    window.addEventListener('touchstart', unlock, { capture: true, passive: true })
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true })
      window.removeEventListener('keydown', unlock, { capture: true })
      window.removeEventListener('click', unlock, { capture: true })
      window.removeEventListener('touchstart', unlock, { capture: true })
    }
  }, [])

  useEffect(() => {
    const hide = () => gameAudio.setForeground(false)
    const syncVisibility = () => {
      gameAudio.setForeground(!document.hidden && document.hasFocus())
    }
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    window.addEventListener('blur', hide)
    window.addEventListener('focus', syncVisibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', syncVisibility)
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility)
      window.removeEventListener('blur', hide)
      window.removeEventListener('focus', syncVisibility)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', syncVisibility)
    }
  }, [])

  useEffect(() => {
    if (screen === 'menu' || screen === 'playing') gameAudio.startMusic()
    else gameAudio.stopMusic()
  }, [screen])

  useEffect(() => {
    if (screen === 'gameover' && lastRun?.isNewRecord) gameAudio.cue('record')
  }, [screen, lastRun])

  useEffect(() => {
    if (!offlineReady) return
    const timer = window.setTimeout(() => dismissOfflineReady(), 6000)
    return () => window.clearTimeout(timer)
  }, [offlineReady, dismissOfflineReady])

  useEffect(() => {
    if (!updateMessage) return
    const timer = window.setTimeout(() => dismissUpdateMessage(), 5500)
    return () => window.clearTimeout(timer)
  }, [updateMessage, dismissUpdateMessage])

  useEffect(() => {
    if (!needRefresh || gameActive || updateAlreadyAttempted()) return
    // Let "Actualizando…" paint before the page reloads.
    const timer = window.setTimeout(() => applyPwaUpdate(), 650)
    return () => window.clearTimeout(timer)
  }, [needRefresh, gameActive, retryToken])

  // On the home screen the toast sits below the title so it never covers it.
  // When paused, short landscape screens pull the toast to the very top, above
  // the compact Pause dialog.
  const toastPosition = gameActive
    ? screen === 'paused'
      ? 'toast-paused top-[calc(env(safe-area-inset-top)+5.6rem)]'
      : 'top-[calc(env(safe-area-inset-top)+5.6rem)]'
    : screen === 'menu'
      ? 'home-toast top-[max(0.75rem,env(safe-area-inset-top))]'
      : 'top-[max(0.75rem,env(safe-area-inset-top))]'
  const hasToasts = updateWaiting || updateBlocked || offlineReady || Boolean(updateMessage)

  return (
    <main
      className="fixed inset-0 touch-none select-none overflow-hidden bg-cream font-sans font-bold text-ink"
      onContextMenu={(event) => event.preventDefault()}
    >
      <GameCanvas />

      {(screen === 'playing' || screen === 'paused') && <Hud />}
      {screen === 'playing' && <ControlPad />}
      {screen === 'menu' && <HomeScreen />}
      {screen === 'paused' && <PauseModal />}
      {screen === 'gameover' && <GameOverModal />}

      {applying && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-cream px-4"
        >
          <span className="animate-float grid size-20 place-items-center rounded-[1.8rem] border-4 border-white bg-berry text-white shadow-[0_10px_0_#7e2355]">
            <Sparkles className="size-10" aria-hidden="true" />
          </span>
          <p className="text-2xl font-black text-berry">Actualizando…</p>
          <div className="h-3 w-48 overflow-hidden rounded-full bg-white">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-rose" />
          </div>
        </div>
      )}

      {hasToasts && !applying && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-50 flex flex-col items-center gap-2 px-4 ${toastPosition}`}
        >
          {updateWaiting && (
            <p
              role="status"
              aria-live="polite"
              className="animate-fade-up max-w-sm rounded-2xl border-2 border-white bg-white/95 px-4 py-2 text-center text-sm font-black text-ink shadow-[0_8px_30px_rgba(87,54,78,0.25)] backdrop-blur"
            >
              Hay una versión nueva. La aplicaremos al terminar la partida.
            </p>
          )}
          {updateBlocked && (
            <p
              role="status"
              aria-live="polite"
              className="animate-fade-up max-w-sm rounded-2xl border-2 border-white bg-white/95 px-4 py-2 text-center text-sm font-black text-ink shadow-[0_8px_30px_rgba(87,54,78,0.25)] backdrop-blur"
            >
              No se pudo completar la actualización. Toca el botón de actualizar en el
              inicio.
            </p>
          )}
          {offlineReady && (
            <p
              role="status"
              aria-live="polite"
              className="animate-fade-up max-w-sm rounded-2xl border-2 border-white bg-white/95 px-4 py-2 text-center text-sm font-black text-ink shadow-[0_8px_30px_rgba(87,54,78,0.25)] backdrop-blur"
            >
              ¡Lista para jugar sin internet!
            </p>
          )}
          {updateMessage && (
            <p
              role="status"
              aria-live="polite"
              className="animate-fade-up max-w-sm rounded-2xl border-2 border-white bg-white/95 px-4 py-2 text-center text-sm font-black text-ink shadow-[0_8px_30px_rgba(87,54,78,0.25)] backdrop-blur"
            >
              {updateMessage}
            </p>
          )}
        </div>
      )}
    </main>
  )
}
