import Link from 'next/link'
import { ClubImage } from '@/components/site/club-image'
import { Rail } from '@/components/site/rail'
import { cn } from '@/lib/cn'
import { formatMatchDate } from '@/lib/format'
import type { ImageDTO } from '@/lib/images/dto'
import { hasScore, type MatchCenterDTO, type MatchDTO, scoreText } from '../dto'
import { competitionTag } from '../lib/competition-tag'
import { livePollBaseMs } from '../live-queries'
import { LiveMatchProvider } from './live-match'
import { MatchCenterScore } from './match-center-board'
import { LiveBadge, matchNote, TeamCrest } from './scoreboard'

export const MATCH_CENTER_ID = 'partidos'

type Slot = 'last' | 'current' | 'upcoming'

const TITLES: Record<Slot, string> = {
  last: 'Último resultado',
  current: 'Próximo partido',
  upcoming: 'Partido',
}

/** «Dom 6 dic · 16:00» */
function kickoffText(match: MatchDTO): string {
  const text = formatMatchDate(match.kickoffAt)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** El marcador en itálica gruesa (con los penales debajo, si hubo) o «VS» si aún no se juega. */
function Middle({ match }: { match: MatchDTO }) {
  if (!hasScore(match)) {
    return (
      <span aria-hidden="true" className="match-tile-score">
        VS
      </span>
    )
  }
  const penalties =
    match.resolution === 'penales' && match.homePenalties !== null && match.awayPenalties !== null
  return (
    <span className="grid justify-items-center gap-1">
      <span className="sr-only">{scoreText(match)}.</span>
      <span aria-hidden="true" className="match-tile-score">
        {match.homeScore}–{match.awayScore}
      </span>
      {penalties && (
        <span className="text-sm font-bold">
          ({match.homePenalties}–{match.awayPenalties} pen.)
        </span>
      )}
    </span>
  )
}

/**
 * Tarjeta de partido de la portada (docs/diseno/maqueta-portada): franja negra con la serie y la competencia,
 * y el cuerpo blanco con la fase, la fecha, la cancha, los escudos enfrentados y «Ver partido».
 */
function MatchTile({ match, slot }: { match: MatchDTO; slot: Slot }) {
  const live = match.status === 'en_vivo'
  const note = matchNote(match)
  // La nota de penales ya va bajo el marcador.
  const extraNote = match.resolution === 'penales' ? null : note
  const tag = competitionTag(match.competitionName, match.competitionKind)
  return (
    <article
      aria-label={`${live ? 'En vivo' : TITLES[slot]}: ${match.home.shortName} contra ${match.away.shortName}`}
      className="match-tile grid h-full grid-cols-1 grid-rows-[auto_1fr]"
    >
      <p className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-sm font-extrabold tracking-[0.03em] md:text-[0.9375rem]">
        <span className="shrink-0">{match.seriesName}</span>
        {/* Corta y sin «…» (`competitionTag`); el lector de pantalla oye el nombre completo. */}
        {tag === match.competitionName ? (
          <span className="min-w-0 text-right text-balance">{tag}</span>
        ) : (
          <span className="min-w-0 text-right text-balance">
            <span aria-hidden="true">{tag}</span>
            <span className="sr-only">{match.competitionName}</span>
          </span>
        )}
      </p>
      <div className="theme-light grid grid-cols-1 content-start justify-items-center px-4 pt-5 pb-6 text-center md:px-5 md:pt-6 md:pb-7">
        {live && <LiveBadge className="mb-2" />}
        <h3 className="match-tile-phase">{match.roundLabel ?? TITLES[slot]}</h3>
        <p className="mt-1 font-bold md:text-[1.0625rem]">
          <time dateTime={match.kickoffAt}>{kickoffText(match)}</time>
        </p>
        {match.venue && (
          <p className="mt-1.5 text-sm text-(--muted) md:text-[0.9375rem]">{match.venue.name}</p>
        )}
        <div className="mt-5 grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
          <TeamCrest team={match.home} size="lg" className="justify-self-start" />
          {live ? (
            // En vivo: el marcador se pone al día con el polling, sin recargar.
            <LiveMatchProvider match={match} pollBaseMs={livePollBaseMs()}>
              <MatchCenterScore />
            </LiveMatchProvider>
          ) : (
            <Middle match={match} />
          )}
          <TeamCrest team={match.away} size="lg" className="justify-self-end" />
        </div>
        <p className="mt-2 flex w-full justify-between gap-3 text-sm font-extrabold md:text-[0.9375rem]">
          <span className="text-left text-pretty">{match.home.shortName}</span>
          <span className="text-right text-pretty">{match.away.shortName}</span>
        </p>
        {extraNote && <p className="mt-2 text-sm text-(--muted)">{extraNote}</p>}
        <Link href={`/partidos/${match.slug}`} className="match-tile-button mt-5">
          Ver partido
        </Link>
      </div>
    </article>
  )
}

/**
 * Centro de partidos de la portada al estilo bvb.de: sobre una foto en blanco y negro oscurecida, el último
 * resultado y los próximos partidos de todas las series en tarjetas blancas; la del próximo partido va un
 * poco más arriba. Con más de tres, carrusel con las flechas naranjas y la barra de avance; en el celular se
 * desliza con el dedo (`scroll-snap`) y abre en el próximo partido.
 */
export function MatchCenter({ center, image }: { center: MatchCenterDTO; image: ImageDTO | null }) {
  const slots: { slot: Slot; match: MatchDTO }[] = [
    ...(center.last ? [{ slot: 'last' as const, match: center.last }] : []),
    ...center.upcoming.map((match, index) => ({
      slot: index === 0 ? ('current' as const) : ('upcoming' as const),
      match,
    })),
  ]
  // Sin tarjetas vacías («no hay…»): sin partidos, la sección no aparece.
  if (slots.length === 0) return null
  const currentIndex = slots.findIndex((item) => item.slot === 'current')
  const carousel = slots.length > 3
  return (
    <section id={MATCH_CENTER_ID} aria-labelledby="partidos-titulo" className="match-band theme-dark">
      {/* [DECIDIR: foto propia de la cancha para el centro de partidos. Default: la foto principal de la portada] */}
      <div aria-hidden="true" className="match-band-photo">
        {image && <ClubImage image={image} alt="" sizes="100vw" className="size-full object-cover" />}
      </div>

      <div className="container-site relative grid grid-cols-1 gap-6 md:gap-8">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 id="partidos-titulo" className="text-section">
            Partidos
          </h2>
          <Link href="/partidos" className="section-link">
            Calendario
          </Link>
        </div>
        <Rail
          label="Último resultado y próximos partidos"
          // En el celular abre en el próximo partido, con el último resultado y el siguiente asomando.
          startIndex={currentIndex > 0 ? currentIndex : undefined}
          controls={carousel}
          look="bvb"
          listClassName={cn(
            'md:items-start md:gap-6 lg:gap-7',
            carousel
              ? 'md:pt-7'
              : cn(
                  'md:mx-0 md:grid md:overflow-visible md:pt-7 md:pb-0',
                  slots.length === 3 && 'md:grid-cols-3',
                  slots.length === 2 && 'md:mx-auto md:w-full md:max-w-4xl md:grid-cols-2',
                  slots.length === 1 && 'md:mx-auto md:w-full md:max-w-md',
                ),
          )}
        >
          {slots.map(({ slot, match }) => (
            <li
              key={match.id}
              className={cn(
                'shrink-0 snap-center',
                slots.length > 1 ? 'w-[82%] sm:w-[60%]' : 'w-full',
                carousel
                  ? 'md:w-[calc((100%-3rem)/3)] md:snap-start lg:w-[calc((100%-3.5rem)/3)]'
                  : 'md:w-auto',
                // La tarjeta del próximo partido, un poco más arriba (como en la maqueta).
                slot === 'current' && slots.length > 1 && 'md:-mt-7',
              )}
            >
              <MatchTile match={match} slot={slot} />
            </li>
          ))}
        </Rail>
      </div>
    </section>
  )
}
