import { Home, Play, Volume2, VolumeX } from 'lucide-react'
import { gameAudio } from '../game/audio'
import { useGameStore } from '../stores/gameStore'
import { formatNumber } from '../utils/format'

export function PauseModal() {
  const resumeGame = useGameStore((state) => state.resumeGame)
  const goHome = useGameStore((state) => state.goHome)
  const toggleSound = useGameStore((state) => state.toggleSound)
  const soundOn = useGameStore((state) => state.soundOn)
  const score = useGameStore((state) => state.hudScore)

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="pause-card animate-fade-up max-h-full w-full max-w-sm overflow-y-auto rounded-[2rem] border-2 border-white bg-cream p-6 text-center shadow-2xl">
        <p className="pause-kicker text-xs font-black uppercase tracking-[0.2em] text-ink-soft">
          Llevas {formatNumber(score)} puntos
        </p>
        <h2 id="pause-title" className="pause-title mt-1 text-4xl font-black text-berry">
          Pausa
        </h2>
        <p className="pause-copy mt-2 text-sm font-bold text-ink-soft">
          Respira… ¡y sigue corriendo cuando quieras!
        </p>

        <button
          type="button"
          autoFocus
          onClick={() => {
            gameAudio.cue('click')
            resumeGame()
          }}
          className="pause-primary mt-5 inline-flex min-h-[3.75rem] w-full items-center justify-center gap-2.5 rounded-3xl border-[3px] border-white bg-berry px-5 text-2xl font-black text-white shadow-[0_6px_0_#7e2355,0_12px_22px_rgba(163,50,112,0.26)] transition active:translate-y-[4px] active:shadow-[0_2px_0_#7e2355]"
        >
          <Play className="size-7 fill-white" aria-hidden="true" />
          Seguir
        </button>

        <div className="pause-row mt-3 flex gap-2">
          <button
            type="button"
            aria-pressed={soundOn}
            onClick={() => {
              gameAudio.unlock()
              toggleSound()
            }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-white bg-white/85 px-3 text-sm font-black text-berry shadow-sm transition active:scale-[0.98]"
          >
            {soundOn ? (
              <Volume2 className="size-5" aria-hidden="true" />
            ) : (
              <VolumeX className="size-5" aria-hidden="true" />
            )}
            Sonido: {soundOn ? 'sí' : 'no'}
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.cue('click')
              goHome()
            }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-white bg-white/85 px-3 text-sm font-black text-berry shadow-sm transition active:scale-[0.98]"
          >
            <Home className="size-5" aria-hidden="true" />
            Inicio
          </button>
        </div>
      </div>
    </div>
  )
}
