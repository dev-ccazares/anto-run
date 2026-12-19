import type { PointerEvent as ReactPointerEvent } from 'react'
import { useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hand } from 'lucide-react'
import { sendGameAction } from '../game/input'
import type { GameAction } from '../game/types'

function press(action: GameAction) {
  return (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    sendGameAction(action)
  }
}

export function ControlPad() {
  const [buttons, setButtons] = useState(false)
  return (
    <>
      <div className="swipe-guide pointer-events-none absolute inset-x-0 bottom-[max(0.6rem,env(safe-area-inset-bottom))] z-30 mx-auto w-fit max-w-full items-center gap-2 rounded-2xl bg-cream/95 px-3 text-xs text-ink shadow-md">
        <Hand size={20} aria-hidden="true"/>
        <div>
          <p>Desliza el dedo</p>
          <div className="flex flex-wrap gap-x-2 text-[0.68rem]">
            <span className="inline-flex items-center"><ArrowLeft size={12}/><ArrowRight size={12}/> Carril</span>
            <span className="inline-flex items-center"><ArrowUp size={12}/> Salta</span>
            <span className="inline-flex items-center"><ArrowDown size={12}/> Agáchate</span>
          </div>
        </div>
        <button className="pointer-events-auto min-h-11 text-berry underline" aria-pressed={buttons}
          onClick={() => setButtons(!buttons)}>{buttons ? 'Ocultar botones' : 'Ver botones'}</button>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-36 bg-gradient-to-t from-cream/85 via-cream/35 to-transparent"
      />
      <div data-buttons={buttons} className="control-buttons pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-center gap-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:gap-6">
        <button
          type="button"
          aria-label="Cambiar al carril izquierdo"
          className="pad-btn pointer-events-auto grid size-[4.5rem] touch-none select-none place-items-center rounded-full border-[3px] border-white bg-white/88 text-berry shadow-[0_6px_0_rgba(163,50,112,0.26),0_12px_26px_rgba(87,54,78,0.22)] backdrop-blur-md transition active:translate-y-[3px] active:shadow-[0_2px_0_rgba(163,50,112,0.26)] sm:size-20"
          onPointerDown={press('left')}
          onContextMenu={(event) => event.preventDefault()}
        >
          <ArrowLeft className="size-8 stroke-[3] sm:size-9" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Saltar"
          className="pad-btn-jump pointer-events-auto flex size-[5.4rem] touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-[3px] border-white bg-berry text-white shadow-[0_6px_0_#7e2355,0_14px_28px_rgba(163,50,112,0.32)] backdrop-blur-md transition active:translate-y-[3px] active:shadow-[0_2px_0_#7e2355] sm:size-24"
          onPointerDown={press('jump')}
          onContextMenu={(event) => event.preventDefault()}
        >
          <ArrowUp className="size-8 stroke-[3.2] sm:size-9" aria-hidden="true" />
          <span className="text-[0.62rem] font-black uppercase tracking-[0.16em]">
            Salta
          </span>
        </button>
        <button type="button" aria-label="Agacharse" onPointerDown={press('down')}
          className="pad-btn pointer-events-auto grid size-[4.5rem] place-content-center justify-items-center rounded-full border-[3px] border-white bg-mint text-ink shadow-md">
          <ArrowDown aria-hidden="true"/><span className="text-xs">Agacha</span>
        </button>

        <button
          type="button"
          aria-label="Cambiar al carril derecho"
          className="pad-btn pointer-events-auto grid size-[4.5rem] touch-none select-none place-items-center rounded-full border-[3px] border-white bg-white/88 text-berry shadow-[0_6px_0_rgba(163,50,112,0.26),0_12px_26px_rgba(87,54,78,0.22)] backdrop-blur-md transition active:translate-y-[3px] active:shadow-[0_2px_0_rgba(163,50,112,0.26)] sm:size-20"
          onPointerDown={press('right')}
          onContextMenu={(event) => event.preventDefault()}
        >
          <ArrowRight className="size-8 stroke-[3] sm:size-9" aria-hidden="true" />
        </button>
      </div>
    </>
  )
}
