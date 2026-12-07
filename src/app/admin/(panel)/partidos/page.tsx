import { CalendarDays } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import {
  FilterSelect,
  ListToolbar,
  NewLink,
  PageHeader,
  ResourceList,
  ResourceRow,
} from '@/components/admin/resource-list'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { Pagination } from '@/components/ui/pagination'
import { isPanelFeatureOn } from '@/config/panel'
import { listMatchesAdmin, type MatchListView } from '@/features/matches/admin-queries'
import { groupByJornada, jornadaHeading } from '@/features/matches/lib/home-window'
import { matchResultHref } from '@/features/matches/lib/result-href'
import { sportOptions } from '@/features/series/queries'
import { upcomingJornadas } from '@/features/share/admin-queries'
import { requirePanelUser } from '@/lib/auth/session'
import { isUuid } from '@/lib/form-schemas'
import { formatTime } from '@/lib/format'
import { matchResolutionLabels, matchStatusLabels } from '@/lib/labels'
import { can } from '@/lib/permissions'

export const metadata: Metadata = { title: 'Partidos' }

type Props = {
  searchParams: Promise<{ vista?: string; serie?: string; temporada?: string; pagina?: string }>
}

const VIEWS: { value: MatchListView; label: string }[] = [
  { value: 'proximos', label: 'Por jugar' },
  { value: 'jugados', label: 'Jugados' },
  { value: 'todos', label: 'Todos' },
]

const STATUS_VARIANT = {
  programado: 'neutral',
  en_vivo: 'live',
  finalizado: 'success',
  suspendido: 'soft',
  postergado: 'soft',
  cancelado: 'dark',
} as const

export default async function MatchesListPage({ searchParams }: Props) {
  const user = await requirePanelUser('matches:write')
  const { vista, serie, temporada, pagina } = await searchParams
  // La tarjeta de la jornada es anterior al afiche P4: apagada en el panel (src/config/panel.ts).
  const [options, jornadas] = await Promise.all([
    sportOptions(),
    isPanelFeatureOn('legacyShareCards') ? upcomingJornadas(new Date()) : [],
  ])
  const view = VIEWS.some((item) => item.value === vista) ? (vista as MatchListView) : 'proximos'
  const seasonId = isUuid(temporada) ? temporada : options.currentSeasonId
  const seriesId = isUuid(serie) ? serie : null
  const { items, page, totalPages, total } = await listMatchesAdmin({
    seasonId,
    seriesId,
    view,
    page: Number.parseInt(pagina ?? '1', 10) || 1,
  })
  const now = Date.now()

  return (
    <>
      <PageHeader
        title="Partidos"
        description="Programa los partidos y, después de jugarlos, carga el resultado."
        action={
          <div className="flex flex-wrap gap-2">
            <NewLink href="/admin/partidos/jornada">Programar jornada</NewLink>
            <Link href="/admin/partidos/nuevo" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              Un partido
            </Link>
          </div>
        }
      />
      {jornadas.length > 0 && (
        <section aria-labelledby="jornadas-proximas" className="mb-8 grid gap-3">
          <h2 id="jornadas-proximas" className="text-lg font-bold">
            Jornadas próximas
          </h2>
          <p className="text-neutral-600">
            Los partidos de un mismo día contra el mismo rival, en una sola tarjeta para redes.
          </p>
          <ResourceList label="Jornadas próximas">
            {jornadas.map((jornada) => (
              <ResourceRow
                key={jornada.key}
                title={`${jornada.day} vs ${jornada.rivalName}`}
                href={`/admin/partidos/jornadas/${jornada.key}`}
                subtitle={jornada.series.join(' · ')}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/admin/partidos/jornadas/${jornada.key}#descargar`}
                      className={buttonVariants({ variant: 'outline', size: 'lg' })}
                      aria-label={`Descargar tarjeta de la jornada del ${jornada.day.toLowerCase()} vs ${jornada.rivalName}`}
                    >
                      Descargar tarjeta
                    </Link>
                    {can(user, 'social:write') && isPanelFeatureOn('facebook') && (
                      <Link
                        href={`/admin/partidos/jornadas/${jornada.key}#facebook`}
                        className={buttonVariants({ variant: 'outline', size: 'lg' })}
                        aria-label={`Publicar en Facebook la jornada del ${jornada.day.toLowerCase()} vs ${jornada.rivalName}`}
                      >
                        Publicar en Facebook
                      </Link>
                    )}
                  </div>
                }
              />
            ))}
          </ResourceList>
        </section>
      )}
      <ListToolbar>
        <FilterSelect name="vista" label="Mostrar" value={view} options={VIEWS} />
        <FilterSelect
          name="serie"
          label="Serie"
          value={seriesId ?? ''}
          options={options.series}
          allLabel="Todas las series"
        />
        <FilterSelect name="temporada" label="Temporada" value={seasonId ?? ''} options={options.seasons} />
      </ListToolbar>

      {items.length === 0 ? (
        <EmptyState icon={<CalendarDays aria-hidden="true" />} title="No hay partidos aquí">
          {view === 'proximos'
            ? 'Usa «Programar jornada» para crear en un paso los partidos de varias series contra el mismo rival.'
            : 'Cambia el filtro para ver otros partidos.'}
        </EmptyState>
      ) : (
        <>
          <p className="mb-3 text-sm text-neutral-600">{total === 1 ? '1 partido' : `${total} partidos`}</p>
          {/* Por jornada (día y rival), como Inicio; la fila entera lleva a la ficha y el botón queda solo en lo
              que ya se jugó sin resultado (pulido, PR 8). */}
          <div className="grid gap-6">
            {groupByJornada(items).map((jornada) => {
              const heading = jornadaHeading(jornada)
              return (
                <section key={jornada.key} aria-label={heading} className="grid gap-2">
                  <h2 className="text-sm font-semibold text-neutral-600 first-letter:uppercase">{heading}</h2>
                  <ResourceList label={heading}>
                    {jornada.matches.map((match) => {
                      const played = match.status === 'finalizado'
                      // Ya debería haberse jugado y todavía no tiene resultado.
                      const pending =
                        !played && match.status !== 'cancelado' && match.kickoffAt.getTime() < now
                      return (
                        <ResourceRow
                          key={match.id}
                          title={
                            played
                              ? `${match.seriesName} · ${match.homeShortName} ${match.homeScore} – ${match.awayScore} ${match.awayShortName}`
                              : `${match.seriesName} · ${formatTime(match.kickoffAt)}`
                          }
                          href={`/admin/partidos/${match.id}`}
                          subtitle={match.roundLabel}
                          badges={
                            <>
                              <Badge variant={STATUS_VARIANT[match.status]}>
                                {matchStatusLabels[match.status]}
                              </Badge>
                              {match.resolution !== 'normal' && played && (
                                <Badge variant="outline">{matchResolutionLabels[match.resolution]}</Badge>
                              )}
                              {match.clubSide === 'ninguno' && <Badge variant="outline">Entre rivales</Badge>}
                              {pending && <Badge variant="accent">Falta el resultado</Badge>}
                            </>
                          }
                          actions={
                            pending && (
                              <Link
                                href={matchResultHref(match)}
                                className={buttonVariants({ variant: 'dark', size: 'lg' })}
                              >
                                Resultado rápido
                              </Link>
                            )
                          }
                        />
                      )
                    })}
                  </ResourceList>
                </section>
              )
            })}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            hrefFor={(n) =>
              `/admin/partidos?${new URLSearchParams({
                vista: view,
                ...(seriesId ? { serie: seriesId } : {}),
                ...(seasonId ? { temporada: seasonId } : {}),
                pagina: String(n),
              })}`
            }
            className="mt-6"
          />
        </>
      )}
    </>
  )
}
