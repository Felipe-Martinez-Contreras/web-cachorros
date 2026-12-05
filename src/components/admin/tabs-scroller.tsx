'use client' // Cliente: al cargar, desliza la fila para que la pestaña activa quede a la vista.

import { type ReactNode, useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/**
 * Contenedor de una fila de pestañas del panel: se desliza de lado con la pista en el borde (`scroll-fade`)
 * y deja a la vista la pestaña activa (`aria-current`). Sin JavaScript se desliza igual.
 */
export function TabsScroller({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ref.current
    const active = nav?.querySelector<HTMLElement>('[aria-current]')
    if (!nav || !active) return
    // Solo de lado: `scrollIntoView` también movería la página.
    const start = active.offsetLeft - nav.offsetLeft
    const end = start + active.offsetWidth
    if (start < nav.scrollLeft) nav.scrollLeft = start - 24
    else if (end > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = end - nav.clientWidth + 24
  })
  return (
    <nav ref={ref} aria-label={label} className={cn('scroll-fade', className)}>
      {children}
    </nav>
  )
}
