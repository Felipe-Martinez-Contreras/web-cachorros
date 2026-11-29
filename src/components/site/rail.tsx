'use client' // Cliente: flechas, barra de progreso y posición inicial de un carrusel con desplazamiento nativo.

import { ArrowLeft, ArrowRight } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'

// En el servidor `useLayoutEffect` avisa; allí no hace falta (la posición inicial es del navegador).
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

type RailProps = {
  /** Nombre de la lista para el lector de pantalla. */
  label: string
  /** Los `<li>` del carrusel. */
  children: ReactNode
  /** Clases de la lista (`<ul>`): ancho de cada ficha, `md:grid` en escritorio, etc. */
  listClassName?: string
  /**
   * Ficha que queda al centro al abrir la página en el celular (el centro de partidos abre en «Próximo
   * partido», con las vecinas asomando a los lados). Solo se aplica mientras la lista se desplaza.
   */
  startIndex?: number
  /** Flechas y barra de progreso en escritorio (la galería). En el celular siempre se desliza con el dedo. */
  controls?: boolean
  className?: string
}

/**
 * Carrusel sin avance automático: una lista con `scroll-snap` que funciona sin JavaScript (se desliza con
 * el dedo, la rueda o el teclado). Con JavaScript suma, si se piden, la posición inicial y las flechas con
 * la barra de progreso; las flechas solo aparecen cuando ya funcionan.
 */
export function Rail({ label, children, listClassName, startIndex, controls = false, className }: RailProps) {
  const listRef = useRef<HTMLUListElement>(null)
  const [ready, setReady] = useState(false)
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(1)
  const [edges, setEdges] = useState({ start: true, end: false })

  const measure = useCallback(() => {
    const list = listRef.current
    if (!list) return
    const max = list.scrollWidth - list.clientWidth
    setProgress(max > 0 ? list.scrollLeft / max : 0)
    setVisible(list.scrollWidth > 0 ? Math.min(1, list.clientWidth / list.scrollWidth) : 1)
    setEdges({ start: list.scrollLeft <= 1, end: list.scrollLeft >= max - 1 })
  }, [])

  // Antes de pintar: así la ficha inicial ya está al centro y no se ve el salto.
  useIsomorphicLayoutEffect(() => {
    const list = listRef.current
    if (!list || startIndex === undefined || startIndex <= 0) return
    if (list.scrollWidth <= list.clientWidth) return
    const item = list.children[startIndex] as HTMLElement | undefined
    if (!item) return
    const offset = item.getBoundingClientRect().left - list.getBoundingClientRect().left
    list.scrollLeft += offset - (list.clientWidth - item.clientWidth) / 2
  }, [startIndex])

  useEffect(() => {
    if (!controls) return
    setReady(true)
    const list = listRef.current
    if (!list) return
    // Se vuelve a medir cada vez que cambia el ancho de la lista o de una ficha (fuentes, imágenes,
    // ventana): una sola medida al montar puede ver un ancho que todavía no es el final.
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    for (const item of Array.from(list.children)) observer.observe(item)
    return () => observer.disconnect()
  }, [controls, measure])

  const page = (direction: 1 | -1) => {
    const list = listRef.current
    if (!list) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list.scrollBy({ left: direction * list.clientWidth * 0.9, behavior: smooth ? 'smooth' : 'instant' })
  }

  // Con un margen: un píxel de redondeo no es «hay más fichas».
  const showControls = controls && ready && visible < 0.99
  return (
    <div className={cn('grid grid-cols-1 gap-5', className)}>
      <ul
        ref={listRef}
        aria-label={label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: lista desplazable, alcanzable con teclado
        tabIndex={0}
        onScroll={controls ? measure : undefined}
        className={cn(
          '-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:-mx-0 md:px-0',
          listClassName,
        )}
      >
        {children}
      </ul>
      {showControls && (
        <div className="hidden items-center gap-6 md:flex">
          {/* Barra de progreso: el tramo blanco es lo que se ve; se mueve al desplazar. */}
          <div aria-hidden="true" className="relative h-1 flex-1 bg-(--border)">
            <div
              className="absolute inset-y-0 bg-(--fg)"
              style={{ width: `${visible * 100}%`, left: `${progress * (1 - visible) * 100}%` }}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => page(-1)}
              disabled={edges.start}
              aria-label="Anteriores"
              className="rail-arrow"
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => page(1)}
              disabled={edges.end}
              aria-label="Siguientes"
              className="rail-arrow"
            >
              <ArrowRight aria-hidden="true" className="size-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
