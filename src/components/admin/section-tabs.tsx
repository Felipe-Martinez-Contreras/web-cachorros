import Link from 'next/link'
import { cn } from '@/lib/cn'
import { TabsScroller } from './tabs-scroller'

/**
 * Pestañas de un módulo con varias pantallas (Socios: solicitudes, padrón y planes). Son enlaces; en el
 * celular se deslizan de lado con una pista en el borde (`TabsScroller`).
 */
export function SectionTabs({
  label,
  current,
  tabs,
}: {
  label: string
  current: string
  tabs: { href: string; label: string }[]
}) {
  return (
    // Fondo del contenido del panel (`bg-neutral-50`): la pista del borde se funde con él.
    <TabsScroller label={label} className="mb-6 [--scroll-fade-bg:var(--color-neutral-50)]">
      <ul className="flex gap-1 border-b border-neutral-300">
        {tabs.map((tab) => {
          const active = tab.href === current
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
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
  )
}
