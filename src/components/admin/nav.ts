import {
  CalendarDays,
  GalleryHorizontalEnd,
  Globe,
  Handshake,
  House,
  ListOrdered,
  type LucideIcon,
  Newspaper,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react'
import type { Permission } from '@/lib/permissions'

/** Una pestaña de un grupo: la pantalla de un módulo, con su dirección de siempre y su permiso. */
export type AdminNavTab = { href: string; label: string; permission: Permission }

export type AdminNavGroup = {
  label: string
  icon: LucideIcon
  tabs: AdminNavTab[]
  /** Aclaración breve bajo el nombre (por ejemplo, «Configuración anual»). */
  note?: string
  /** Aparece en la barra inferior del celular (máximo 4; el resto va en «Más»). */
  primary?: boolean
  /** Solo coincide con la ruta exacta (Inicio, que es prefijo de todo lo demás). */
  exact?: boolean
}

/**
 * Menú del panel (especificación 7.2): cada entrada es un grupo y sus pantallas van como pestañas. Las
 * direcciones son las mismas de siempre; aquí solo se decide cómo se agrupan.
 *
 * Fuera del menú, pero accesibles por su dirección para quien tenga el permiso: Tienda (`/admin/tienda`),
 * Facebook (`/admin/facebook`), Eventos (`/admin/eventos`), Socios (`/admin/socios`, oculta en el sitio hasta
 * la próxima directiva: para volver a mostrarla, su pestaña va primera en «Comunidad»; ver `docs/secciones-ocultas.md`)
 * y Sistema de diseño (`/admin/sistema-de-diseno`).
 * «Mi cuenta» va en el menú del usuario (arriba a la derecha).
 */
export const ADMIN_NAV: AdminNavGroup[] = [
  {
    label: 'Inicio',
    icon: House,
    primary: true,
    exact: true,
    tabs: [{ href: '/admin', label: 'Inicio', permission: 'panel:access' }],
  },
  {
    label: 'Jornadas',
    icon: CalendarDays,
    primary: true,
    tabs: [{ href: '/admin/partidos', label: 'Partidos y resultados', permission: 'matches:write' }],
  },
  {
    label: 'Posiciones',
    icon: ListOrdered,
    tabs: [{ href: '/admin/posiciones', label: 'Posiciones', permission: 'standings:write' }],
  },
  {
    label: 'Noticias',
    icon: Newspaper,
    primary: true,
    tabs: [{ href: '/admin/noticias', label: 'Noticias', permission: 'news:write' }],
  },
  {
    label: 'Galería',
    icon: GalleryHorizontalEnd,
    tabs: [
      { href: '/admin/galeria', label: 'Fotos', permission: 'gallery:write' },
      { href: '/admin/galeria/videos', label: 'Videos', permission: 'gallery:write' },
      { href: '/admin/medios', label: 'Biblioteca de medios', permission: 'media:write' },
    ],
  },
  {
    label: 'Plantel',
    icon: Users,
    primary: true,
    tabs: [
      { href: '/admin/jugadores', label: 'Jugadores', permission: 'players:write' },
      { href: '/admin/cuerpo-tecnico', label: 'Cuerpo técnico', permission: 'players:write' },
    ],
  },
  {
    label: 'Comunidad',
    icon: Handshake,
    tabs: [
      { href: '/admin/mensajes', label: 'Mensajes', permission: 'messages:write' },
      { href: '/admin/auspiciadores', label: 'Auspiciadores', permission: 'sponsors:write' },
    ],
  },
  {
    label: 'Temporada',
    icon: Trophy,
    note: 'Configuración anual',
    tabs: [
      { href: '/admin/temporadas', label: 'Temporadas', permission: 'sport:write' },
      { href: '/admin/competencias', label: 'Competencias', permission: 'sport:write' },
      { href: '/admin/series', label: 'Series', permission: 'sport:write' },
      { href: '/admin/rivales', label: 'Rivales', permission: 'sport:write' },
      { href: '/admin/canchas', label: 'Canchas', permission: 'sport:write' },
    ],
  },
  {
    label: 'Sitio',
    icon: Globe,
    tabs: [
      { href: '/admin/club', label: 'Club', permission: 'club:write' },
      { href: '/admin/configuracion', label: 'Configuración', permission: 'settings:write' },
      { href: '/admin/textos', label: 'Textos de páginas', permission: 'pages:write' },
      { href: '/admin/historia', label: 'Historia', permission: 'history:write' },
      { href: '/admin/redes', label: 'Redes sociales', permission: 'social:write' },
    ],
  },
  {
    label: 'Administración',
    icon: ShieldCheck,
    tabs: [
      { href: '/admin/usuarios', label: 'Usuarios', permission: 'users:manage' },
      { href: '/admin/actividad', label: 'Actividad', permission: 'audit:read' },
      { href: '/admin/datos-personales', label: 'Datos personales', permission: 'privacy:manage' },
    ],
  },
]

/** Dirección del menú del usuario. */
export const ACCOUNT_HREF = '/admin/cuenta'

/** Un grupo tal como lo ve una persona: solo sus pestañas permitidas, y su enlace es la primera. */
export type VisibleNavGroup = AdminNavGroup & { href: string }

/** El menú según los permisos: sin las pestañas no permitidas y sin los grupos que quedan vacíos. */
export function visibleNav(
  allowed: (permission: Permission) => boolean,
  nav: AdminNavGroup[] = ADMIN_NAV,
): VisibleNavGroup[] {
  return nav.flatMap((group) => {
    const tabs = group.tabs.filter((tab) => allowed(tab.permission))
    const [first] = tabs
    return first ? [{ ...group, tabs, href: first.href }] : []
  })
}

function matches(pathname: string, href: string, exact: boolean): boolean {
  return pathname === href || (!exact && pathname.startsWith(`${href}/`))
}

/**
 * La pestaña de la ruta actual y su grupo: la de dirección más larga que la contiene (así
 * `/admin/galeria/videos/nuevo` es «Videos» y no «Fotos»). `null` fuera del menú (Mi cuenta, Tienda…).
 */
export function activeNav<G extends Pick<AdminNavGroup, 'tabs' | 'exact'>>(
  pathname: string,
  groups: G[],
): { group: G; tab: AdminNavTab } | null {
  let best: { group: G; tab: AdminNavTab } | null = null
  for (const group of groups) {
    for (const tab of group.tabs) {
      if (!matches(pathname, tab.href, group.exact ?? false)) continue
      if (!best || tab.href.length > best.tab.href.length) best = { group, tab }
    }
  }
  return best
}
