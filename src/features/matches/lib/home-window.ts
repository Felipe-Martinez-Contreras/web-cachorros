import { formatDayMonth, fromIsoDate, toIsoDate } from '@/lib/format'
import { startOfSantiagoDay } from './countdown'

/** Días hacia atrás en que un partido sin resultado sigue apareciendo en Inicio. */
export const PENDING_RESULT_DAYS = 7

/**
 * Ventana de partidos de Inicio del panel (especificación 7.2): desde hace una semana (para lo que quedó
 * sin resultado) hasta el final del domingo que viene, en días de Santiago.
 */
export function homeMatchWindow(now: Date): { from: Date; today: Date; tomorrow: Date; to: Date } {
  // Día de la semana en Santiago: 0 = domingo.
  const weekday = fromIsoDate(toIsoDate(now)).getUTCDay()
  const daysUntilSunday = (7 - weekday) % 7
  return {
    from: startOfSantiagoDay(now, -PENDING_RESULT_DAYS),
    today: startOfSantiagoDay(now),
    tomorrow: startOfSantiagoDay(now, 1),
    to: startOfSantiagoDay(now, daysUntilSunday + 1),
  }
}

type HomeMatch = { kickoffAt: Date; status: string }

/** Reparte los partidos de la ventana en lo que hay que hacer con cada uno. */
export function groupHomeMatches<T extends HomeMatch>(matches: readonly T[], now: Date) {
  const { today, tomorrow } = homeMatchWindow(now)
  const open = (match: T) => match.status !== 'finalizado' && match.status !== 'cancelado'
  return {
    /** Ya debieron jugarse (antes de hoy) y todavía no tienen resultado. */
    pending: matches.filter((match) => open(match) && match.kickoffAt < today),
    today: matches.filter((match) => match.kickoffAt >= today && match.kickoffAt < tomorrow),
    upcoming: matches.filter((match) => match.kickoffAt >= tomorrow),
  }
}

type JornadaMatch = HomeMatch & {
  clubSide: 'local' | 'visita' | 'ninguno'
  homeTeamId: string
  awayTeamId: string
  homeShortName: string
  awayShortName: string
}

export type Jornada<T> = {
  /** `AAAA-MM-DD_<rivalId>`: la misma clave de jornada que las tarjetas. */
  key: string
  /** Un partido de la jornada, para el encabezado (día, cancha). */
  first: T
  /** Nombre corto del rival; `null` si el club no juega (partido entre dos rivales). */
  rival: string | null
  clubSide: 'local' | 'visita' | 'ninguno'
  matches: T[]
}

/**
 * Agrupa los partidos por jornada (pulido, PR 5): mismo día de Santiago y mismo rival, en el orden en que
 * llegan (por hora). Un partido entre dos rivales va solo.
 */
export function groupByJornada<T extends JornadaMatch>(matches: readonly T[]): Jornada<T>[] {
  const groups = new Map<string, Jornada<T>>()
  for (const match of matches) {
    const own = match.clubSide !== 'ninguno'
    const rivalId = match.clubSide === 'local' ? match.awayTeamId : match.homeTeamId
    const rival = match.clubSide === 'local' ? match.awayShortName : match.homeShortName
    const key = own
      ? `${toIsoDate(match.kickoffAt)}_${rivalId}`
      : `${toIsoDate(match.kickoffAt)}_${match.homeTeamId}_${match.awayTeamId}_${match.kickoffAt.toISOString()}`
    const group = groups.get(key)
    if (group) group.matches.push(match)
    else
      groups.set(key, {
        key,
        first: match,
        rival: own ? rival : null,
        clubSide: match.clubSide,
        matches: [match],
      })
  }
  return [...groups.values()]
}

/** Encabezado de una jornada: «sáb 12 dic · Visita vs Las Diucas · Cancha Las Diucas» (Inicio y Partidos). */
export function jornadaHeading<T extends JornadaMatch & { venueName: string | null }>(
  jornada: Jornada<T>,
): string {
  const { first } = jornada
  const against = jornada.rival
    ? `${jornada.clubSide === 'local' ? 'Local' : 'Visita'} vs ${jornada.rival}`
    : `${first.homeShortName} vs ${first.awayShortName}`
  return [formatDayMonth(first.kickoffAt), against, first.venueName].filter(Boolean).join(' · ')
}
