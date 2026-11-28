import { isContentMarker } from '@/lib/markers'

/** Lo que el palmarés necesita de un título (`HonourDTO`). */
type HonourLike = { name: string; year: number | null; competitionName: string | null }

export type HonourGroup = { competition: string; count: number; years: number[] }

/**
 * Palmarés de la portada: los títulos agrupados por competición (o por su nombre si no la tiene), la de
 * más títulos primero y los años en orden. Un marcador (`[COMPLETAR]`) no es un título cargado.
 */
export function groupHonours(honours: readonly HonourLike[]): HonourGroup[] {
  const groups = new Map<string, HonourGroup>()
  for (const honour of honours) {
    if (isContentMarker(honour.name)) continue
    const competition =
      honour.competitionName && !isContentMarker(honour.competitionName)
        ? honour.competitionName
        : honour.name
    const group = groups.get(competition) ?? { competition, count: 0, years: [] }
    group.count += 1
    if (honour.year !== null) group.years.push(honour.year)
    groups.set(competition, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, years: [...group.years].sort((a, b) => a - b) }))
    .sort((a, b) => b.count - a.count || a.competition.localeCompare(b.competition, 'es'))
}
