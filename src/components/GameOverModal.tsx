import { Home, RotateCcw, Sparkles, Star, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { gameAudio } from '../game/audio'
import type { ObstacleKind } from '../game/types'
import { useGameStore } from '../stores/gameStore'
import { formatNumber } from '../utils/format'

const CRASH_LINES: Record<ObstacleKind, string> = {
  banner: '¡Agáchate al pasar bajo la barra con flechas!',
  bus: '¡Busca el bus que tiene rampa!',
  rampBus: '¡Entra por el principio de la rampa!',
  puddle: '¡Casi saltas el charco!',
  cone: '¡Ese cono te sorprendió!',
  bench: '¡Cuidado con el banco!',
  planter: '¡Esa maceta no se salta!',
  balloon: '¡El globo se te escapó!',
  snackCart: '¡El carrito de helados te bloqueó el paso!',
  aggroBus: '¡El bus loco te persiguió con sus luces!',
}

export function GameOverModal() {
  const lastRun = useGameStore((state) => state.lastRun)
  const startGame = useGameStore((state) => state.startGame)
  const goHome = useGameStore((state) => state.goHome)

  const [showResult, setShowResult] = useState(false)
  useEffect(() => {
    // Leave the catch visible for a beat before putting the results over it.
    const timer = window.setTimeout(() => setShowResult(true), 480)
    return () => window.clearTimeout(timer)
  }, [])
  if (!lastRun || !showResult) return null

  const title =
    lastRun.score >= 300 ? '¡Increíble!' : lastRun.score >= 100 ? '¡Muy bien!' : '¡Buen intento!'
  const line =
    (lastRun.hitKind && CRASH_LINES[lastRun.hitKind]) || '¡La próxima te sale mejor!'

  const replay = () => {
    gameAudio.unlock()
    gameAudio.cue('click')
    startGame()
  }

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-ink/40 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="gameover-card animate-fade-up max-h-full w-full max-w-sm overflow-y-auto rounded-[2rem] border-2 border-white bg-cream p-6 text-center shadow-2xl">
        {lastRun.isNewRecord && (
          <p className="gameover-badge animate-pop mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full bg-butter px-3.5 py-1.5 text-sm font-black text-berry shadow-sm">
            <Sparkles className="size-4" aria-hidden="true" />
            ¡Nuevo récord!
          </p>
        )}

        <h2 id="gameover-title" className="gameover-title text-3xl font-black text-berry">
          ¡Te atrapó el guardaparques!
        </h2>
        <p className="gameover-line mt-1 text-sm font-bold text-ink-soft">{title} {line}</p>

        <p className="gameover-label mt-4 text-[0.65rem] font-black uppercase tracking-[0.2em] text-ink-soft">
          Puntos
        </p>
        <p className="gameover-score tabular-nums text-6xl font-black leading-none text-berry">
          {formatNumber(lastRun.score)}
        </p>

        <div className="gameover-chips mt-4 flex justify-center gap-2 text-sm font-black">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-ink shadow-sm">
            <Star className="size-4 fill-sun text-sun" aria-hidden="true" />
            {lastRun.stars} {lastRun.stars === 1 ? 'estrella' : 'estrellas'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-ink shadow-sm">
            {formatNumber(lastRun.distance)} m
          </span>
        </div>

        <p className="gameover-record mt-3 inline-flex items-center gap-1.5 text-sm font-black text-ink-soft">
          <Trophy className="size-4 text-sun" aria-hidden="true" />
          Récord: <span className="tabular-nums text-berry">{formatNumber(lastRun.best)}</span>
        </p>

        <button
          type="button"
          autoFocus
          onClick={replay}
          className="gameover-primary mt-5 inline-flex min-h-[3.75rem] w-full items-center justify-center gap-2.5 rounded-3xl border-[3px] border-white bg-berry px-5 text-2xl font-black text-white shadow-[0_6px_0_#7e2355,0_12px_22px_rgba(163,50,112,0.26)] transition active:translate-y-[4px] active:shadow-[0_2px_0_#7e2355]"
        >
          <RotateCcw className="size-7" aria-hidden="true" />
          Otra vez
        </button>

        <button
          type="button"
          onClick={() => {
            gameAudio.cue('click')
            goHome()
          }}
          className="gameover-secondary mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-white/85 px-4 text-base font-black text-berry shadow-sm transition active:scale-[0.98]"
        >
          <Home className="size-5" aria-hidden="true" />
          Volver al inicio
        </button>
      </div>
    </div>
  )
}
