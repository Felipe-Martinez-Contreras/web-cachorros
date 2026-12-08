// `node scripts/run.mjs reprocess-photos [--dry-run]` (desarrollo) · `node scripts/reprocess-photos.mjs`
// (dentro del contenedor, docs/despliegue.md).
//
// Agrega a las fotos ya subidas las variantes WebP que les faltan según `PHOTO_WIDTHS` (hoy, la de 2560 px
// de la portada). Se puede correr las veces que quieras: solo toca las que tienen variantes de menos.
//
// - Parte del *master* guardado; no lo cambia ni toca las variantes que ya existen (sus URL siguen iguales).
//   Solo escribe los archivos nuevos (`w2560.webp`, o el ancho propio de una foto más angosta) en la misma
//   carpeta y los suma a `variants.webp`.
// - Una foto a la vez y con una pausa entre una y otra: en la e2-micro, cada una cuesta CPU.
// - `--dry-run`: no escribe nada; dice cuántas fotos procesaría y qué anchos les agregaría.
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { and, eq, sql as sqlExpr } from 'drizzle-orm'
import { db, sql } from '@/db/client'
import { mediaAssets } from '@/db/schema'
import { addPhotoVariants, missingPhotoWidths } from '@/lib/images/process'

const fotos = (count: number) => `${count} ${count === 1 ? 'foto' : 'fotos'}`

/** Respiro entre una foto y la siguiente, para que el sitio siga atendiendo. */
const PAUSE_MS = 500

async function reprocess(uploadsDir: string, dryRun: boolean) {
  const rows = await db
    .select({
      id: mediaAssets.id,
      storageKey: mediaAssets.storageKey,
      width: mediaAssets.width,
      variants: mediaAssets.variants,
    })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.kind, 'imagen'), sqlExpr`not (${mediaAssets.variants} ? 'png512')`))

  const pending = rows.flatMap((row) => {
    if (!row.variants || !row.width) return []
    const widths = missingPhotoWidths(row.variants, row.width)
    return widths.length > 0 ? [{ ...row, variants: row.variants, widths }] : []
  })
  const current = rows.length - pending.length

  if (dryRun) {
    for (const row of pending) console.log(`- ${row.id}: agregaría ${row.widths.join(', ')} px`)
    console.log(
      `Prueba en seco: procesaría ${fotos(pending.length)} de ${rows.length} (${current} ya al día). ` +
        'No se cambió nada.',
    )
    return
  }

  let done = 0
  let failed = 0
  for (const [index, row] of pending.entries()) {
    if (index > 0) await sleep(PAUSE_MS)
    const master = await readFile(path.join(uploadsDir, row.variants.master)).catch(() => null)
    if (!master) {
      failed++
      console.warn(`- ${row.id}: no está el archivo ${row.variants.master}; se deja como está.`)
      continue
    }
    const webp = await addPhotoVariants(master, {
      uploadsDir,
      storageKey: row.storageKey,
      variants: row.variants,
      widths: row.widths,
    })
    const [updated] = await db
      .update(mediaAssets)
      .set({ variants: { ...row.variants, webp } })
      // Si alguien la reemplazó mientras tanto, no se pisa.
      .where(and(eq(mediaAssets.id, row.id), eq(mediaAssets.storageKey, row.storageKey)))
      .returning({ id: mediaAssets.id })
    if (!updated) {
      const added = row.widths.map((width) => path.join(uploadsDir, row.storageKey, `w${width}.webp`))
      await Promise.all(added.map((file) => rm(file, { force: true })))
      failed++
      console.warn(`- ${row.id}: cambió mientras se procesaba; se deja como está.`)
      continue
    }
    done++
    console.log(`- ${row.id}: + ${row.widths.join(', ')} px (${done} de ${pending.length})`)
  }
  console.log(`Listo: ${fotos(done)} con variantes nuevas, ${current} ya al día, ${failed} sin cambios.`)
  if (done > 0) console.log('Reinicia la app para que el sitio use las variantes nuevas en vez de su caché.')
}

let exitCode = 0
try {
  const args = process.argv.slice(2)
  const unknown = args.filter((arg) => arg !== '--dry-run')
  if (unknown.length > 0) {
    throw new Error(`Opción desconocida: ${unknown.join(', ')}. Uso: reprocess-photos [--dry-run]`)
  }
  const uploadsDir = path.resolve(process.env.UPLOADS_DIR || './data/uploads')
  await reprocess(uploadsDir, args.includes('--dry-run'))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  exitCode = 1
} finally {
  await sql.end()
}
process.exit(exitCode)
