import { ArrowDown, Heart, Magnet, Pause, Shield, Star } from 'lucide-react'
import { GAME } from '../game/constants'
import { gameAudio } from '../game/audio'
import { useGameStore } from '../stores/gameStore'
import { formatNumber } from '../utils/format'

export function Hud() {
  const score = useGameStore((state) => state.hudScore)
  const stars = useGameStore((state) => state.hudStars)
  const stumbles = useGameStore(s => s.stumbles)
  const duckHint = useGameStore(s => s.duckHint)
  const shield = useGameStore(s => s.shield)
  const magnet = useGameStore(s => s.magnetSeconds)
  const screen = useGameStore((state) => state.screen)
  const pauseGame = useGameStore((state) => state.pauseGame)

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 pt-[max(0.75rem,env(safe-area-inset-top))] pl-[max(0.9rem,env(safe-area-inset-left))] pr-[max(0.9rem,env(safe-area-inset-right))]">
      <div className="rounded-[1.4rem] border-2 border-white/85 bg-white/80 px-4 py-2 shadow-[0_8px_22px_rgba(87,54,78,0.16)] backdrop-blur-md">
        <p className="text-[0.65rem] font-black uppercase tracking-[0.2em] text-ink-soft">
          Puntos
        </p>
        <p className="tabular-nums text-3xl font-black leading-none text-berry sm:text-4xl">
          {formatNumber(score)}
        </p>
        <div className="mt-1 flex gap-1 text-berry" role="img" aria-label={`${GAME.maxStumbles - stumbles} oportunidades restantes`}>
          {Array.from({ length: GAME.maxStumbles }, (_, i) =>
            <Heart key={i} size={15} fill={i < GAME.maxStumbles - stumbles ? 'currentColor' : 'none'} aria-hidden="true"/>)}
        </div>
        {shield && <span className="flex items-center gap-1 text-xs text-ink"><Shield size={14}/> Escudo</span>}
        {magnet > 0 && <span className="flex items-center gap-1 text-xs text-berry"><Magnet size={14}/> Imán · {magnet} s</span>}
      </div>

      {duckHint && screen === 'playing' && (
        <div role="status" className="absolute left-1/2 top-[max(5rem,env(safe-area-inset-top))] flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border-2 border-white bg-ink px-4 py-2 font-black text-white shadow-md">
          <ArrowDown size={20} aria-hidden="true"/>{duckHint === 'now' ? '¡Agáchate!' : 'Se acerca una barra baja'}
        </div>
      )}
      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-1.5 rounded-full border-2 border-white/85 bg-white/80 py-2 pl-3 pr-3.5 shadow-[0_8px_22px_rgba(87,54,78,0.16)] backdrop-blur-md"
          aria-label={`${stars} estrellas recogidas`}
        >
          <Star className="size-5 fill-sun text-sun sm:size-6" aria-hidden="true" />
          <span className="tabular-nums text-xl font-black text-ink sm:text-2xl">
            {stars}
          </span>
        </div>

        {screen === 'playing' && (
          <button
            type="button"
            aria-label="Pausar"
            onClick={() => {
              gameAudio.cue('click')
              pauseGame()
            }}
            className="pointer-events-auto grid size-12 place-items-center rounded-full border-2 border-white/85 bg-white/85 text-berry shadow-[0_8px_22px_rgba(87,54,78,0.16)] backdrop-blur-md transition active:scale-95 sm:size-14"
          >
            <Pause className="size-5 fill-berry sm:size-6" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
