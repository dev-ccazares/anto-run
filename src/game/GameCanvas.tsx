import { useEffect, useRef } from 'react'
import { useWakeLock } from '../hooks/useWakeLock'
import { useGameStore } from '../stores/gameStore'
import { gameAudio } from './audio'
import { RunnerEngine } from './engine'
import { sendGameAction, setGameInputHandler } from './input'
import { drawScene } from './render'
import type { GameAction } from './types'

const SWIPE_THRESHOLD = 22

/**
 * Owns the canvas, the simulation loop and all direct input (swipes and
 * keyboard). Screen changes in the store start, pause, resume or stop the run.
 */
export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<RunnerEngine | null>(null)
  const screen = useGameStore((state) => state.screen)

  useWakeLock(screen === 'playing')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    const engine = new RunnerEngine()
    engineRef.current = engine
    engine.callbacks = {
      onHud: (hud) => useGameStore.getState().setHud(hud.score, hud.stars,
        engine.state.player.shield, Math.ceil(engine.state.player.magnetTime),
        engine.state.player.stumbles, engine.getDuckHint()),
      onCue: (cue, value) => gameAudio.cue(cue, value),
      onGameOver: (result) => useGameStore.getState().finishRun(result),
    }

    let cssWidth = 1
    let cssHeight = 1
    let dpr = 1
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      cssWidth = Math.max(1, rect.width)
      cssHeight = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      const pixelWidth = Math.round(cssWidth * dpr)
      const pixelHeight = Math.round(cssHeight * dpr)
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
      }
    }
    resize()
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(canvas)
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)

    let raf = 0
    let lastTime = performance.now()
    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000
      lastTime = now
      engine.update(dt)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawScene(ctx, { width: cssWidth, height: cssHeight }, engine.state, useGameStore.getState().avatar)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    const releaseInput = setGameInputHandler((action) => {
      engine.input(action)
    })

    // Swipes on the play field.
    const pointer = { id: -1, x: 0, y: 0, time: 0 }
    const onPointerDown = (event: PointerEvent) => {
      if (pointer.id !== -1) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      pointer.id = event.pointerId
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.time = event.timeStamp
    }
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer.id) return
      pointer.id = -1
      if (engine.state.mode !== 'run' || engine.state.paused) return
      const dx = event.clientX - pointer.x
      const dy = event.clientY - pointer.y
      const absX = Math.abs(dx)
      const absY = Math.abs(dy)
      if (Math.max(absX, absY) < SWIPE_THRESHOLD) return
      let action: GameAction
      if (absX > absY) action = dx > 0 ? 'right' : 'left'
      else action = dy < 0 ? 'jump' : 'down'
      sendGameAction(action)
    }
    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerId === pointer.id) pointer.id = -1
    }
    canvas.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)

    // Keyboard: arrows / WASD, jump with Space, pause with Esc or P.
    const onKeyDown = (event: KeyboardEvent) => {
      const store = useGameStore.getState()
      if (store.screen === 'playing') {
        let action: GameAction
        switch (event.key) {
          case 'ArrowLeft':
          case 'a':
          case 'A':
            action = 'left'
            break
          case 'ArrowRight':
          case 'd':
          case 'D':
            action = 'right'
            break
          case 'ArrowUp':
          case 'w':
          case 'W':
          case ' ':
            action = 'jump'
            break
          case 'ArrowDown':
          case 's':
          case 'S':
            action = 'down'
            break
          case 'Escape':
          case 'p':
          case 'P':
            event.preventDefault()
            store.pauseGame()
            return
          default:
            return
        }
        event.preventDefault()
        if (event.repeat) return
        sendGameAction(action)
      } else if (
        store.screen === 'paused' &&
        (event.key === 'Escape' || event.key === 'p' || event.key === 'P')
      ) {
        event.preventDefault()
        store.resumeGame()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    // Pause automatically when the app goes to the background or loses focus.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        useGameStore.getState().pauseIfPlaying()
      }
      lastTime = performance.now()
    }
    const onBlur = () => useGameStore.getState().pauseIfPlaying()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pagehide', onBlur)

    return () => {
      cancelAnimationFrame(raf)
      releaseInput()
      observer?.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pagehide', onBlur)
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    if (screen === 'playing') {
      if (engine.state.mode === 'run') engine.setPaused(false)
      else engine.startRun()
    } else if (screen === 'paused') {
      engine.setPaused(true)
    } else if (screen === 'menu') {
      engine.enterAttract()
    }
    // 'gameover': the engine already stopped itself on crash.
  }, [screen])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full touch-none select-none"
    />
  )
}
