import { CalendarPlus, MapPin } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { connection } from 'next/server'
import { Breadcrumbs } from '@/components/site/page-shell'
import { ShareBar } from '@/components/site/share-bar'
import { buttonVariants } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { AlbumCard } from '@/features/gallery/components/album-card'
import { getMatchAlbums } from '@/features/gallery/queries'
import {
  LiveMatchProvider,
  LiveMatchScore,
  LiveMatchTimeline,
} from '@/features/matches/components/live-match'
import { hasScore, type LineupPlayerDTO, scoreText } from '@/features/matches/dto'
import { livePollBaseMs } from '@/features/matches/live-queries'
import { getMatchDetail, resolveSlugRedirect } from '@/features/matches/public-queries'
import { JsonLd } from '@/features/seo/components/json-ld'
import { sportsEventJsonLd } from '@/features/seo/lib/json-ld'
import { pageMetadata, siteBaseUrl } from '@/features/seo/metadata'
import { matchOgImage, matchOgTemplate } from '@/features/share/lib/cards'
import { lightCrestRevision } from '@/features/share/light-crest'
import { matchdayRevision } from '@/features/share/matchday'
import { env } from '@/lib/env'
import { formatLongDateTime, formatLongDateTimeShown } from '@/lib/format'
import { matchStatusLabels } from '@/lib/labels'

type Props = { params: Promise<{ slug: string }> }

async function loadMatch(slug: string) {
  // Los datos se leen en runtime: sin esto, el build intentaría consultar la base (especificación 3.4).
  await connection()
  const detail = await getMatchDetail(slug)
  if (detail) return detail
  // Dirección antigua de un partido que cambió de slug: se envía a la vigente (3.9).
  const current = await resolveSlugRedirect('match', slug)
  if (current) permanentRedirect(`/partidos/${current}`)
  notFound()
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { match, shareVersion } = await loadMatch((await params).slug)
  const versus = `${match.home.shortName} vs ${match.away.shortName}`
  return pageMetadata({
    title: `${versus}, ${match.seriesName}`,
    description: hasScore(match)
      ? `${scoreText(match)}. ${match.seriesName}, ${match.competitionName}.`
      : `${versus}: ${formatLongDateTime(match.kickoffAt)}. ${match.seriesName}, ${match.competitionName}.`,
    path: `/partidos/${match.slug}`,
    ogImage: matchOgImage(
      match,
      shareVersion,
      `${versus}, ${match.seriesName}`,
      // La previa lleva fotos y auspiciador; el resultado, el escudo del club en un disco blanco.
      matchOgTemplate(match.status) === 'proximo' ? await matchdayRevision() : await lightCrestRevision(),
    ),
  })
}

function PlayerList({ title, players }: { title: string; players: (LineupPlayerDTO & { note?: string })[] }) {
  if (players.length === 0) return null
  return (
    <div className="grid content-start gap-2">
      <h3 className="text-lg font-bold">{title}</h3>
      <ul className="grid gap-1">
        {players.map((player) => (
          <li key={`${player.shirtNumber}:${player.name}`} className="flex min-h-11 items-center gap-3">
            <span className="w-7 text-right font-bold tabular-nums" aria-hidden="true">
              {player.shirtNumber ?? ''}
            </span>
            {player.slug ? (
              <Link href={`/jugadores/${player.slug}`} className="hover:underline hover:underline-offset-4">
                {player.name}
              </Link>
            ) : (
              <span>{player.name}</span>
            )}
            {player.note && <span className="text-meta text-(--muted)">{player.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default async function MatchPage({ params }: Props) {
  const { slug } = await params
  const { match, notes, venue, events, lineup } = await loadMatch(slug)
  const albums = await getMatchAlbums(match.id)
  const title = `${match.home.name} vs ${match.away.name}`
  const off = match.status === 'postergado' || match.status === 'suspendido' || match.status === 'cancelado'
  const upcoming = match.status === 'programado'

  return (
    <LiveMatchProvider match={match} events={events} pollBaseMs={livePollBaseMs()}>
      <article>
        <JsonLd
          data={sportsEventJsonLd(
            { ...match, venue: venue ? { name: venue.name, address: venue.address } : null },
            siteBaseUrl(),
          )}
        />
        <header className="theme-dark">
          <div className="container-site grid grid-cols-1 gap-4 pt-4 pb-10 md:pb-14">
            <Breadcrumbs
              items={[
                { href: '/', label: 'Inicio' },
                { href: `/partidos?serie=${match.seriesSlug}`, label: 'Partidos' },
                { label: `${match.home.shortName} vs ${match.away.shortName}` },
              ]}
            />
            <div className="grid justify-items-center gap-2 text-center">
              <p>
                <span className="font-semibold">{match.seriesName}</span>
                <span className="text-(--muted)">
                  , {match.competitionName}
                  {match.roundLabel && `, ${match.roundLabel}`}
                </span>
              </p>
              <h1 className="sr-only">{title}</h1>
            </div>
            <LiveMatchScore />
            <div className="grid justify-items-center text-center text-(--muted)">
              <time dateTime={match.kickoffAt} className="first-letter:uppercase">
                {formatLongDateTimeShown(match.kickoffAt)}
              </time>
              {match.venue && <p>{match.venue.name}</p>}
            </div>
          </div>
        </header>

        <div className="container-site grid grid-cols-1 max-w-4xl gap-10 py-8 md:py-12">
          {off && (
            <Alert variant="warning" title={`Partido ${matchStatusLabels[match.status].toLowerCase()}`}>
              {notes ?? 'Avisaremos aquí cuando haya novedades.'}
            </Alert>
          )}
          {!off && notes && <p className="text-lg">{notes}</p>}

          <LiveMatchTimeline title="Cronología" />

          {lineup.starters.length + lineup.substitutes.length > 0 && (
            <section aria-labelledby="nomina" className="grid gap-4">
              <h2 id="nomina" className="text-h2 uppercase">
                Nómina de {match.clubSide === 'local' ? match.home.shortName : match.away.shortName}
              </h2>
              <div className="grid gap-6 sm:grid-cols-2">
                <PlayerList title="Titulares" players={lineup.starters} />
                <PlayerList
                  title="Suplentes"
                  players={lineup.substitutes.map((player) => ({
                    ...player,
                    note: hasScore(match) && player.played ? 'entró' : undefined,
                  }))}
                />
              </div>
            </section>
          )}

          {/* El álbum del partido, cuando está publicado y tiene fotos que el sitio puede mostrar. */}
          {albums.length > 0 && (
            <section aria-labelledby="fotos-del-partido" className="grid gap-4">
              <h2 id="fotos-del-partido" className="text-h2 uppercase">
                Fotos del partido
              </h2>
              <div className="grid gap-6 sm:grid-cols-2">
                {albums.map((album) => (
                  <AlbumCard key={album.id} album={album} headingLevel={3} />
                ))}
              </div>
            </section>
          )}

          {venue && (
            <section aria-labelledby="cancha" className="grid gap-3">
              <h2 id="cancha" className="text-h2 uppercase">
                Cancha
              </h2>
              <p className="flex items-start gap-2 text-lg">
                <MapPin aria-hidden="true" className="mt-1 size-5 shrink-0" />
                <span>
                  <span className="font-semibold">{venue.name}</span>
                  {venue.address && <span className="block text-base text-(--muted)">{venue.address}</span>}
                  {venue.notes && <span className="block text-base text-(--muted)">{venue.notes}</span>}
                </span>
              </p>
              {venue.directions && (
                <>
                  <p id="como-llegar" className="font-semibold">
                    Cómo llegar
                  </p>
                  <ul className="flex flex-wrap gap-2" aria-labelledby="como-llegar">
                    {(
                      [
                        ['Google Maps', venue.directions.google],
                        ['Waze', venue.directions.waze],
                        ['Apple Maps', venue.directions.apple],
                      ] as const
                    ).map(([label, href]) => (
                      <li key={label}>
                        <a
                          href={href}
                          rel="noopener noreferrer"
                          target="_blank"
                          className={buttonVariants({ variant: 'outline' })}
                        >
                          {/* La lista ya se llama «Cómo llegar»: el botón dice solo la app, en una línea. */}
                          {label}
                          <span className="sr-only">: cómo llegar (se abre en una pestaña nueva)</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          <section aria-label="Compartir y calendario" className="grid gap-4 border-t border-(--border) pt-6">
            {upcoming && (
              <div>
                <a href={`/api/ics/partido/${match.id}`} className={buttonVariants({ variant: 'dark' })}>
                  <CalendarPlus aria-hidden="true" />
                  Agregar al calendario
                </a>
              </div>
            )}
            <ShareBar
              url={`${env.SITE_URL}/partidos/${match.slug}`}
              title={
                hasScore(match) ? `${scoreText(match)}, ${match.seriesName}` : `${title}, ${match.seriesName}`
              }
            />
          </section>
        </div>
      </article>
    </LiveMatchProvider>
  )
}
