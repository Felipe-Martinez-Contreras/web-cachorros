import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import type { SiteDTO } from '@/features/settings/dto'
import { SOCIAL_ICONS } from '@/features/social/components/social-post-card'
import { cn } from '@/lib/cn'
import { socialPlatformLabels } from '@/lib/labels'
import { CrestImage } from './crest-image'
import { clubNav, MAIN_NAV, MEMBERSHIP_NAV, type NavState, STORE_NAV } from './nav'
import { NavLink } from './nav-link'
import { SITE_MENU_ID, SiteMenu } from './site-menu'

type Crests = Pick<SiteDTO, 'crest' | 'crestLight'>
type Brand = Crests & Pick<SiteDTO, 'shortName' | 'whatsapp' | 'socialLinks'>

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
const linkClass =
  'tab-link font-wide flex min-h-11 items-center font-extrabold text-base xl:text-[1.3125rem] whitespace-nowrap'

/** El desplegable «Club» del escritorio (lo cierra `ClosePopoversOnNavigate` al cambiar de página). */
export const CLUB_MENU_ID = 'menu-club'

/** Las redes que van en el bloque blanco del encabezado (las demás están en el menú y en el pie). */
const HEADER_SOCIALS = ['instagram', 'facebook'] as const

/**
 * Encabezado al estilo bvb.de (docs/diseno/maqueta-portada): 112 px en escritorio, con el escudo de 88 px
 * centrado (12 px arriba y abajo; 48 px en los 64 px del celular), el menú en Archivo ancha y, a la derecha, un bloque blanco cortado en diagonal
 * con Instagram, Facebook (las redes de Configuración) y el botón del menú completo. En el celular: el
 * escudo y el bloque con el menú (la barra inferior sigue abajo). Solo es fijo en el celular: en escritorio,
 * 112 px fijos taparían demasiado.
 */
export function SiteHeader({ site, nav }: { site: Brand; nav: NavState }) {
  const socials = HEADER_SOCIALS.flatMap((platform) => {
    const link = site.socialLinks.find((item) => item.platform === platform)
    return link ? [link] : []
  })
  return (
    <header className="site-header theme-dark sticky top-0 z-40 lg:static">
      <div className="flex h-full items-center">
        <Link
          href="/"
          className="site-header-crest relative z-10 ml-4 flex min-h-11 shrink-0 items-center md:ml-6 lg:ml-8 xl:ml-14"
        >
          <ClubCrest site={site} className="size-12 lg:size-[5.5rem]" />
          <span className="sr-only">{site.shortName}, ir al inicio</span>
        </Link>

        <nav aria-label="Principal" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-6 xl:gap-10">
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
                  strokeWidth={3}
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
            className={buttonVariants({
              variant: 'accent',
              size: 'sm',
              className: 'btn-nowrap ml-auto shrink-0 lg:ml-8',
            })}
          >
            {MEMBERSHIP_NAV.label}
          </Link>
        )}

        {/* Bloque blanco: `theme-light` da el foco con contraste sobre blanco. */}
        <div
          className={cn(
            'site-header-block theme-light flex h-full shrink-0 items-center justify-end gap-1 pr-2 md:pr-4 xl:gap-4 xl:pr-10',
            !MEMBERSHIP_NAV && 'ml-auto',
            MEMBERSHIP_NAV && 'ml-4',
            'lg:ml-8 xl:ml-10',
          )}
        >
          {socials.length > 0 && (
            <ul className="hidden items-center gap-1 sm:flex xl:gap-4">
              {socials.map((link) => {
                const Icon = SOCIAL_ICONS[link.platform]
                return (
                  <li key={link.platform}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${socialPlatformLabels[link.platform]} del club (se abre en una pestaña nueva)`}
                      className="header-icon"
                    >
                      <Icon aria-hidden="true" />
                    </a>
                  </li>
                )
              })}
            </ul>
          )}
          <button type="button" popoverTarget={SITE_MENU_ID} aria-label="Menú" className="header-icon">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
        </div>
      </div>
      <SiteMenu site={site} nav={nav} />
    </header>
  )
}
