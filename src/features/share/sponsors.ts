import 'server-only'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { mediaAssets, sponsors } from '@/db/schema'
import { isSponsorVisible } from '@/features/sponsors/queries'
import type { CardSponsor } from './dto'
import { MAX_AFICHE_SPONSORS } from './lib/afiche'
import { shortHash } from './lib/cards'

// Auspiciadores de la franja de las tarjetas con fondo: los activos y vigentes (la misma regla del sitio,
// `isSponsorVisible`), en el orden de la vitrina y hasta `MAX_AFICHE_SPONSORS`. Los logos con menores no
// existen (un logo no se marca así), pero igual se descartan: nada con menores sale del sitio.

async function sponsorRows() {
  return db
    .select({
      id: sponsors.id,
      name: sponsors.name,
      updatedAt: sponsors.updatedAt,
      logoId: mediaAssets.id,
      variants: mediaAssets.variants,
      containsMinors: mediaAssets.containsMinors,
    })
    .from(sponsors)
    .leftJoin(mediaAssets, eq(mediaAssets.id, sponsors.logoMediaId))
    .where(isSponsorVisible())
    .orderBy(asc(sponsors.tier), asc(sponsors.sortOrder), asc(sponsors.name))
    .limit(MAX_AFICHE_SPONSORS)
}

/** Los auspiciadores de la franja, sin tratar (el logo en blanco se hace en la cola). */
export async function loadCardSponsors(): Promise<CardSponsor[]> {
  return (await sponsorRows()).map((row) => ({
    id: row.id,
    name: row.name,
    file: row.containsMinors ? null : (row.variants?.png512 ?? row.variants?.master ?? null),
    image: null,
  }))
}

/** Lo que identifica la franja: si cambia un auspiciador o su logo, cambia la versión de la tarjeta. */
export async function cardSponsorsRevision(): Promise<string> {
  const rows = await sponsorRows()
  return shortHash(rows.map((row) => `${row.id}.${row.updatedAt.getTime()}.${row.logoId ?? ''}`))
}
