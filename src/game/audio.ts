import type { SoundCue } from './types'

type AudioContextCtor = typeof AudioContext

/** Major pentatonic steps used for the rising star chime. */
const STAR_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21] as const

const MUSIC_STEP_SECONDS = 0.25

/** One cheerful 32-step melody (four bars in C major pentatonic, upbeat tempo). 0 = rest. */
const MELODY: readonly number[] = [
  523.25, 659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25,
  523.25, 783.99, 880, 1046.5, 1174.7, 1046.5, 880, 783.99,
  587.33, 783.99, 880, 1046.5, 1174.7, 1046.5, 880, 783.99,
  523.25, 659.25, 783.99, 880, 987.8, 880, 783.99, 659.25,
]

/** Bass roots for the four bars: C, A, F, G. */
const BASS_ROOTS: readonly number[] = [130.81, 110, 87.31, 98]

/** Rising arpeggio for heart recovery. */
const HEART_BACK_NOTES: readonly number[] = [523.25, 659.25, 783.99, 1046.5]

/**
 * Tiny synthesised sound engine built on WebAudio, so the game ships without
 * any audio files. Everything is unlocked on the first user gesture.
 */
class GameAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private enabled = true
  private foreground = true
  private unlocked = false
  private musicDesired = false
  private music: AudioBufferSourceNode | null = null
  private melody: AudioBuffer | null = null
  private testTonePlayed = false

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined') return null
    const win = window as Window & { webkitAudioContext?: AudioContextCtor }
    const Ctor = window.AudioContext ?? win.webkitAudioContext
    if (!Ctor) return null
    try {
      const ctx = new Ctor({ latencyHint: 'interactive', sampleRate: 44100 })
      const master = ctx.createGain()
      master.gain.value = this.enabled && this.foreground ? 0.9 : 0
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      console.log('[Audio] Context created, state:', ctx.state, 'gain:', master.gain.value)
      return ctx
    } catch (e) {
      console.error('[Audio] Context creation failed:', e)
      return null
    }
  }

  /** Must be called from a user gesture (tap on "Jugar", key press, etc.). */
  unlock(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    this.unlocked = true
    this.resumeAndPlay(ctx)
  }

  /** Force create context and unlock - call on any user interaction */
  forceUnlock(): void {
    // Already fully unlocked and running - no-op
    if (this.unlocked && this.ctx?.state === 'running') return
    const ctx = this.ensureContext()
    if (!ctx) return
    this.unlocked = true
    this.resumeAndPlay(ctx)
  }

  private resumeAndPlay(ctx: AudioContext): void {
    const doPlay = () => {
      if (this.musicDesired) this.playLoop()
      // Only play test tone ONCE ever
      if (!this.testTonePlayed) {
        this.testTonePlayed = true
        this.playTestTone()
      }
    }

    if (ctx.state === 'suspended') {
      ctx.resume().then(doPlay).catch(() => {
        setTimeout(doPlay, 100)
      })
    } else {
      doPlay()
    }
  }

  private playTestTone(): void {
    if (!this.ctx || !this.master) return
    try {
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.001, this.ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.15, this.ctx.currentTime + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2)
      osc.connect(gain)
      gain.connect(this.master)
      osc.start()
      osc.stop(this.ctx.currentTime + 0.25)
    } catch {
      // Ignore test tone errors
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled && this.foreground ? 0.9 : 0, this.ctx.currentTime, 0.02)
    }
    if (!enabled) this.stopLoop()
    else if (this.musicDesired) this.playLoop()
  }

  setForeground(foreground: boolean): void {
    this.foreground = foreground
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime
      this.master.gain.cancelScheduledValues(now)
      this.master.gain.setValueAtTime(foreground && this.enabled ? 0.9 : 0, now)
    }
    if (!foreground) this.stopLoop()
    else if (this.musicDesired) this.playLoop()
  }

  // -------------------------------------------------------------------- music

  startMusic(): void {
    this.musicDesired = true
    this.playLoop()
  }

  stopMusic(): void {
    this.musicDesired = false
    this.stopLoop()
  }

  private playLoop(): void {
    if (!this.foreground || !this.musicDesired || !this.enabled || !this.unlocked || !this.ctx || !this.master || this.music) return
    // Loop the phrase on the audio thread, independently of frame rate.
    if (!this.melody) {
      const rate = 22050
      const length = Math.round(rate * MUSIC_STEP_SECONDS * MELODY.length)
      this.melody = this.ctx.createBuffer(1, length, rate)
      const samples = this.melody.getChannelData(0)
      for (let i = 0; i < length; i++) {
        const time = i / rate
        const step = Math.floor(time / MUSIC_STEP_SECONDS)
        const note = MELODY[step] ?? 0
        const t = time - step * MUSIC_STEP_SECONDS
        const env = Math.min(1, t * 100) * Math.max(0, 1 - t / (MUSIC_STEP_SECONDS * 0.96)) ** 2
        const bassT = time % (4 * MUSIC_STEP_SECONDS)
        const bass = (BASS_ROOTS[Math.floor(step / 8)] ?? 0) * (step % 8 >= 4 ? 1.5 : 1)
        samples[i] = 0.037 * env * Math.sin(2 * Math.PI * note * t) +
          0.05 * Math.min(1, bassT * 80) * Math.max(0, 1 - bassT / 0.4) ** 2 * Math.sin(2 * Math.PI * bass * bassT)
      }
    }
    this.music = this.ctx.createBufferSource()
    this.music.buffer = this.melody
    this.music.loop = true
    this.music.connect(this.master)
    this.music.start()
  }

  private stopLoop(): void {
    this.music?.stop()
    this.music?.disconnect()
    this.music = null
  }

  // -------------------------------------------------------------------- sfx

  cue(cue: SoundCue, value = 0): void {
    if (!this.foreground || !this.enabled) return
    // Auto-unlock on first sound if needed
    if (!this.unlocked) {
      this.forceUnlock()
      // Still try to play - the unlock will trigger test tone
    }
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime + 0.005

    switch (cue) {
      case 'jump':
        this.tone(330, now, 0.16, 'triangle', 0.09, 760)
        break
      case 'land':
        this.tone(150, now, 0.09, 'sine', 0.07, 80)
        break
      case 'lane':
        this.tone(520, now, 0.055, 'sine', 0.05, 380)
        break
      case 'star': {
        const index = ((value % STAR_STEPS.length) + STAR_STEPS.length) % STAR_STEPS.length
        const semi = STAR_STEPS[index] ?? 0
        const freq = 660 * 2 ** (semi / 12)
        this.tone(freq, now, 0.16, 'triangle', 0.1)
        this.tone(freq * 2, now, 0.09, 'sine', 0.035)
        break
      }
      case 'crash':
        this.tone(240, now, 0.38, 'sawtooth', 0.11, 55)
        this.tone(120, now, 0.3, 'square', 0.05, 45)
        break
      case 'start':
        ;[523.25, 659.25, 783.99].forEach((freq, index) => {
          this.tone(freq, now + index * 0.09, 0.16, 'triangle', 0.09)
        })
        break
      case 'record':
        ;[783.99, 987.77, 1174.66, 1567.98].forEach((freq, index) => {
          this.tone(freq, now + 0.3 + index * 0.11, 0.22, 'triangle', 0.09)
        })
        break
      case 'click':
        this.tone(660, now, 0.05, 'sine', 0.05, 520)
        break
      case 'heartBack':
        HEART_BACK_NOTES.forEach((freq, index) => {
          this.tone(freq, now + index * 0.07, 0.18, 'triangle', 0.08)
        })
        break
      case 'stumble':
        // A sharper, more concerning sound than a normal land
        this.tone(180, now, 0.18, 'sawtooth', 0.1, 60)
        this.tone(100, now, 0.12, 'square', 0.06, 40)
        break
      case 'duck':
        // Quick whoosh/pop for successful duck
        this.tone(420, now, 0.06, 'sine', 0.07, 280)
        break
      case 'shield':
        // Magical/protective chime - rising major triad
        ;[523.25, 659.25, 783.99].forEach((freq, index) => {
          this.tone(freq, now + index * 0.06, 0.2, 'sine', 0.1)
        })
        break
      case 'magnet':
        // Magnetic/attracting sound - descending then rising
        this.tone(880, now, 0.08, 'triangle', 0.09, 440)
        this.tone(660, now + 0.08, 0.12, 'triangle', 0.08, 880)
        break
      case 'doubleStars':
        // Sparkly ascending chime - two notes for "double"
        ;[880, 1108.73].forEach((freq, index) => {
          this.tone(freq, now + index * 0.08, 0.18, 'sine', 0.1)
          this.tone(freq * 2, now + index * 0.08, 0.1, 'triangle', 0.04)
        })
        break
      case 'slowMo':
        // Deep descending whoosh - time slowing down
        this.tone(330, now, 0.25, 'sine', 0.12, 110)
        this.tone(220, now + 0.1, 0.3, 'triangle', 0.08, 80)
        break
      case 'ghost':
        // Ethereal shimmer - phase shift sound
        this.tone(1318.51, now, 0.15, 'sine', 0.1, 1760)
        this.tone(1567.98, now + 0.05, 0.15, 'triangle', 0.07, 2093)
        break
      case 'wing':
        // Majestic upward soar - wing unfolding
        ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
          this.tone(freq, now + index * 0.06, 0.22, 'sine', 0.09)
        })
        break
    }
  }

  private tone(
    freq: number,
    start: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    endFreq?: number,
  ): void {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    try {
      const osc = ctx.createOscillator()
      const envelope = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, start)
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration)
      }
      envelope.gain.setValueAtTime(0.0001, start)
      envelope.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, duration * 0.25))
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      osc.connect(envelope)
      envelope.connect(master)
      osc.start(start)
      osc.stop(start + duration + 0.04)
    } catch {
      // Audio failures must never break gameplay.
    }
  }
}

export const gameAudio = new GameAudio()
