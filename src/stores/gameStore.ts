import { create } from 'zustand'
import type { Avatar, DuckHint, ObstacleKind, RunResult } from '../game/types'
import {
  applyRunToRecords,
  loadRecords,
  loadAvatar,
  saveAvatar,
  loadSettings,
  saveRecords,
  saveSettings,
  type Records,
} from '../services/records'
import {
  checkForPwaUpdateNow,
  hasPendingPwaUpdate,
  subscribePwa,
  type PwaCheckResult,
} from '../services/pwa/register'

export type Screen = 'menu' | 'playing' | 'paused' | 'gameover'

export interface LastRun {
  score: number
  stars: number
  distance: number
  duration: number
  isNewRecord: boolean
  best: number
  hitKind: ObstacleKind | null
}

interface GameStore {
  stumbles: number
  duckHint: DuckHint
  avatar: Avatar
  chooseAvatar: (avatar: Avatar) => void
  shield: boolean
  magnetSeconds: number
  screen: Screen
  hudScore: number
  hudStars: number
  records: Records
  lastRun: LastRun | null
  soundOn: boolean

  // PWA update state
  pwaInitialized: boolean
  needRefresh: boolean
  offlineReady: boolean
  retryToken: number
  checkingUpdate: boolean
  updateMessage: string | null

  startGame: () => void
  pauseGame: () => void
  resumeGame: () => void
  pauseIfPlaying: () => void
  goHome: () => void
  setHud: (score: number, stars: number, shield?: boolean, magnetSeconds?: number, stumbles?: number, duckHint?: DuckHint) => void
  finishRun: (result: RunResult) => void
  toggleSound: () => void

  initializePwa: () => void
  dismissOfflineReady: () => void
  checkForUpdate: () => Promise<void>
  dismissUpdateMessage: () => void
}

let pwaSubscribed = false

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'menu',
  stumbles: 0,
  duckHint: null,
  avatar: loadAvatar(),
  chooseAvatar: avatar => { saveAvatar(avatar); set({ avatar }) },
  shield: false,
  magnetSeconds: 0,
  hudScore: 0,
  hudStars: 0,
  records: loadRecords(),
  lastRun: null,
  soundOn: loadSettings().soundOn,

  pwaInitialized: false,
  needRefresh: false,
  offlineReady: false,
  retryToken: 0,
  checkingUpdate: false,
  updateMessage: null,

  startGame: () => {
    set({ screen: 'playing', hudScore: 0, hudStars: 0, shield: false, magnetSeconds: 0, stumbles: 0, duckHint: null, lastRun: null })
  },

  pauseGame: () => {
    if (get().screen === 'playing') set({ screen: 'paused' })
  },

  pauseIfPlaying: () => {
    if (get().screen === 'playing') set({ screen: 'paused' })
  },

  resumeGame: () => {
    if (get().screen === 'paused') set({ screen: 'playing' })
  },

  goHome: () => {
    set({ screen: 'menu', lastRun: null })
  },

  setHud: (score, stars, shield = false, magnetSeconds = 0, stumbles = 0, duckHint = null) => {
    const state = get()
    if (state.hudScore === score && state.hudStars === stars && shield === state.shield && magnetSeconds === state.magnetSeconds && stumbles === state.stumbles && duckHint === state.duckHint) return
    set({ hudScore: score, hudStars: stars, shield, magnetSeconds, stumbles, duckHint })
  },

  finishRun: (result) => {
    const state = get()
    // One crash should only ever count once, even under StrictMode re-renders.
    if (state.screen !== 'playing') return

    const applied = applyRunToRecords(state.records, {
      score: result.score,
      stars: result.stars,
    })
    saveRecords(applied.records)

    set({
      screen: 'gameover',
      hudScore: result.score,
      hudStars: result.stars,
      records: applied.records,
      lastRun: {
        score: result.score,
        stars: result.stars,
        distance: Math.floor(result.distance),
        duration: result.duration,
        isNewRecord: applied.isNewRecord,
        best: applied.records.bestScore,
        hitKind: result.hitKind ?? null,
      },
    })
  },

  toggleSound: () => {
    const soundOn = !get().soundOn
    saveSettings({ soundOn })
    set({ soundOn })
  },

  initializePwa: () => {
    if (pwaSubscribed) {
      if (!get().pwaInitialized) set({ pwaInitialized: true })
      return
    }
    pwaSubscribed = true
    set({ pwaInitialized: true })
    if (hasPendingPwaUpdate()) set({ needRefresh: true })
    subscribePwa((event) => {
      if (event.type === 'need-refresh') set({ needRefresh: true })
      if (event.type === 'offline-ready') set({ offlineReady: true })
    })
  },

  dismissOfflineReady: () => set({ offlineReady: false }),

  checkForUpdate: async () => {
    if (get().checkingUpdate) return
    set({ checkingUpdate: true, updateMessage: null })

    let result: PwaCheckResult
    try {
      result = await checkForPwaUpdateNow()
    } catch {
      result = {
        status: 'error',
        message: 'No pudimos comprobar la actualización. Inténtalo de nuevo.',
      }
    }

    if (result.status === 'update-available') {
      set((state) => ({
        checkingUpdate: false,
        needRefresh: true,
        retryToken: state.retryToken + 1,
        updateMessage: 'Hay una versión nueva. La aplicaremos en un momento.',
      }))
    } else if (result.status === 'current') {
      set({ checkingUpdate: false, updateMessage: 'Ya tienes la última versión.' })
    } else {
      set({ checkingUpdate: false, updateMessage: result.message })
    }
  },

  dismissUpdateMessage: () => set({ updateMessage: null }),
}))
