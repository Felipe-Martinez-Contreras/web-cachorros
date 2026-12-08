import type {
  clubSide,
  competitionKind,
  matchEventType,
  matchPeriod,
  matchResolution,
  matchStatus,
  seriesKind,
  standingsMode,
} from '@/db/schema/enums'
import type { ImageDTO } from '@/lib/images/dto'
import type { LiveEvent } from './lib/live-poll'

// DTOs públicos de partidos: lo mínimo y serializable. Nunca filas de la BD (especificación 3.2).

export type TeamDTO = {
  name: string
  shortName: string
  crest: ImageDTO | null
  /** Solo el club propio: escudo para fondo claro; sin él, se usa `crest` también ahí. */
  crestLight: ImageDTO | null
  isOwnClub: boolean
}

export type MatchVenueDTO = {
  name: string
  /** Enlace «Cómo llegar» (Google Maps), si la cancha tiene coordenadas. */
  directionsUrl: string | null
}

export type MatchDTO = {
  id: string
  slug: string
  seriesName: string
  seriesSlug: string
  competitionName: string
  /** Tipo de competencia: su etiqueta va en la franja de la tarjeta si el nombre es largo. */
  competitionKind: (typeof competitionKind.enumValues)[number]
  roundLabel: string | null
  /** Instante ISO 8601 (UTC). Se formatea siempre en America/Santiago. */
  kickoffAt: string
  status: (typeof matchStatus.enumValues)[number]
  period: (typeof matchPeriod.enumValues)[number]
  periodStartedAt: string | null
  halfLengthMinutes: number
  resolution: (typeof matchResolution.enumValues)[number]
  clubSide: (typeof clubSide.enumValues)[number]
  home: TeamDTO
  away: TeamDTO
  homeScore: number
  awayScore: number
  homePenalties: number | null
  awayPenalties: number | null
  venue: MatchVenueDTO | null
}

export type MatchEventDTO = {
  id: string
  type: (typeof matchEventType.enumValues)[number]
  period: (typeof matchPeriod.enumValues)[number]
  minute: number | null
  stoppageMinute: number | null
  side: 'home' | 'away' | null
  /** Nombre público (los menores van como nombre + inicial). */
  playerName: string | null
  relatedPlayerName: string | null
  comment: string | null
}

export type StandingsRowDTO = {
  position: number
  team: TeamDTO
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  goalDiff: number
  points: number
}

export type StandingsDTO = {
  seriesName: string
  seriesSlug: string
  competitionName: string
  /** Fecha `YYYY-MM-DD` de la última actualización. */
  asOf: string | null
  sourceNote: string | null
  rows: StandingsRowDTO[]
}

/** Jugador en una página pública: el nombre ya viene resuelto para menores; sin ficha no hay enlace. */
export type PlayerRefDTO = { name: string; slug: string | null }

export type LineupPlayerDTO = PlayerRefDTO & { shirtNumber: number | null }

export type MatchDetailDTO = {
  match: MatchDTO
  /** Motivo de una postergación o nota del partido. */
  notes: string | null
  venue: {
    name: string
    address: string | null
    notes: string | null
    directions: { google: string; waze: string; apple: string } | null
  } | null
  events: MatchEventDTO[]
  /** Nómina del club: titulares y suplentes (entraron o no). */
  lineup: { starters: LineupPlayerDTO[]; substitutes: (LineupPlayerDTO & { played: boolean })[] }
  /** Instante ISO de la última modificación (para `dateModified` y el calendario). */
  updatedAt: string
  shareVersion: number
}

export type StandingsGroupDTO = StandingsDTO & {
  groupLabel: string
  mode: (typeof standingsMode.enumValues)[number]
}

export type ScorerDTO = {
  /** Los empates comparten posición. */
  rank: number
  player: PlayerRefDTO
  goals: number
  appearances: number
}

/** Ficha de una serie en la portada. */
export type SeriesCardDTO = { slug: string; name: string; kind: (typeof seriesKind.enumValues)[number] }

export type SportsNavDTO = {
  series: { id: string; slug: string; name: string }[]
  seasons: { id: string; name: string; year: number; isCurrent: boolean }[]
  featuredSeriesSlug: string | null
}

/** Centro de partidos de la portada: el último resultado y los próximos partidos (el en vivo, primero). */
export type MatchCenterDTO = {
  last: MatchDTO | null
  upcoming: MatchDTO[]
}

/** Franja matchday de la portada (5.3), en orden de prioridad. */
export type MatchdayDTO =
  | { kind: 'live'; matches: MatchDTO[] }
  | { kind: 'next'; match: MatchDTO; alsoToday: MatchDTO[] }
  | { kind: 'last'; match: MatchDTO }

/**
 * Estado de un partido en `/api/live/*` (2.6): lo que cambia durante el juego, sin nombres ni escudos (la
 * página ya los tiene). `version` es `share_version`: sube con cada evento, paso o cambio de estado.
 */
export type LiveMatchStateDTO = Pick<
  MatchDTO,
  | 'id'
  | 'slug'
  | 'status'
  | 'period'
  | 'periodStartedAt'
  | 'kickoffAt'
  | 'halfLengthMinutes'
  | 'homeScore'
  | 'awayScore'
  | 'homePenalties'
  | 'awayPenalties'
> & { version: number }

export type LiveMatchDTO = { match: LiveMatchStateDTO; events: LiveEvent[] }

/** Respuestas de `/api/live/current` y `/api/live/[matchId]`. `serverNow` corrige el reloj del celular. */
export type LiveCurrentResponse = { serverNow: string; matches: LiveMatchStateDTO[] }
export type LiveMatchResponse = LiveMatchDTO & { serverNow: string }

/** «Cachorros 1, Los Litres 0»: texto del marcador para lectores de pantalla. */
export function scoreText(match: MatchDTO): string {
  return `${match.home.shortName} ${match.homeScore}, ${match.away.shortName} ${match.awayScore}`
}

/** Hay marcador que mostrar (en vivo o terminado). */
export function hasScore(match: MatchDTO): boolean {
  return match.status === 'en_vivo' || match.status === 'finalizado'
}
