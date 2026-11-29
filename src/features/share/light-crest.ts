import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { mediaAssets, teams } from '@/db/schema'
import { shortHash } from './lib/cards'

// Escudo del club para fondo claro (Panel → Rivales → club propio) en las tarjetas con disco blanco
// («Resultado», «¡Gol!», «Resultados del fin de semana» y noticias). Las matchday van sobre negro, sin disco, y
// usan el escudo normal.

/** El escudo para fondo claro del club, o `null` si no se cargó (la tarjeta usa el normal). */
export async function loadLightCrest() {
  const [row] = await db
    .select({ variants: mediaAssets.variants, width: mediaAssets.width, height: mediaAssets.height })
    .from(teams)
    .innerJoin(mediaAssets, eq(mediaAssets.id, teams.crestLightMediaId))
    .where(eq(teams.isOwnClub, true))
    .limit(1)
  return row ?? null
}

/**
 * Entra en la versión de las tarjetas con disco: al subir, cambiar, quitar o reprocesar ese escudo cambia su
 * URL (editar un equipo no sube `share_version`). Vacía si no hay: la versión queda como siempre.
 */
export async function lightCrestRevision(): Promise<string> {
  const crest = await loadLightCrest()
  return crest?.variants ? shortHash([crest.variants.png512 ?? crest.variants.master]) : ''
}
