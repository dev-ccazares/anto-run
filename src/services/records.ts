import type { Avatar } from '../game/types'

export function loadAvatar(): Avatar {
  return readJson('anto-run:avatar') === 'boy' ? 'boy' : 'girl'
}

export function saveAvatar(avatar: Avatar): void {
  writeJson('anto-run:avatar', avatar)
}

export interface Records {
  bestScore: number
  totalStars: number
  gamesPlayed: number
}

export interface Settings {
  soundOn: boolean
}

export const DEFAULT_RECORDS: Records = {
  bestScore: 0,
  totalStars: 0,
  gamesPlayed: 0,
}

export const DEFAULT_SETTINGS: Settings = { soundOn: true }

const RECORDS_KEY = 'anto-run:records'
const SETTINGS_KEY = 'anto-run:settings'

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or full storage: the game still works during this session.
  }
}

function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0
}

export function parseRecords(value: unknown): Records {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_RECORDS }
  const data = value as Partial<Record<keyof Records, unknown>>
  return {
    bestScore: nonNegativeInt(data.bestScore),
    totalStars: nonNegativeInt(data.totalStars),
    gamesPlayed: nonNegativeInt(data.gamesPlayed),
  }
}

export function loadRecords(): Records {
  return parseRecords(readJson(RECORDS_KEY))
}

export function saveRecords(records: Records): void {
  writeJson(RECORDS_KEY, records)
}

export function loadSettings(): Settings {
  const raw = readJson(SETTINGS_KEY)
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_SETTINGS }
  const soundOn = (raw as { soundOn?: unknown }).soundOn
  return { soundOn: typeof soundOn === 'boolean' ? soundOn : DEFAULT_SETTINGS.soundOn }
}

export function saveSettings(settings: Settings): void {
  writeJson(SETTINGS_KEY, settings)
}

export interface RunOutcome {
  score: number
  stars: number
}

export interface AppliedRun {
  records: Records
  isNewRecord: boolean
}

/** Pure helper: folds a finished run into the stored records. */
export function applyRunToRecords(records: Records, run: RunOutcome): AppliedRun {
  const score = nonNegativeInt(run.score)
  const stars = nonNegativeInt(run.stars)
  const isNewRecord = score > records.bestScore && score > 0
  return {
    records: {
      bestScore: Math.max(records.bestScore, score),
      totalStars: records.totalStars + stars,
      gamesPlayed: records.gamesPlayed + 1,
    },
    isNewRecord,
  }
}
