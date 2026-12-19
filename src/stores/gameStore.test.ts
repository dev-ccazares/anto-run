import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from './gameStore'

function resetStore() {
  window.localStorage.clear()
  useGameStore.setState({
    screen: 'menu',
    hudScore: 0,
    hudStars: 0,
    records: { bestScore: 0, totalStars: 0, gamesPlayed: 0 },
    lastRun: null,
    soundOn: true,
    pwaInitialized: false,
    needRefresh: false,
    offlineReady: false,
    retryToken: 0,
    checkingUpdate: false,
    updateMessage: null,
  })
}

describe('gameStore', () => {
  beforeEach(() => {
    resetStore()
  })

  it('runs through menu -> playing -> paused -> playing', () => {
    const store = useGameStore.getState()
    store.startGame()
    expect(useGameStore.getState().screen).toBe('playing')
    useGameStore.getState().setHud(42, 1)
    expect(useGameStore.getState().hudScore).toBe(42)

    useGameStore.getState().pauseGame()
    expect(useGameStore.getState().screen).toBe('paused')
    useGameStore.getState().pauseIfPlaying()
    expect(useGameStore.getState().screen).toBe('paused')

    useGameStore.getState().startGame()
    expect(useGameStore.getState().screen).toBe('playing')
    expect(useGameStore.getState().hudScore).toBe(0)

    useGameStore.getState().startGame()
    useGameStore.getState().resumeGame()
    expect(useGameStore.getState().screen).toBe('playing')
  })

  it('records a finished run once and persists the best score', () => {
    useGameStore.getState().startGame()
    useGameStore.getState().finishRun({
      score: 140,
      stars: 3,
      distance: 110.7,
      duration: 12,
      hitKind: 'bench',
    })
    const afterFirst = useGameStore.getState()
    expect(afterFirst.screen).toBe('gameover')
    expect(afterFirst.records).toEqual({ bestScore: 140, totalStars: 3, gamesPlayed: 1 })
    expect(afterFirst.lastRun).toMatchObject({
      score: 140,
      stars: 3,
      distance: 110,
      isNewRecord: true,
      best: 140,
      hitKind: 'bench',
    })

    // A second or late game-over callback must not be counted again.
    useGameStore.getState().finishRun({
      score: 999,
      stars: 9,
      distance: 900,
      duration: 90,
      hitKind: 'cone',
    })
    expect(useGameStore.getState().records).toEqual({ bestScore: 140, totalStars: 3, gamesPlayed: 1 })

    // Starting again clears the last run but keeps records.
    useGameStore.getState().startGame()
    expect(useGameStore.getState().lastRun).toBeNull()
    expect(useGameStore.getState().records.bestScore).toBe(140)

    useGameStore.getState().finishRun({
      score: 90,
      stars: 2,
      distance: 70,
      duration: 8,
      hitKind: 'puddle',
    })
    expect(useGameStore.getState().lastRun?.isNewRecord).toBe(false)
    expect(useGameStore.getState().records).toEqual({ bestScore: 140, totalStars: 5, gamesPlayed: 2 })

    useGameStore.getState().goHome()
    expect(useGameStore.getState().screen).toBe('menu')
    expect(useGameStore.getState().lastRun).toBeNull()
  })

  it('toggles sound and saves the preference', () => {
    expect(useGameStore.getState().soundOn).toBe(true)
    useGameStore.getState().toggleSound()
    expect(useGameStore.getState().soundOn).toBe(false)
    expect(window.localStorage.getItem('anto-run:settings')).toBe('{"soundOn":false}')
    useGameStore.getState().toggleSound()
    expect(useGameStore.getState().soundOn).toBe(true)
  })
})
