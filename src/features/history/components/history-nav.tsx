import Link from 'next/link'
import { cn } from '@/lib/cn'

// Salón de la fama y Camisetas no van en el menú: `/historia` las enlaza solo si tienen contenido.
const LINKS = [
  { href: '/historia', label: 'Línea de tiempo' },
  { href: '/historia/titulos', label: 'Títulos' },
] as const

type HistoryPath = (typeof LINKS)[number]['href'] | '/historia/salon-de-la-fama' | '/historia/camisetas'

/** Navegación entre las páginas de Historia; va dentro del encabezado oscuro. */
export function HistoryNav({ current }: { current: HistoryPath }) {
  return (
    <nav aria-label="Secciones de Historia" className="mt-3">
      <ul className="flex gap-1 border-b border-(--border)">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={link.href === current ? 'page' : undefined}
              // `tab-link` (globals.css): las mismas pestañas que la galería y las series.
              className={cn(
                'tab-link inline-flex min-h-11 items-center px-4 font-semibold',
                link.href !== current && 'text-(--muted) hover:text-(--fg)',
              )}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
