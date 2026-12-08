'use client' // Cliente: avance automático, pausa y cambio de diapositiva de la portada.

import { Pause, Play } from 'lucide-react'
import { type FocusEvent, type ReactNode, useEffect, useState } from 'react'
import { cn } from '@/lib/cn'

export type HeroSlide = {
  /** Nombre de la diapositiva para el lector de pantalla y su indicador («Club», el titular…). */
  label: string
  content: ReactNode
}

/** Cada diapositiva dura 7 s; la barra del indicador marca el tiempo (`hero-progress` en globals.css). */
export const HERO_SLIDE_MS = 7000

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * Carrusel de la portada (patrón «carrusel» de la WAI), al estilo bvb.de: la foto va en un marco con margen
 * lateral y la esquina inferior derecha cortada en diagonal (`.hero-frame`); el pie de cada diapositiva está
 * abajo a la izquierda y las barras de avance, debajo del marco (la activa en naranjo). Todas las
 * diapositivas ocupan la misma celda, así no hay saltos. Sin JavaScript se ve la primera, sin controles (su
 * fila queda reservada: al hidratar nada se mueve). Avanza cada 7 s y se detiene con el botón de pausa, al
 * pasar el cursor o al enfocar algo dentro con el teclado; con `prefers-reduced-motion` empieza detenido
 * (el botón permite reanudarlo).
 */
export function HeroCarousel({ slides, className }: { slides: HeroSlide[]; className?: string }) {
  const [active, setActive] = useState(0)
  const [userPaused, setUserPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  // Los controles solo existen cuando funcionan: sin JavaScript se ve la primera diapositiva, sin botones
  // muertos (el servidor no los dibuja; aparecen al hidratar en su fila ya reservada).
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  // Con movimiento reducido no avanza solo hasta que la persona lo pide.
  const [resumed, setResumed] = useState(false)

  const multiple = slides.length > 1
  const stopped = userPaused || (reducedMotion && !resumed)
  const running = multiple && !stopped && !hovered && !focused

  const go = (index: number) => setActive((index + slides.length) % slides.length)

  const togglePause = () => {
    if (stopped) {
      setUserPaused(false)
      setResumed(true)
    } else setUserPaused(true)
  }

  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
  }

  return (
    <section
      aria-label="Presentación"
      aria-roledescription={multiple ? 'carrusel' : undefined}
      className={cn('theme-dark relative isolate pt-3 lg:pt-0', !multiple && 'pb-8 md:pb-12', className)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={(event) => event.target.matches(':focus-visible') && setFocused(true)}
      onBlur={onBlur}
    >
      {/* Mientras avanza solo, los cambios no se anuncian (molestaría); detenido, sí. */}
      <div aria-live={running ? 'off' : 'polite'} className="hero-frame grid [grid-template-areas:'slide']">
        {slides.map((slide, index) => {
          const current = index === active
          return (
            // biome-ignore lint/a11y/useSemanticElements: diapositiva del patrón carrusel de la WAI (no es un formulario)
            <div
              key={slide.label}
              role="group"
              aria-roledescription={multiple ? 'diapositiva' : undefined}
              aria-label={multiple ? `${index + 1} de ${slides.length}: ${slide.label}` : undefined}
              inert={!current}
              className={cn(
                'hero-slide relative isolate [grid-area:slide]',
                current ? 'visible opacity-100' : 'invisible opacity-0',
              )}
            >
              {slide.content}
            </div>
          )
        })}
      </div>

      {multiple && (
        <div className="flex min-h-11 items-center justify-center gap-4 pt-2 pb-3 md:pt-4 md:pb-10">
          {hydrated && (
            <>
              <button
                type="button"
                onClick={togglePause}
                aria-label={stopped ? 'Reanudar el carrusel' : 'Pausar el carrusel'}
                className="grid size-11 shrink-0 place-items-center text-paper/80 transition-colors duration-200 hover:text-paper"
              >
                {stopped ? (
                  <Play aria-hidden="true" className="size-4 fill-current" />
                ) : (
                  <Pause aria-hidden="true" className="size-4 fill-current" />
                )}
              </button>
              <ol className="flex items-center gap-3">
                {slides.map((slide, index) => {
                  const current = index === active
                  return (
                    <li key={slide.label}>
                      <button
                        type="button"
                        onClick={() => go(index)}
                        aria-label={`Ver la diapositiva ${index + 1}: ${slide.label}`}
                        aria-current={current ? 'true' : undefined}
                        className="group grid h-11 items-center"
                      >
                        <span
                          className={cn(
                            'hero-dot block h-[5px] overflow-hidden transition-[width,background-color] duration-300',
                            current ? 'w-[4.875rem] bg-paper/35' : 'w-11 bg-paper/35 group-hover:bg-paper/60',
                          )}
                        >
                          {current &&
                            (stopped ? (
                              // Detenido: la barra de la diapositiva actual, llena y quieta, en naranjo.
                              <span className="block h-full bg-accent" />
                            ) : (
                              <span
                                // La clave reinicia la barra en cada diapositiva; al llenarse, pasa a la
                                // siguiente. El cursor o el foco solo la congelan (`is-paused`).
                                key={active}
                                className={cn(
                                  'hero-progress block h-full bg-accent',
                                  !running && 'is-paused',
                                )}
                                style={{ animationDuration: `${HERO_SLIDE_MS}ms` }}
                                onAnimationEnd={() => go(active + 1)}
                              />
                            ))}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </>
          )}
        </div>
      )}
    </section>
  )
}
