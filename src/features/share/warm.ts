import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { matches } from '@/db/schema'
import { logger } from '@/lib/logger'
import { getShareImage } from './images'
import type { ShareRequest } from './lib/cards'
import { shareVersionOf } from './queries'

/**
 * La tarjeta que la ficha del partido muestra en este momento: el afiche (4:5) antes del partido y el
 * resultado final (9:16) después. `null` si el partido no existe.
 */
export async function matchPanelCard(matchId: string): Promise<ShareRequest | null> {
  const [row] = await db
    .select({ status: matches.status })
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1)
  if (!row) return null
  return row.status === 'finalizado'
    ? { template: 'foto', id: matchId, format: 'historia' }
    : { template: 'afiche', id: matchId, format: 'vertical' }
}

/**
 * Dibuja en segundo plano (con `after()`, al guardar el partido o su resultado) la tarjeta que muestra su
 * ficha, para que la vista previa ya esté lista al abrirla. Pasa por la misma cola de 1 que la ruta de las
 * tarjetas; si la versión ya está en el disco, no hace nada. Nunca falla hacia afuera: si algo sale mal, la
 * ficha la dibuja al pedir la imagen.
 */
export async function warmMatchCard(matchId: string): Promise<void> {
  try {
    const request = await matchPanelCard(matchId)
    if (!request) return
    const current = await shareVersionOf(request)
    if (!current) return
    await getShareImage(request, current.version)
  } catch (error) {
    logger.warn({ err: error, matchId }, 'no se pudo dibujar la tarjeta del partido en segundo plano')
  }
}
