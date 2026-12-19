import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_VERSION } from '../../utils/version'
import { applyRunToRecords, DEFAULT_RECORDS } from '../records'
import {
  applyPwaUpdate,
  clearUpdateAttempt,
  hasPendingPwaUpdate,
  subscribePwa,
  updateAlreadyAttempted,
} from './register'

const ATTEMPT_KEY = 'anto-run:update-attempt'

describe('PWA update guard', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    clearUpdateAttempt()
  })

  it('remembers an attempted update for the running app version only', () => {
    expect(updateAlreadyAttempted()).toBe(false)
    applyPwaUpdate()
    expect(window.sessionStorage.getItem(ATTEMPT_KEY)).toBe(APP_VERSION)
    expect(updateAlreadyAttempted()).toBe(true)

    window.sessionStorage.setItem(ATTEMPT_KEY, '0.0.1')
    expect(updateAlreadyAttempted()).toBe(false)
  })

  it('lets the manual update button clear the guard so it can retry', () => {
    applyPwaUpdate()
    expect(updateAlreadyAttempted()).toBe(true)
    clearUpdateAttempt()
    expect(updateAlreadyAttempted()).toBe(false)
    expect(window.sessionStorage.getItem(ATTEMPT_KEY)).toBeNull()
  })

  it('reports no pending update in a non-browser test environment', () => {
    expect(hasPendingPwaUpdate()).toBe(false)
  })

  it('returns an unsubscribe function for PWA listeners', () => {
    const listener = vi.fn()
    const unsubscribe = subscribePwa(listener)
    expect(typeof unsubscribe).toBe('function')
    unsubscribe()
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('applyRunToRecords integration', () => {
  it('keeps the best score across several runs', () => {
    let records = { ...DEFAULT_RECORDS }
    records = applyRunToRecords(records, { score: 40, stars: 2 }).records
    records = applyRunToRecords(records, { score: 75, stars: 5 }).records
    const lower = applyRunToRecords(records, { score: 30, stars: 1 })
    expect(lower.isNewRecord).toBe(false)
    expect(lower.records).toEqual({ bestScore: 75, totalStars: 8, gamesPlayed: 3 })
  })
})
