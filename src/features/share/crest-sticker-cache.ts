import 'server-only'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { logger } from '@/lib/logger'
import { type CardCrestImage, STICKER_REVISION, stickerCrestImage } from './crest-card'

// Calcomanías de los escudos rivales (afiche P4 y resultado P6), guardadas en `SHARE_CACHE_DIR/calcomanias/`:
// cada escudo se trata una sola vez por revisión, aunque cambie el partido o se regenere la tarjeta. El nombre
// sale del contenido del PNG, así que un escudo reemplazado o reprocesado tiene otro archivo.

/** Lo que ya se trató en este proceso: evita leer el disco para el mismo escudo en cada tarjeta. */
const memory = new Map<string, CardCrestImage>()
const MEMORY_LIMIT = 64

export function stickerCacheDir(cacheDir: string): string {
  return path.join(/* turbopackIgnore: true */ cacheDir, 'calcomanias')
}

export function stickerCacheName(png: Buffer): string {
  return `${createHash('sha256').update(png).digest('hex').slice(0, 24)}-r${STICKER_REVISION}.json`
}

/**
 * Calcomanía del escudo: desde la memoria o el disco si ya existe; si no, se trata con sharp y se guarda.
 * Corre dentro de la cola de imágenes (`runHeavy`).
 */
export async function cachedStickerCrest(png: Buffer, cacheDir: string): Promise<CardCrestImage | null> {
  const name = stickerCacheName(png)
  const hit = memory.get(name)
  if (hit) return hit
  const dir = stickerCacheDir(cacheDir)
  const file = path.join(/* turbopackIgnore: true */ dir, name)
  const stored = await readFile(file, 'utf8')
    .then((text) => parseSticker(text))
    .catch(() => null)
  if (stored) return remember(name, stored)

  const image = await stickerCrestImage(png)
  if (!image) return null
  try {
    await mkdir(dir, { recursive: true })
    // Se escribe aparte y se renombra: una lectura simultánea nunca ve un archivo a medias.
    const temporary = `${file}.${process.pid}.tmp`
    await writeFile(temporary, JSON.stringify(image))
    await rename(temporary, file)
    await removeOldRevisions(dir)
  } catch (error) {
    logger.warn({ err: error }, 'no se pudo guardar la calcomanía de un escudo')
  }
  return remember(name, image)
}

function parseSticker(text: string): CardCrestImage | null {
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null) return null
  const { src, scale } = value as Record<string, unknown>
  return typeof src === 'string' && src.startsWith('data:image/png;base64,') && typeof scale === 'number'
    ? { src, scale }
    : null
}

function remember(name: string, image: CardCrestImage): CardCrestImage {
  if (memory.size >= MEMORY_LIMIT) {
    const oldest = memory.keys().next().value
    if (oldest !== undefined) memory.delete(oldest)
  }
  memory.set(name, image)
  return image
}

/** Borra las calcomanías de revisiones anteriores (el disco de la VM es chico). */
async function removeOldRevisions(dir: string): Promise<void> {
  const current = `-r${STICKER_REVISION}.json`
  const names = await readdir(dir)
  await Promise.all(
    names
      .filter((name) => name.endsWith('.json') && !name.endsWith(current))
      .map((name) => rm(path.join(/* turbopackIgnore: true */ dir, name), { force: true })),
  )
}
