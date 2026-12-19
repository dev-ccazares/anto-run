import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleHelp,
  Info,
  MousePointerClick,
  Play,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { gameAudio } from '../game/audio'
import { useGameStore } from '../stores/gameStore'
import { formatNumber } from '../utils/format'
import { APP_VERSION } from '../utils/version'

export function HomeScreen() {
  const records = useGameStore((state) => state.records)
  const soundOn = useGameStore((state) => state.soundOn)
  const toggleSound = useGameStore((state) => state.toggleSound)
  const startGame = useGameStore((state) => state.startGame)
  const checkForUpdate = useGameStore((state) => state.checkForUpdate)
  const checkingUpdate = useGameStore((state) => state.checkingUpdate)
  const [showHowTo, setShowHowTo] = useState(false)
  const [showTapToStart, setShowTapToStart] = useState(false)
  const avatar = useGameStore(s => s.avatar)
  const chooseAvatar = useGameStore(s => s.chooseAvatar)

  const handlePlay = () => {
    gameAudio.unlock()
    gameAudio.cue('click')
    startGame()
  }

  // Show tap-to-start overlay if audio not unlocked yet
  useEffect(() => {
    const checkAudio = () => {
      // Check if we've already unlocked in this session
      const unlocked = sessionStorage.getItem('anto-run:audio-unlocked')
      if (!unlocked) {
        setShowTapToStart(true)
      }
    }
    checkAudio()
  }, [])

  const handleTapToStart = () => {
    gameAudio.forceUnlock()
    gameAudio.cue('click')
    sessionStorage.setItem('anto-run:audio-unlocked', '1')
    setShowTapToStart(false)
    // Small delay to let audio unlock, then start
    setTimeout(() => startGame(), 150)
  }

  return (
    <section className="home-screen absolute inset-0 z-20 flex flex-col" aria-label="Anto Run">
      <header className="home-header relative flex flex-col items-center gap-2 pt-[max(0.9rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] text-center">
        <button
          type="button"
          aria-label="Buscar actualización"
          disabled={checkingUpdate}
          onClick={() => {
            gameAudio.cue('click')
            void checkForUpdate()
          }}
          className="pointer-events-auto absolute right-[max(0.9rem,env(safe-area-inset-right))] top-[max(0.8rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full border-2 border-white/85 bg-white/75 text-berry shadow-[0_4px_14px_rgba(87,54,78,0.14)] backdrop-blur-md transition active:scale-95 disabled:opacity-60"
        >
          <RefreshCw
            className={`size-5 ${checkingUpdate ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="text-[0.55rem] leading-none">{APP_VERSION}</span>
        </button>

        <p className="home-kicker inline-flex items-center gap-1.5 rounded-full border-2 border-white/85 bg-white/75 px-3.5 py-1 text-[0.7rem] font-black uppercase tracking-[0.18em] text-berry shadow-sm backdrop-blur-md">
          <Sparkles className="size-3.5" aria-hidden="true" />
          Carrera por el parque
        </p>
        <h1 className="home-title text-balance text-[clamp(2.25rem,12vw,2.85rem)] font-black leading-[0.95] tracking-tight text-berry [text-shadow:0_3px_0_#fff,0_8px_18px_rgba(87,54,78,0.18)] sm:text-6xl">
          Anto Run
        </h1>
      </header>

      {/* Open window so the runner in attract mode stays visible. */}
      <div className="home-window min-h-0 flex-1" aria-hidden="true" />

      <div className="home-panel-wrap flex justify-center px-[max(0.9rem,env(safe-area-inset-left))] pb-[max(0.8rem,env(safe-area-inset-bottom))]">
        <div className="home-panel w-full max-w-md rounded-[2rem] border-2 border-white bg-cream/92 p-4 shadow-[0_-8px_36px_rgba(87,54,78,0.16)] backdrop-blur-md sm:max-w-lg sm:p-5">
          <div role="group" aria-label="Elige tu personaje" className="mb-2 flex shrink-0 items-center justify-center gap-1 rounded-2xl bg-white/70 p-1 landscape:mb-0">
            {(['girl', 'boy'] as const).map(a => <button key={a} type="button" aria-pressed={a === avatar}
              className={`min-h-11 rounded-xl px-3 text-sm font-black ${a === avatar ? 'bg-berry text-white' : 'text-berry'}`}
              onClick={() => chooseAvatar(a)}>{a === 'girl' ? 'Niña' : 'Niño'}</button>)}
          </div>
          <div className="home-actions flex items-stretch gap-2">
            <button
              type="button"
              autoFocus
              onClick={handlePlay}
              className="play-btn inline-flex min-h-[4.25rem] flex-1 items-center justify-center gap-2.5 rounded-3xl border-[3px] border-white bg-berry px-5 text-2xl font-black text-white shadow-[0_6px_0_#7e2355,0_14px_24px_rgba(163,50,112,0.28)] transition active:translate-y-[4px] active:shadow-[0_2px_0_#7e2355] sm:text-3xl"
            >
              <Play className="size-7 shrink-0 fill-white sm:size-8" aria-hidden="true" />
              ¡A correr!
            </button>

            <button
              type="button"
              aria-label={soundOn ? 'Sonido encendido. Pulsa para apagarlo' : 'Sonido apagado. Pulsa para encenderlo'}
              aria-pressed={soundOn}
              onClick={() => {
                gameAudio.unlock()
                toggleSound()
                gameAudio.cue('click')
              }}
              className="grid min-h-[3.25rem] w-13 shrink-0 place-items-center self-center rounded-2xl border-2 border-white bg-white/90 text-berry shadow-[0_4px_0_rgba(243,182,209,0.9)] transition active:translate-y-[2px] active:shadow-none"
            >
              {soundOn ? (
                <Volume2 className="size-6" aria-hidden="true" />
              ) : (
                <VolumeX className="size-6" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              aria-label="Cómo se juega"
              onClick={() => {
                gameAudio.cue('click')
                setShowHowTo(true)
              }}
              className="grid min-h-[3.25rem] w-13 shrink-0 place-items-center self-center rounded-2xl border-2 border-white bg-white/90 text-berry shadow-[0_4px_0_rgba(243,182,209,0.9)] transition active:translate-y-[2px] active:shadow-none"
            >
              <CircleHelp className="size-6" aria-hidden="true" />
            </button>
          </div>

          <div className="home-stats mt-3 flex flex-wrap items-center justify-center gap-2 text-sm font-black">
            <span className="stat-chip inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-ink shadow-sm">
              <Trophy className="size-4 text-sun" aria-hidden="true" />
              Récord
              <span className="tabular-nums text-berry">{formatNumber(records.bestScore)}</span>
            </span>
            <span className="stat-chip inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-ink shadow-sm">
              <Star className="size-4 fill-sun text-sun" aria-hidden="true" />
              Estrellas
              <span className="tabular-nums text-berry">{formatNumber(records.totalStars)}</span>
            </span>
          </div>
        </div>
      </div>

      {showHowTo && <HowToModal onClose={() => setShowHowTo(false)} />}

      {showTapToStart && (
        <div
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-cream/98 px-4"
          onClick={handleTapToStart}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleTapToStart() }}
          tabIndex={0}
          role="button"
          aria-label="Toca para activar sonido y empezar"
        >
          <div className="animate-float grid size-28 place-items-center rounded-[2rem] border-4 border-white bg-berry text-white shadow-[0_10px_0_#7e2355,0_0_40px_rgba(244,142,170,0.4)]">
            <MousePointerClick className="size-14" aria-hidden="true" />
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-berry mb-2">¡Toca para empezar!</p>
            <p className="text-sm font-bold text-ink-soft">Activa el sonido y comienza la carrera</p>
          </div>
          <div className="h-2 w-48 overflow-hidden rounded-full bg-white/50">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-berry" />
          </div>
        </div>
      )}
    </section>
  )
}

function HowToModal({ onClose }: { onClose: () => void }) {
  const checkForUpdate = useGameStore(s => s.checkForUpdate)
  const checking = useGameStore(s => s.checkingUpdate)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-ink/35 px-4 py-6 backdrop-blur-sm"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="howto-title"
        className="animate-fade-up max-h-full w-full max-w-sm overflow-y-auto rounded-[2rem] border-2 border-white bg-cream p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="howto-title" className="text-2xl font-black text-berry">
            Cómo se juega
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-white bg-white/90 text-ink shadow-sm transition active:scale-95"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-4 space-y-2.5 text-sm font-bold leading-snug text-ink">
          <li className="flex items-center gap-3 rounded-2xl bg-white/80 p-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blush-soft text-berry">
              <span className="flex">
                <ArrowLeft className="size-5" aria-hidden="true" />
                <ArrowRight className="size-5" aria-hidden="true" />
              </span>
            </span>
            <span>Desliza a los lados para cambiar de carril. Tienes tres corazones: al tercer tropiezo te alcanza el guardaparques.</span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-white/80 p-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-lilac text-berry">
              <ArrowUp className="size-6" aria-hidden="true" />
            </span>
            <span>
              Desliza hacia arriba para saltar. ¿Ves la barra con flechas hacia abajo? Cuando diga «¡Agáchate!», desliza hacia abajo para pasar por debajo.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-white/80 p-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-butter text-berry">
              <Star className="size-6 fill-sun text-sun" aria-hidden="true" />
            </span>
            <span>Cada estrella suma 10 puntos. El imán recoge estrellas de todos los carriles durante 8 segundos. El escudo te salva de un golpe.</span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-white/80 p-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blush-soft text-berry">
              <Info className="size-6" aria-hidden="true" />
            </span>
            <span>Esquiva bancos, macetas y buses. ¡Las rampas naranjas te llevan a las estrellas del techo!</span>
          </li>
        </ul>

        <p className="mt-3 text-center text-xs font-bold text-ink-soft">
          Con teclado: flechas o W A S D. Abajo para agacharte. Pausa con Esc.
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-blush pt-2 text-xs text-ink-soft">
          <span>Versión {APP_VERSION}</span>
          <button type="button" disabled={checking} onClick={() => { onClose(); void checkForUpdate() }}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white px-3 text-berry">
            <RefreshCw size={15}/>Buscar actualizaciones
          </button>
        </div>

        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="mt-4 min-h-13 w-full rounded-2xl border-2 border-white bg-berry px-4 text-lg font-black text-white shadow-[0_5px_0_#7e2355] transition active:translate-y-[3px] active:shadow-none"
        >
          ¡Entendido!
        </button>
      </div>
    </div>
  )
}
