import { CalendarDays, Ellipsis, House, Newspaper, Users } from 'lucide-react'
import { NavLink } from './nav-link'
import { SITE_MENU_ID } from './site-menu'

const ITEMS = [
  { href: '/', label: 'Inicio', icon: House },
  { href: '/partidos', label: 'Partidos', icon: CalendarDays },
  { href: '/noticias', label: 'Noticias', icon: Newspaper },
  { href: '/plantel', label: 'Plantel', icon: Users },
] as const

const itemClass =
  'flex min-h-14 w-full flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-[0.8125rem] font-semibold text-(--muted)'

/**
 * Barra inferior del celular (especificación 5.2). «Más» abre el mismo menú completo que el botón «Menú» del
 * encabezado (`SiteMenu`, un `popover`: se abre y se cierra sin JavaScript).
 */
export function BottomNav() {
  return (
    <nav
      aria-label="Principal"
      className="theme-dark fixed inset-x-0 bottom-0 z-40 border-t border-(--border) pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {ITEMS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <NavLink href={href} className={itemClass} activeClassName="border-accent text-(--fg)">
              <Icon aria-hidden="true" className="size-6" />
              {label}
            </NavLink>
          </li>
        ))}
        <li>
          <button type="button" popoverTarget={SITE_MENU_ID} className={itemClass}>
            <Ellipsis aria-hidden="true" className="size-6" />
            Más
          </button>
        </li>
      </ul>
    </nav>
  )
}
