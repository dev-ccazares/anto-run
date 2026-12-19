import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_RECORDS,
  applyRunToRecords,
  loadRecords,
  loadSettings,
  parseRecords,
  saveRecords,
  saveSettings,
} from './records'

describe('applyRunToRecords', () => {
  it('sets a new record when the score beats the best', () => {
    const result = applyRunToRecords({ ...DEFAULT_RECORDS, bestScore: 120 }, { score: 200, stars: 4 })
    expect(result.isNewRecord).toBe(true)
    expect(result.records).toEqual({ bestScore: 200, totalStars: 4, gamesPlayed: 1 })
  })

  it('keeps the best score when the run is lower or equal', () => {
    const lower = applyRunToRecords({ bestScore: 120, totalStars: 10, gamesPlayed: 3 }, { score: 80, stars: 2 })
    expect(lower.isNewRecord).toBe(false)
    expect(lower.records).toEqual({ bestScore: 120, totalStars: 12, gamesPlayed: 4 })

    const tied = applyRunToRecords({ bestScore: 120, totalStars: 0, gamesPlayed: 0 }, { score: 120, stars: 0 })
    expect(tied.isNewRecord).toBe(false)
    expect(tied.records.bestScore).toBe(120)
  })

  it('never flags a zero-point run as a record and does not mutate its input', () => {
    const records = { ...DEFAULT_RECORDS }
    const zero = applyRunToRecords(records, { score: 0, stars: 0 })
    expect(zero.isNewRecord).toBe(false)
    expect(records).toEqual(DEFAULT_RECORDS)
    expect(zero.records.gamesPlayed).toBe(1)
  })

  it('sanitises invalid numbers from a finished run', () => {
    const result = applyRunToRecords(DEFAULT_RECORDS, {
      score: Number.NaN,
      stars: -5,
    })
    expect(result.records).toEqual({ bestScore: 0, totalStars: 0, gamesPlayed: 1 })
    expect(result.isNewRecord).toBe(false)
  })
})

describe('parseRecords', () => {
  it('falls back to defaults for missing or broken data', () => {
    expect(parseRecords(null)).toEqual(DEFAULT_RECORDS)
    expect(parseRecords('nope')).toEqual(DEFAULT_RECORDS)
    expect(parseRecords({})).toEqual(DEFAULT_RECORDS)
  })

  it('keeps valid values and floors/clamps the rest', () => {
    expect(parseRecords({ bestScore: 321.9, totalStars: -4, gamesPlayed: '7' })).toEqual({
      bestScore: 321,
      totalStars: 0,
      gamesPlayed: 0,
    })
    expect(parseRecords({ bestScore: Number.POSITIVE_INFINITY, totalStars: 12, gamesPlayed: 5 })).toEqual({
      bestScore: 0,
      totalStars: 12,
      gamesPlayed: 5,
    })
  })
})

describe('local persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('round-trips records through localStorage', () => {
    const records = { bestScore: 450, totalStars: 33, gamesPlayed: 9 }
    saveRecords(records)
    expect(loadRecords()).toEqual(records)
  })

  it('round-trips settings and defaults sound to on', () => {
    expect(loadSettings()).toEqual({ soundOn: true })
    saveSettings({ soundOn: false })
    expect(loadSettings()).toEqual({ soundOn: false })
  })

  it('ignores corrupted JSON instead of throwing', () => {
    window.localStorage.setItem('anto-run:records', '{bad json')
    window.localStorage.setItem('anto-run:settings', 'null')
    expect(loadRecords()).toEqual(DEFAULT_RECORDS)
    expect(loadSettings()).toEqual({ soundOn: true })
  })
})
