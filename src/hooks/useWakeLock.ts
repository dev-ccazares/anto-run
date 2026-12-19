import { useEffect } from 'react'

interface WakeLockSentinelLike {
  released: boolean
  release: () => Promise<void>
  addEventListener: (type: 'release', listener: () => void) => void
}

interface WakeLockNavigator {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>
  }
}

/**
 * Keeps the screen awake while a run is in progress. Browsers without Wake
 * Lock support simply continue without it.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const wakeLock = (navigator as Navigator & WakeLockNavigator).wakeLock
    if (!wakeLock) return

    let sentinel: WakeLockSentinelLike | null = null
    let disposed = false

    const release = () => {
      const current = sentinel
      sentinel = null
      if (current && !current.released) {
        void current.release().catch(() => undefined)
      }
    }

    const request = async () => {
      if (disposed || !active) return
      if (document.visibilityState !== 'visible') return
      if (sentinel && !sentinel.released) return
      try {
        const next = await wakeLock.request('screen')
        if (disposed || !active) {
          void next.release().catch(() => undefined)
          return
        }
        sentinel = next
        next.addEventListener('release', () => {
          if (sentinel === next) sentinel = null
        })
      } catch {
        // Not supported, denied or battery saver mode.
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void request()
      else release()
    }

    void request()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibility)
      release()
    }
  }, [active])
}
