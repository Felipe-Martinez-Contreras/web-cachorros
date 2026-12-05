'use client' // Cliente: marca el grupo y la pestaña activos según la ruta actual (`usePathname`).

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { type AdminNavTab, activeNav } from './nav'
import { TabsScroller } from './tabs-scroller'

/** Lo que el cliente necesita de un grupo (sin el ícono, que no se puede serializar). */
export type NavGroupData = { label: string; note?: string; exact?: boolean; tabs: AdminNavTab[] }

/** Enlace de un grupo del menú: activo en cualquiera de sus pestañas y sus subrutas. */
export function GroupLink({
  group,
  className,
  activeClassName,
  children,
}: {
  group: NavGroupData
  className?: string
  activeClassName?: string
  children: ReactNode
}) {
  const pathname = usePathname()
  const active = activeNav(pathname, [group]) !== null
  const href = group.tabs[0]?.href ?? '/admin'
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(className, active && activeClassName)}
    >
      {children}
    </Link>
  )
}

/**
 * Pestañas del grupo actual (Comunidad: Socios, Mensajes y Auspiciadores). Son los enlaces de siempre; un
 * grupo con una sola pestaña visible no las muestra.
 */
export function GroupTabs({ groups }: { groups: NavGroupData[] }) {
  const pathname = usePathname()
  const current = activeNav(pathname, groups)
  if (!current || current.group.tabs.length < 2) return null
  const { group, tab: activeTab } = current
  return (
    <div className="border-b border-neutral-200 bg-paper">
      <div className="mx-auto max-w-5xl px-4">
        {group.note && (
          <p className="pt-3 text-sm text-neutral-600">
            <span className="font-semibold text-ink">{group.label}</span> · {group.note}
          </p>
        )}
        <TabsScroller label={`Secciones de ${group.label}`} className="-mx-4 -mb-px px-4">
          <ul className="flex gap-1">
            {group.tabs.map((tab) => {
              const active = tab.href === activeTab.href
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    aria-current={active ? (pathname === tab.href ? 'page' : 'true') : undefined}
                    className={cn(
                      'inline-flex min-h-12 items-center border-b-2 px-3 font-semibold whitespace-nowrap',
                      active ? 'border-ink text-ink' : 'border-transparent text-neutral-600 hover:text-ink',
                    )}
                  >
                    {tab.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </TabsScroller>
      </div>
    </div>
  )
}
