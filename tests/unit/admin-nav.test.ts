import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCOUNT_HREF, ADMIN_NAV, activeNav, visibleNav } from '@/components/admin/nav'
import type { Permission } from '@/lib/permissions'

const all = () => true
const only =
  (...permissions: Permission[]) =>
  (permission: Permission) =>
    permissions.includes(permission)

/** Módulos del panel que siguen por su dirección pero no van en el menú. */
const OUT_OF_MENU = [
  '/admin/tienda',
  '/admin/facebook',
  '/admin/eventos',
  '/admin/socios',
  '/admin/sistema-de-diseno',
  ACCOUNT_HREF,
]

describe('menú del panel', () => {
  it('tiene los diez grupos en el orden acordado', () => {
    expect(ADMIN_NAV.map((group) => group.label)).toEqual([
      'Inicio',
      'Jornadas',
      'Posiciones',
      'Noticias',
      'Galería',
      'Plantel',
      'Comunidad',
      'Temporada',
      'Sitio',
      'Administración',
    ])
    expect(ADMIN_NAV.find((group) => group.label === 'Temporada')?.note).toBe('Configuración anual')
    expect(ADMIN_NAV.filter((group) => group.primary)).toHaveLength(4)
  })

  it('cada módulo del panel está en el menú o en la lista de los que van solo por dirección', () => {
    const dir = path.resolve(import.meta.dirname, '../../src/app/admin/(panel)')
    const modules = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `/admin/${entry.name}`)
    const inMenu = new Set(
      ADMIN_NAV.flatMap((group) => group.tabs.map((tab) => tab.href.split('/').slice(0, 3).join('/'))),
    )
    for (const href of modules) {
      expect(inMenu.has(href) || OUT_OF_MENU.includes(href), href).toBe(true)
    }
    for (const href of OUT_OF_MENU) expect(inMenu.has(href), href).toBe(false)
  })

  it('sin permisos queda solo Inicio; un grupo sin pestañas permitidas no aparece', () => {
    expect(visibleNav(only('panel:access')).map((group) => group.label)).toEqual(['Inicio'])
    const nav = visibleNav(only('panel:access', 'messages:write', 'media:write'))
    expect(nav.map((group) => group.label)).toEqual(['Inicio', 'Galería', 'Comunidad'])
    // El grupo enlaza a su primera pestaña visible y solo lleva las permitidas.
    const community = nav.find((group) => group.label === 'Comunidad')
    expect(community?.href).toBe('/admin/mensajes')
    expect(community?.tabs.map((tab) => tab.label)).toEqual(['Mensajes'])
    expect(nav.find((group) => group.label === 'Galería')?.href).toBe('/admin/medios')
  })

  it('con todos los permisos se ven todos los grupos', () => {
    expect(visibleNav(all)).toHaveLength(ADMIN_NAV.length)
  })

  it('reconoce la pestaña activa por la dirección más larga, con sus subrutas', () => {
    const nav = visibleNav(all)
    const at = (pathname: string) => {
      const found = activeNav(pathname, nav)
      return found && `${found.group.label} › ${found.tab.label}`
    }
    expect(at('/admin')).toBe('Inicio › Inicio')
    expect(at('/admin/galeria')).toBe('Galería › Fotos')
    expect(at('/admin/galeria/abc')).toBe('Galería › Fotos')
    expect(at('/admin/galeria/videos/nuevo')).toBe('Galería › Videos')
    expect(at('/admin/medios')).toBe('Galería › Biblioteca de medios')
    expect(at('/admin/mensajes/abc')).toBe('Comunidad › Mensajes')
    expect(at('/admin/canchas/nueva')).toBe('Temporada › Canchas')
    expect(at('/admin/club/horarios')).toBe('Sitio › Club')
    expect(at('/admin/partidos/abc/en-vivo')).toBe('Jornadas › Partidos y resultados')
    // Fuera del menú no hay grupo activo (Inicio solo coincide exacto).
    expect(at('/admin/cuenta')).toBeNull()
    expect(at('/admin/tienda')).toBeNull()
    expect(at('/admin/socios/padron')).toBeNull()
  })
})
