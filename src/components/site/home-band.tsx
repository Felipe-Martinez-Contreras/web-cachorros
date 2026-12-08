import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Piezas comunes de las franjas de la portada: blancas o negras, como la camiseta (rediseño 3a/3b).

export type BandTone = 'light' | 'dark'

/**
 * Encabezado de sección (portada al estilo bvb.de): el título ancho a la izquierda y, a la derecha, el
 * enlace «Ver todo» en naranjo, ancho y grueso, con flecha (`section-link`).
 */
export function SectionHeader({
  title,
  href,
  linkLabel,
  id,
}: {
  title: string
  href?: string
  linkLabel?: string
  id?: string
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 md:mb-9">
      <h2 id={id} className="text-section">
        {title}
      </h2>
      {href && linkLabel && (
        <Link href={href} className="section-link">
          {linkLabel}
        </Link>
      )}
    </div>
  )
}

/**
 * Franja de la portada. `tone` elige el bloque blanco o negro; `data-band` deja que `globals.css` separe
 * con una línea dos franjas del mismo tono que quedaron juntas porque otra no tenía datos.
 */
export function Band({
  className,
  children,
  label,
  tone,
}: {
  className?: string
  children: ReactNode
  label: string
  tone?: BandTone
}) {
  return (
    // Sin `content-visibility: auto`: se probó y en esta página triplica el tiempo de layout antes del
    // primer pintado (medido con CPU ×4), en vez de reducirlo.
    <section
      aria-label={label}
      data-band={tone}
      className={cn(
        'py-12 md:py-20',
        tone === 'light' && 'theme-light',
        tone === 'dark' && 'theme-dark',
        className,
      )}
    >
      <div className="container-site">{children}</div>
    </section>
  )
}
