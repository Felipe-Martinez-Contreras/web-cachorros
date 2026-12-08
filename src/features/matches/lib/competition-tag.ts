import type { competitionKind } from '@/db/schema/enums'
import { competitionKindLabels } from '@/lib/labels'

/** Lo más largo que cabe entero en la franja negra de la tarjeta de partido, junto a la serie, a 360 px. */
export const COMPETITION_TAG_MAX = 22

/**
 * Lo que va en la franja negra de la tarjeta de partido de la portada: el nombre de la competencia si es corto
 * y, si no, su tipo («Campeonato», «Copa», «Regional»…). Nunca se recorta con «…»: el nombre completo queda
 * para el lector de pantalla y la página del partido. Un nombre con un marcador pendiente (`[COMPLETAR: …]`)
 * tampoco sale: se muestra el tipo.
 */
export function competitionTag(name: string, kind: (typeof competitionKind.enumValues)[number]): string {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (clean && clean.length <= COMPETITION_TAG_MAX && !clean.includes('[')) return clean
  return competitionKindLabels[kind]
}
