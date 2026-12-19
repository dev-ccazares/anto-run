import type { SoundCue } from './types'

type AudioContextCtor = typeof AudioContext

/** Major pentatonic steps used for the rising star chime. */
const STAR_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21] as const

const MUSIC_STEP_SECONDS = 0.21
const MUSIC_LOOKAHEAD_SECONDS = 0.24

/** One cheerful 32-step melody (four bars in C major pentatonic). 0 = rest. */
const MELODY: readonly number[] = [
  523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 0,
  587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33, 0,
  523.25, 659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25,
  587.33, 659.25, 587.33, 523.25, 440, 523.25, 659.25, 783.99,
]

/** Bass roots for the four bars: C, A, F, G. */
const BASS_ROOTS: readonly number[] = [130.81, 110, 87.31, 98]

/**
 * Tiny synthesised sound engine built on WebAudio, so the game ships without
 * any audio files. Everything is unlocked on the first user gesture.
 */
class GameAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private enabled = true
  private unlocked = false
  private musicDesired = false
  private musicTimer: number | null = null
  private musicNextTime = 0
  private musicStep = 0

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined') return null
    const win = window as Window & { webkitAudioContext?: AudioContextCtor }
    const Ctor = window.AudioContext ?? win.webkitAudioContext
    if (!Ctor) return null
    try {
      const ctx = new Ctor()
      const master = ctx.createGain()
      master.gain.value = this.enabled ? 0.9 : 0
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      return ctx
    } catch {
      return null
    }
  }

  /** Must be called from a user gesture (tap on "Jugar", key press, etc.). */
  unlock(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    this.unlocked = true
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }
    if (this.musicDesired) this.ensureMusicTimer()
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.9 : 0, this.ctx.currentTime, 0.02)
    }
    if (!enabled) this.clearMusicTimer()
    else if (this.musicDesired) this.ensureMusicTimer()
  }

  // -------------------------------------------------------------------- music

  startMusic(): void {
    this.musicDesired = true
    this.ensureMusicTimer()
  }

  stopMusic(): void {
    this.musicDesired = false
    this.clearMusicTimer()
  }

  private ensureMusicTimer(): void {
    if (!this.musicDesired || !this.enabled || !this.unlocked || !this.ctx) return
    if (this.musicTimer !== null) return
    this.musicNextTime = this.ctx.currentTime + 0.08
    this.musicStep = 0
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 80)
    this.scheduleMusic()
  }

  private clearMusicTimer(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer)
      this.musicTimer = null
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx
    if (!ctx || !this.enabled || !this.musicDesired) return
    if (ctx.state !== 'running') return

    if (this.musicNextTime < ctx.currentTime - 0.5) {
      // The tab was asleep or suspended; restart the loop from now.
      this.musicNextTime = ctx.currentTime + 0.06
    }

    while (this.musicNextTime < ctx.currentTime + MUSIC_LOOKAHEAD_SECONDS) {
      const step = this.musicStep % MELODY.length
      const note = MELODY[step] ?? 0
      if (note > 0) {
        this.tone(note, this.musicNextTime, MUSIC_STEP_SECONDS * 0.92, 'triangle', 0.032)
      }
      if (step % 4 === 0) {
        const bar = Math.floor(step / 8) % BASS_ROOTS.length
        const root = BASS_ROOTS[bar] ?? 130.81
        const fifth = step % 8 === 4
        this.tone(fifth ? root * 1.5 : root, this.musicNextTime, MUSIC_STEP_SECONDS * 1.6, 'sine', 0.05)
      }
      this.musicNextTime += MUSIC_STEP_SECONDS
      this.musicStep = (this.musicStep + 1) % MELODY.length
    }
  }

  // -------------------------------------------------------------------- sfx

  cue(cue: SoundCue, value = 0): void {
    if (!this.enabled || !this.unlocked) return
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
