import 'server-only'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { MediaVariants } from '@/db/schema/media'
import { QueueAbortedError } from '@/features/media/lib/upload-rules'
import { monoLogoPng, shareCacheDir } from '@/features/share/images'
import { readMediaFile } from '@/features/share/queries'
import { runHeavy } from '@/lib/heavy-queue'
import { logger } from '@/lib/logger'
import {
  LOGO_TONE_HEIGHT,
  LOGO_TONE_MAX_WIDTH,
  type LogoVariant,
  logoSourceFile,
  logoToneVersion,
} from './lib/logo-mark'

// Logos de auspiciadores en un solo color (blanco o negro) o a color, generados con la misma conversión de las tarjetas
// (`monoLogoPng` con knockout) y guardados en `SHARE_CACHE_DIR/logos/`: cada uno se dibuja una sola vez por
// versión del logo y color. Igual que las vistas previas de escudos: en la VM, dibujar cuesta CPU.

export type LogoToneImage = { bytes: Buffer; fromCache: boolean }

const inFlight = new Map<string, Promise<LogoToneImage | null>>()

function logoToneDir(): string {
  return path.join(/* turbopackIgnore: true */ shareCacheDir(), 'logos')
}

/**
 * El logo en ese color: desde el disco si ya existe; si no, se dibuja en la cola (una sola vez aunque lo
 * pidan varios a la vez) y se guarda. `null` si el logo no tiene archivo o no se puede leer. Con `signal`,
 * si quien lo pidió se fue antes de su turno, no se dibuja (`QueueAbortedError`).
 */
export async function getLogoTone(options: {
  mediaId: string
  variants: MediaVariants
  tone: LogoVariant
  signal?: AbortSignal
}): Promise<LogoToneImage | null> {
  const { mediaId, variants, tone, signal } = options
  const source = logoSourceFile(variants)
  if (!source) return null
  const name = `${mediaId}-${logoToneVersion(mediaId, variants)}-${tone}.png`

  // Se revisa y se anota sin ningún `await` de por medio: dos pedidos iguales nunca dibujan dos veces.
  const running = inFlight.get(name)
  if (running) {
    try {
      const image = await running
      return image ? { bytes: image.bytes, fromCache: true } : null
    } catch (error) {
      if (error instanceof QueueAbortedError) return getLogoTone(options)
      throw error
    }
  }
  const work = drawOnce(name, source, mediaId, tone, signal)
  inFlight.set(name, work)
  try {
    return await work
  } finally {
    inFlight.delete(name)
  }
}

async function drawOnce(
  name: string,
  source: string,
  mediaId: string,
  tone: LogoVariant,
  signal: AbortSignal | undefined,
): Promise<LogoToneImage | null> {
  const file = path.join(/* turbopackIgnore: true */ logoToneDir(), name)
  const cached = await readFile(file).catch(() => null)
  if (cached) return { bytes: cached, fromCache: true }
  // El archivo se lee antes de entrar a la cola; dentro solo se procesa.
  const original = await readMediaFile(source)
  if (!original) return null
  const bytes = await runHeavy(
    async () => {
      const logo = await monoLogoPng(original, {
        height: LOGO_TONE_HEIGHT,
        maxWidth: LOGO_TONE_MAX_WIDTH,
        knockout: true,
        color: tone,
      })
      if (!logo) return null
      await mkdir(path.dirname(file), { recursive: true })
      const temporary = `${file}.${process.pid}.tmp`
      await writeFile(temporary, logo.png)
      await rename(temporary, file)
      await removeOld(mediaId, tone, name)
      return logo.png
    },
    { signal },
  )
  return bytes ? { bytes, fromCache: false } : null
}

/** Borra las versiones anteriores del mismo logo y color (el disco de la VM es chico). */
async function removeOld(mediaId: string, tone: LogoVariant, current: string): Promise<void> {
  try {
    const names = await readdir(logoToneDir())
    await Promise.all(
      names
        .filter((name) => name.startsWith(`${mediaId}-`) && name.endsWith(`-${tone}.png`) && name !== current)
        .map((name) => rm(path.join(logoToneDir(), name), { force: true })),
    )
  } catch (error) {
    logger.warn({ err: error }, 'no se pudieron borrar logos antiguos de un solo color')
  }
}
