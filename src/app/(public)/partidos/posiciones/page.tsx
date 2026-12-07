import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { PageHero } from '@/components/site/page-shell'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { SportsNav } from '@/features/matches/components/sports-nav'
import { StandingsTable } from '@/features/matches/components/standings-table'
import { resolveSportsParams, sportsQuery } from '@/features/matches/lib/public-params'
import { getSportsNav, getStandings } from '@/features/matches/public-queries'
import { pageMetadata } from '@/features/seo/metadata'

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: 'Tabla de posiciones',
    description: 'Tabla de posiciones de cada serie del Club Deportivo Los Cachorros.',
    path: '/partidos/posiciones',
  })
}

type Props = { searchParams: Promise<{ serie?: string | string[]; temporada?: string | string[] }> }

export default async function StandingsPage({ searchParams }: Props) {
  // Los datos se leen en runtime: sin esto, el build intentaría consultar la base (especificación 3.4).
  await connection()
  const [params, nav] = await Promise.all([searchParams, getSportsNav()])
  const { series, season } = resolveSportsParams(nav, params)
  const tables = series && season ? await getStandings(series.id, season.id) : []

  return (
    <>
      <PageHero
        crumbs={[
          { href: '/', label: 'Inicio' },
          { href: '/partidos', label: 'Partidos' },
          { label: 'Posiciones' },
        ]}
        title="Tabla de posiciones"
      />
      <div className="container-site grid grid-cols-1 gap-6 pb-8 md:gap-8 md:pb-12">
        {series && season ? (
          <>
            <SportsNav
              nav={nav}
              path="/partidos/posiciones"
              section="posiciones"
              seriesSlug={series.slug}
              season={season}
            />
            {tables.length === 0 ? (
              <EmptyState
                title={`Todavía no hay tabla de ${series.name} para la ${season.name}`}
                action={
                  <Link
                    href={`/partidos${sportsQuery(series.slug, season)}`}
                    className={buttonVariants({ variant: 'outline' })}
                  >
                    Mira los resultados
                  </Link>
                }
              >
                Se publicará cuando comience el campeonato.
              </EmptyState>
            ) : (
              <div className="grid grid-cols-1 gap-10 md:gap-12">
                {tables.map((table) => (
                  <section
                    key={`${table.competitionName}:${table.groupLabel}`}
                    aria-label={`${table.competitionName} ${table.groupLabel}`.trim()}
                    className="grid max-w-4xl grid-cols-1 gap-3"
                  >
                    <h2 className="text-h3">
                      {table.competitionName}
                      {table.groupLabel && `, ${table.groupLabel}`}
                    </h2>
                    <StandingsTable standings={table} />
                  </section>
                ))}
              </div>
            )}
          </>
        ) : (
          <EmptyState title="Todavía no hay tablas publicadas" />
        )}
      </div>
    </>
  )
}
