import Link from 'next/link'
import { cn } from '@/lib/cn'

type SeriesTabsProps = {
  series: { slug: string; name: string }[]
  activeSlug: string
  /** Enlace de cada pestaña: la serie activa vive en la URL (`?serie=honor`). */
  hrefFor: (slug: string) => string
  label?: string
  className?: string
}

/**
 * Pestañas de series controladas por URL: son enlaces, así que funcionan sin JavaScript, se pueden
 * compartir y respetan el botón «atrás». La activa se marca con `aria-current`.
 */
export function SeriesTabs({ series, activeSlug, hrefFor, label = 'Series', className }: SeriesTabsProps) {
  return (
    // En el celular las pestañas no caben: el borde derecho se desvanece para mostrar que hay más, y el
    // relleno final deja la última fuera del desvanecido al llegar al final.
    <nav
      aria-label={label}
      className={cn(
        '-mx-4 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_85%,transparent)] md:mx-0 md:px-0 md:[mask-image:none]',
        className,
      )}
    >
      <ul className="flex min-w-max gap-1 border-b border-(--border) pr-12 md:pr-0">
        {series.map((item) => {
          const active = item.slug === activeSlug
          return (
            <li key={item.slug}>
              <Link
                href={hrefFor(item.slug)}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                // `tab-link` (globals.css): la línea bajo la pestaña, naranja en la activa.
                className={cn(
                  'tab-link flex min-h-11 items-center px-3 font-semibold whitespace-nowrap',
                  active ? 'text-(--fg)' : 'text-(--muted) hover:text-(--fg)',
                )}
              >
                {item.name}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
