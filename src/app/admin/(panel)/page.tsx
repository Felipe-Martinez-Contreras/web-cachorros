import { CalendarPlus, ImagePlus, type LucideIcon, PenLine } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { isPanelFeatureOn } from '@/config/panel'
import { listClubMatchesBetween, type MatchAdminListItem } from '@/features/matches/admin-queries'
import {
  groupByJornada,
  groupHomeMatches,
  homeMatchWindow,
  jornadaHeading,
} from '@/features/matches/lib/home-window'
import { matchResultHref } from '@/features/matches/lib/result-href'
import { listPendingNews } from '@/features/news/admin-queries'
import { recentShareCards } from '@/features/share/admin-queries'
import { ShareCards } from '@/features/share/components/share-cards'
import { facebookNotices } from '@/features/social-publishing/admin-queries'
import { DiscardedNotice, ScheduledNotice } from '@/features/social-publishing/components/facebook-notices'
import { diskPercent, type OpsRunSummary, systemHealth } from '@/features/system/lib/health'
import { getSystemRuns } from '@/features/system/queries'
import { requirePanelUser } from '@/lib/auth/session'
import { cn } from '@/lib/cn'
import { env } from '@/lib/env'
import { formatLongDateTime, formatTime } from '@/lib/format'
import { matchStatusLabels, newsStatusLabels } from '@/lib/labels'
import { can } from '@/lib/permissions'

export const metadata: Metadata = { title: 'Inicio' }

const cardClass = 'rounded-lg border border-neutral-200 bg-paper p-4'

/** Lo que se ve de un partido en su fila: la serie y la hora o, si ya se jugó, el marcador. */
function rowText(match: MatchAdminListItem): string {
  if (match.status === 'finalizado') {
    return `${match.seriesName} · ${match.homeShortName} ${match.homeScore} – ${match.awayScore} ${match.awayShortName}`
  }
  return `${match.seriesName} · ${formatTime(match.kickoffAt)}`
}

/**
 * El botón de la fila: «Corregir resultado» si ya se jugó; en lo que viene (después de hoy), «Afiche», que lleva
 * a la ficha (donde está el afiche del próximo partido); si no, «Resultado rápido».
 */
function rowAction(match: MatchAdminListItem, upcoming: boolean): { href: string; label: string } {
  if (match.status === 'finalizado') return { href: matchResultHref(match), label: 'Corregir resultado' }
  if (upcoming) return { href: `/admin/partidos/${match.id}`, label: 'Afiche' }
  return { href: matchResultHref(match), label: 'Resultado rápido' }
}

/**
 * Partidos de Inicio por jornada (pulido, PR 5): un encabezado por día y rival, y en cada fila un solo botón,
 * siempre a la derecha y compacto (44 px), con la serie y la hora a la izquierda. El naranjo va solo en el
 * partido que hay que atender primero.
 */
function MatchList({
  title,
  id,
  matches,
  urgentId,
  upcoming = false,
}: {
  title: string
  id: string
  matches: MatchAdminListItem[]
  urgentId: string | null
  /** Partidos después de hoy: todavía no hay resultado que cargar. */
  upcoming?: boolean
}) {
  if (matches.length === 0) return null
  return (
    <section aria-labelledby={id} className={cardClass}>
      <h2 id={id} className="mb-3 text-lg font-bold">
        {title}
      </h2>
      <div className="grid gap-5">
        {groupByJornada(matches).map((jornada) => (
          <div key={jornada.key} className="grid gap-1">
            <h3 className="text-sm font-semibold text-neutral-600 first-letter:uppercase">
              {jornadaHeading(jornada)}
            </h3>
            <ul>
              {jornada.matches.map((match) => {
                const played = match.status === 'finalizado'
                const action = rowAction(match, upcoming)
                return (
                  <li
                    key={match.id}
                    className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-neutral-200 py-2"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="font-semibold">{rowText(match)}</p>
                      {match.status !== 'programado' && (
                        <Badge variant={played ? 'success' : 'soft'}>{matchStatusLabels[match.status]}</Badge>
                      )}
                    </div>
                    {match.status !== 'cancelado' && (
                      <Link
                        href={action.href}
                        className={buttonVariants({
                          variant: match.id === urgentId ? 'primary' : 'outline',
                          size: 'sm',
                        })}
                      >
                        {action.label}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

/** En el celular, tres atajos compactos en una fila (ícono sobre el texto); en escritorio, botones anchos. */
function QuickLink({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: string }) {
  return (
    <li>
      <Link
        href={href}
        // `cn` resuelve los conflictos con la base del botón (`whitespace-nowrap`, tamaños): `buttonVariants` solo
        // concatena, y en el celular el texto de cada atajo debe poder partirse en dos líneas.
        className={cn(
          buttonVariants({ variant: 'dark', size: 'lg' }),
          'min-h-16 w-full flex-col gap-1 px-2 text-center text-sm leading-tight whitespace-normal sm:min-h-12 sm:flex-row sm:gap-2 sm:text-base',
        )}
      >
        <Icon aria-hidden="true" />
        {children}
      </Link>
    </li>
  )
}

/** «10 de octubre, 04:16 h» con «(falló)» si corresponde, o el texto de «nunca». */
function runText(run: OpsRunSummary | null, never: string): string {
  if (!run) return never
  return `${formatLongDateTime(run.at)}${run.status === 'error' ? ' (falló)' : ''}`
}

/** Inicio del panel (especificación 7.2): lo que hay que hacer hoy, a un toque. */
export default async function AdminHomePage() {
  const user = await requirePanelUser()
  const now = new Date()
  const window = homeMatchWindow(now)
  const [matches, pendingNews, runs, shareCards, facebook] = await Promise.all([
    can(user, 'matches:write') ? listClubMatchesBetween(window.from, window.to) : [],
    can(user, 'news:write') ? listPendingNews() : [],
    getSystemRuns(),
    can(user, 'matches:write') && isPanelFeatureOn('legacyShareCards') ? recentShareCards(now) : [],
    can(user, 'social:write') && isPanelFeatureOn('facebook') ? facebookNotices(now) : null,
  ])
  const groups = groupHomeMatches(matches, now)
  const health = systemHealth(runs, now)
  const disk = diskPercent(runs.disk)
  // El partido que hay que atender primero: el más antiguo sin resultado o, si no hay, el próximo de hoy.
  const open = (match: MatchAdminListItem) => match.status !== 'finalizado' && match.status !== 'cancelado'
  const urgentId = (groups.pending.find(open) ?? groups.today.find(open))?.id ?? null
  const nothingToPlay = groups.pending.length + groups.today.length + groups.upcoming.length === 0

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">Inicio</h1>

      <nav aria-label="Accesos rápidos">
        <ul className="grid grid-cols-3 gap-2">
          {can(user, 'news:write') && (
            <QuickLink href="/admin/noticias/nueva" icon={PenLine}>
              Nueva noticia
            </QuickLink>
          )}
          {can(user, 'matches:write') && (
            <QuickLink href="/admin/partidos/jornada" icon={CalendarPlus}>
              Programar jornada
            </QuickLink>
          )}
          {can(user, 'media:write') && (
            <QuickLink href="/admin/medios" icon={ImagePlus}>
              Subir fotos
            </QuickLink>
          )}
        </ul>
      </nav>

      {facebook && (facebook.hasScheduled || facebook.discarded.length > 0) && (
        <div className="grid gap-3">
          {facebook.hasScheduled && <ScheduledNotice notice={facebook.scheduledNotice} />}
          <DiscardedNotice items={facebook.discarded} />
        </div>
      )}

      {can(user, 'matches:write') && (
        <>
          <MatchList
            id="pendientes"
            title="Falta cargar el resultado"
            matches={groups.pending}
            urgentId={urgentId}
          />
          <MatchList id="hoy" title="Partidos de hoy" matches={groups.today} urgentId={urgentId} />
          <MatchList
            id="semana"
            title="Lo que viene hasta el domingo"
            matches={groups.upcoming}
            urgentId={urgentId}
            upcoming
          />
          {nothingToPlay && (
            <section aria-labelledby="sin-partidos" className={cardClass}>
              <h2 id="sin-partidos" className="mb-1 text-lg font-bold">
                Sin partidos esta semana
              </h2>
              <p className="text-neutral-600">
                Cuando la asociación entregue la programación, usa «Programar jornada» para crear los partidos
                de todas las series en un paso.
              </p>
            </section>
          )}
        </>
      )}

      {shareCards.length > 0 && (
        <section aria-labelledby="tarjetas-recientes" className={cardClass}>
          <h2 id="tarjetas-recientes" className="mb-3 text-lg font-bold">
            Tarjetas para redes recientes
          </h2>
          <ShareCards cards={shareCards} />
        </section>
      )}

      {pendingNews.length > 0 && (
        <section aria-labelledby="noticias-pendientes" className={cardClass}>
          <h2 id="noticias-pendientes" className="mb-3 text-lg font-bold">
            Noticias sin publicar
          </h2>
          <ul className="grid gap-1">
            {pendingNews.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/admin/noticias/${item.id}`}
                  className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 underline-offset-4 hover:underline"
                >
                  <span className="font-medium">{item.title}</span>
                  <Badge variant={item.status === 'programada' ? 'soft' : 'neutral'}>
                    {newsStatusLabels[item.status]}
                  </Badge>
                  {item.status === 'programada' && item.publishedAt && (
                    <span className="text-sm text-neutral-600">
                      sale el {formatLongDateTime(item.publishedAt)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="system-heading" className={cardClass}>
        <h2 id="system-heading" className="mb-2 text-lg font-bold">
          Estado del sistema
        </h2>
        <Alert
          variant={health.level === 'ok' ? 'success' : health.level === 'error' ? 'danger' : 'warning'}
          title={health.message}
          className="mb-3"
        />
        <dl className="grid gap-1 text-neutral-600">
          <div className="flex flex-wrap gap-x-2">
            <dt>Versión instalada:</dt>
            <dd className="font-medium text-ink">{env.APP_VERSION}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt>Último respaldo:</dt>
            <dd className="font-medium text-ink">
              {runText(runs.backup, 'todavía no hay respaldos registrados')}
            </dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt>Última prueba de restauración:</dt>
            <dd className="font-medium text-ink">{runText(runs.restoreTest, 'todavía no se ha probado')}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt>Disco del servidor:</dt>
            <dd className="font-medium text-ink">
              {disk === null
                ? 'sin datos todavía'
                : `${disk} % usado (revisado el ${formatLongDateTime(runs.disk?.at ?? '')})`}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
