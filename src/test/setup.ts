/**
 * Minimal browser globals for Node-based unit tests. The real app always runs
 * in a browser; this covers localStorage/sessionStorage and the handful of
 * window properties touched by the store and the PWA helpers.
 */
class MemoryStorage implements Storage {
  private readonly data = new Map<string, string>()

  get length(): number {
    return this.data.size
  }

  clear(): void {
    this.data.clear()
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.data.delete(key)
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value))
  }
}

const localStorage = new MemoryStorage()
const sessionStorage = new MemoryStorage()

Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: {
    localStorage,
    sessionStorage,
    location: {
      href: 'https://antorun.test/',
      search: '',
      pathname: '/',
      hash: '',
      reload: () => undefined,
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    setTimeout: (handler: () => void, timeout?: number) => setTimeout(handler, timeout),
    clearTimeout: (id: number) => clearTimeout(id),
  },
})

export { localStorage, sessionStorage }
