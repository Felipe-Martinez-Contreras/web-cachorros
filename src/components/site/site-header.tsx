import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import type { SiteDTO } from '@/features/settings/dto'
import { cn } from '@/lib/cn'
import { CrestImage } from './crest-image'
import { clubNav, MAIN_NAV, MEMBERSHIP_NAV, type NavState, STORE_NAV } from './nav'
import { NavLink } from './nav-link'

type Crests = Pick<SiteDTO, 'crest' | 'crestLight'>
type Brand = Crests & Pick<SiteDTO, 'clubName' | 'shortName' | 'foundedYear'>

/** Escudo del club, sin disco en las secciones oscuras. Decorativo: el nombre siempre va escrito al lado. */
export function ClubCrest({ site, className }: { site: Crests; className?: string }) {
  return (
    <span className={cn('crest crest-own block shrink-0', className)}>
      <CrestImage image={site.crest} light={site.crestLight} sizes="96px" />
    </span>
  )
}

// Archivo ancha (`font-wide`), como los títulos de sección. La misma línea que las pestañas (`tab-link`,
// pulido C10): crece desde la izquierda al pasar el cursor y la sección actual (`aria-current`) va en naranjo.
const linkClass = 'tab-link font-wide flex min-h-11 items-center px-3 font-extrabold'

export const HEADER_HEIGHT = 'h-16'
/** El desplegable «Club» del escritorio (lo cierra `ClosePopoversOnNavigate` al cambiar de página). */
export const CLUB_MENU_ID = 'menu-club'

/** Encabezado: escudo y nombre; en escritorio, menú horizontal con el desplegable «Club» y «Hazte socio». */
export function SiteHeader({ site, nav }: { site: Brand; nav: NavState }) {
  return (
    <header className={cn('theme-dark sticky top-0 z-40 border-b border-(--border)', HEADER_HEIGHT)}>
      <div className="container-site flex h-full items-center justify-between gap-4">
        {/* El nombre va en una sola línea: partido en dos, el bloque no cabía en los 64 px del encabezado. */}
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2 sm:gap-3">
          <ClubCrest site={site} className="size-10 sm:size-11" />
          <span className="grid gap-0.5 leading-none">
            <span className="font-display text-xl font-extrabold whitespace-nowrap uppercase [font-stretch:75%]">
              {site.shortName}
            </span>
            <span className="text-xs font-semibold whitespace-nowrap text-(--muted)">
              Desde {site.foundedYear}
            </span>
            <span className="sr-only">, ir al inicio</span>
          </span>
        </Link>

        <nav aria-label="Principal" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href} className={linkClass}>
                  {item.label}
                </NavLink>
              </li>
            ))}
            <li className="group">
              {/* `popover` nativo: se abre con teclado, se cierra al tocar afuera o con Escape, sin JavaScript. */}
              <button
                type="button"
                popoverTarget={CLUB_MENU_ID}
                className={cn(linkClass, 'club-menu-anchor cursor-pointer gap-1')}
              >
                Club
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 transition-transform duration-150 group-has-[:popover-open]:rotate-180"
                />
              </button>
              <div
                id={CLUB_MENU_ID}
                popover="auto"
                className="menu-pop club-menu theme-dark m-0 w-56 rounded-lg border border-(--border) bg-(--bg) p-2 shadow-xl"
              >
                <ul className="grid gap-0.5">
                  {clubNav(nav).map((item) => (
                    <li key={item.href}>
                      <NavLink
                        href={item.href}
                        className="flex min-h-11 items-center rounded-md px-3 font-medium hover:bg-(--fg)/10"
                        activeClassName="text-accent"
                      >
                        {item.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
            {STORE_NAV && (
              <li>
                <NavLink href={STORE_NAV.href} className={linkClass}>
                  {STORE_NAV.label}
                </NavLink>
              </li>
            )}
          </ul>
        </nav>

        {MEMBERSHIP_NAV && (
          <Link
            href={MEMBERSHIP_NAV.href}
            className={buttonVariants({ variant: 'accent', size: 'sm', className: 'btn-nowrap shrink-0' })}
          >
            {MEMBERSHIP_NAV.label}
          </Link>
        )}
      </div>
    </header>
  )
}

/** Mismo alto que el encabezado real: no hay salto de layout mientras llegan los datos del club. */
export function SiteHeaderSkeleton() {
  return <div className={cn('theme-dark sticky top-0 z-40 border-b border-(--border)', HEADER_HEIGHT)} />
}
