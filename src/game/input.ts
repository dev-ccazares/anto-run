import type { GameAction } from './types'

type GameInputHandler = (action: GameAction) => void

let handler: GameInputHandler | null = null

/** Connects the on-screen pad and keyboard handlers to the running canvas. */
export function setGameInputHandler(next: GameInputHandler): () => void {
  handler = next
  return () => {
    if (handler === next) handler = null
  }
}

export function sendGameAction(action: GameAction): void {
  handler?.(action)
}
