import { ChevronDown, Ellipsis, KeyRound, X } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { LogoutButton } from '@/features/auth/components/logout-button'
import type { SessionUser } from '@/lib/auth/session'
import { can } from '@/lib/permissions'
import { CloseSheetOnNavigate } from './close-sheet-on-navigate'
import { ACCOUNT_HREF, type VisibleNavGroup, visibleNav } from './nav'
import { GroupLink, GroupTabs, type NavGroupData } from './panel-nav'
import { ToastProvider } from './toast'

const SHEET_ID = 'panel-mas'
const USER_MENU_ID = 'panel-usuario'
const sideLinkClass =
  'flex min-h-12 items-center gap-3 rounded-md px-3 font-medium text-neutral-700 hover:bg-neutral-100'
const sideActiveClass = 'bg-ink text-paper hover:bg-ink [&_small]:text-neutral-300'
const barItemClass =
  'flex min-h-14 w-full flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-[0.6875rem] font-semibold text-neutral-600'

/** El grupo sin el ícono: lo que viaja a los componentes de cliente. */
const toData = ({ label, note, exact, tabs }: VisibleNavGroup): NavGroupData => ({ label, note, exact, tabs })

/**
 * Marco del panel (especificación 7.1): barra inferior y hoja «Más» en el celular, menú lateral en
 * escritorio; las pantallas de cada grupo van como pestañas sobre el contenido, y «Mi cuenta» en el menú
 * del usuario. Áreas táctiles de 48 px y texto negro sobre blanco para leerlo a pleno sol.
 */
export function PanelShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const groups = visibleNav((permission) => can(user, permission))
  const primary = groups.filter((group) => group.primary).slice(0, 4)
  const userName = user.name || user.email

  const groupList = (onSheet: boolean) => (
    <ul className={onSheet ? 'grid grid-cols-2 gap-1' : 'grid gap-1'}>
      {groups.map((group) => (
        <li key={group.label}>
          <GroupLink group={toData(group)} className={sideLinkClass} activeClassName={sideActiveClass}>
            <group.icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="grid py-1 leading-tight">
              {group.label}
              {group.note && <small className="text-xs font-normal text-neutral-600">{group.note}</small>}
            </span>
          </GroupLink>
        </li>
      ))}
    </ul>
  )

  return (
    <ToastProvider>
      <div className="min-h-svh bg-neutral-50 lg:grid lg:grid-cols-[17rem_1fr]">
        <aside className="sticky top-0 hidden h-svh overflow-y-auto border-r border-neutral-200 bg-paper p-3 lg:block">
          <Link
            href="/admin"
            className="flex min-h-12 items-center px-3 font-display text-lg font-extrabold uppercase [font-stretch:75%]"
          >
            Panel Los Cachorros
          </Link>
          <nav aria-label="Módulos del panel">{groupList(false)}</nav>
        </aside>

        <div className="min-w-0">
          <header className="border-b border-neutral-200 bg-paper">
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <Link
                href="/admin"
                className="font-display text-lg font-extrabold uppercase [font-stretch:75%] lg:hidden"
              >
                Panel Los Cachorros
              </Link>
              <span className="hidden lg:block" />
              <button
                type="button"
                popoverTarget={USER_MENU_ID}
                aria-label={`Menú de ${userName}: Mi cuenta y cerrar sesión`}
                className="flex min-h-12 max-w-[60%] items-center gap-2 rounded-md border border-neutral-300 px-3 font-medium hover:bg-neutral-100"
              >
                <span className="truncate">{userName}</span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
              </button>
            </div>
          </header>
          <div
            id={USER_MENU_ID}
            popover="auto"
            className="fixed inset-auto top-19 right-4 m-0 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-neutral-300 bg-paper p-2 text-ink shadow-xl"
          >
            <p className="px-3 pt-2 pb-3 text-sm text-neutral-600">
              Sesión de <span className="font-medium text-ink">{userName}</span>
            </p>
            <Link href={ACCOUNT_HREF} className={sideLinkClass}>
              <KeyRound aria-hidden="true" className="size-5 shrink-0" />
              Mi cuenta
            </Link>
            <div className="mt-1 border-t border-neutral-200 px-1 pt-2">
              <LogoutButton />
            </div>
          </div>
          <GroupTabs groups={groups.map(toData)} />
          <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 lg:pb-12">{children}</main>
        </div>

        <nav
          aria-label="Accesos del panel"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-300 bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="grid auto-cols-fr grid-flow-col">
            {primary.map((group) => (
              <li key={group.label}>
                <GroupLink
                  group={toData(group)}
                  className={barItemClass}
                  activeClassName="border-ink text-ink"
                >
                  <group.icon aria-hidden="true" className="size-6" />
                  {group.label}
                </GroupLink>
              </li>
            ))}
            <li>
              <button type="button" popoverTarget={SHEET_ID} className={barItemClass}>
                <Ellipsis aria-hidden="true" className="size-6" />
                Más
              </button>
            </li>
          </ul>
        </nav>

        <dialog
          id={SHEET_ID}
          popover="auto"
          aria-labelledby={`${SHEET_ID}-titulo`}
          className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85svh] w-full max-w-none overflow-y-auto rounded-t-2xl border-t border-neutral-300 bg-paper p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink shadow-2xl backdrop:bg-ink/60 lg:hidden"
        >
          <div className="flex items-center justify-between">
            <h2 id={`${SHEET_ID}-titulo`} className="text-h3">
              Todos los módulos
            </h2>
            <button
              type="button"
              popoverTarget={SHEET_ID}
              popoverTargetAction="hide"
              aria-label="Cerrar el menú"
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Todos los módulos">{groupList(true)}</nav>
        </dialog>
        <CloseSheetOnNavigate sheetId={SHEET_ID} />
        <CloseSheetOnNavigate sheetId={USER_MENU_ID} />
      </div>
    </ToastProvider>
  )
}
