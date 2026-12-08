import { X } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import type { SiteDTO } from '@/features/settings/dto'
import { SocialFollowLinks, WhatsAppButton } from '@/features/social/components/social-post-card'
import { CONTACT_NAV, clubNav, MAIN_NAV, MEMBERSHIP_NAV, type NavState, STORE_NAV } from './nav'
import { NavLink } from './nav-link'

/** El menú completo del encabezado (lo cierra `ClosePopoversOnNavigate` al cambiar de página). */
export const SITE_MENU_ID = 'menu-sitio'

type Contact = Pick<SiteDTO, 'whatsapp' | 'socialLinks'>

/**
 * Menú completo que abre el botón del bloque blanco del encabezado, en escritorio y en el celular: todas las
 * secciones en Archivo ancha, «Hazte socio», WhatsApp y las redes. Es un `<dialog popover>` que entra desde
 * la derecha (`.drawer`, globals.css): se abre y se cierra (toque afuera o Escape) sin JavaScript.
 */
export function SiteMenu({ site, nav }: { site: Contact; nav: NavState }) {
  const main = [...MAIN_NAV, ...(STORE_NAV ? [STORE_NAV] : [])]
  const more = [...clubNav(nav), CONTACT_NAV]
  return (
    <dialog
      id={SITE_MENU_ID}
      popover="auto"
      aria-labelledby={`${SITE_MENU_ID}-titulo`}
      className="drawer theme-dark fixed inset-y-0 right-0 left-auto m-0 h-svh max-h-none w-full max-w-md overflow-y-auto border-l border-(--border) p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl backdrop:bg-ink/60"
    >
      <div className="mb-6 flex items-center justify-between">
        <h2 id={`${SITE_MENU_ID}-titulo`} className="font-wide text-xl font-extrabold">
          Menú
        </h2>
        <button
          type="button"
          popoverTarget={SITE_MENU_ID}
          popoverTargetAction="hide"
          aria-label="Cerrar el menú"
          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <nav aria-label="Menú completo">
        <ul className="grid">
          {main.map((item) => (
            <li key={item.href}>
              <NavLink
                href={item.href}
                className="font-wide flex min-h-14 items-center border-b border-(--border) text-2xl font-extrabold"
                activeClassName="text-accent"
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <ul className="mt-4 grid grid-cols-2 gap-x-4">
          {more.map((item) => (
            <li key={item.href}>
              <NavLink
                href={item.href}
                className="flex min-h-12 items-center font-semibold"
                activeClassName="text-accent"
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-6 grid gap-3">
        {MEMBERSHIP_NAV && (
          <Link href={MEMBERSHIP_NAV.href} className={buttonVariants({ variant: 'accent', size: 'lg' })}>
            {MEMBERSHIP_NAV.label}
          </Link>
        )}
        {site.whatsapp && <WhatsAppButton phone={site.whatsapp} />}
        <SocialFollowLinks links={site.socialLinks} />
      </div>
    </dialog>
  )
}
