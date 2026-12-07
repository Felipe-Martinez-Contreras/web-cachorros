import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { mediaAssets } from '@/db/schema'
import { QueueAbortedError } from '@/features/media/lib/upload-rules'
import { getLogoTone } from '@/features/sponsors/logo-tone'
import { AuthError, requirePermission } from '@/lib/auth/session'
import { isUuid } from '@/lib/form-schemas'
import { requestLogger } from '@/lib/logger'

type Params = { params: Promise<{ id: string }> }

const noStore = { 'Cache-Control': 'private, no-store' }

/**
 * `GET /api/admin/logos/[medio]`: vista previa del formulario de un auspiciador, con el logo elegido en
 * blanco, tal como sale en el sitio sobre fondo oscuro (aunque el auspiciador todavía no esté guardado ni
 * visible). Usa la misma caché en disco que la ruta pública.
 */
export async function GET(request: Request, { params }: Params) {
  try {
    await requirePermission('sponsors:write')
  } catch (error) {
    const status = error instanceof AuthError && error.reason === 'sin_sesion' ? 401 : 403
    return new Response(null, { status, headers: noStore })
  }
  const { id } = await params
  if (!isUuid(id)) return new Response(null, { status: 404, headers: noStore })
  try {
    const [media] = await db
      .select({
        id: mediaAssets.id,
        variants: mediaAssets.variants,
        containsMinors: mediaAssets.containsMinors,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id.toLowerCase()))
      .limit(1)
    const image =
      media?.variants && !media.containsMinors
        ? await getLogoTone({
            mediaId: media.id,
            variants: media.variants,
            tone: 'blanco',
            signal: request.signal,
          })
        : null
    if (!image) return new Response(null, { status: 404, headers: noStore })
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        // La dirección lleva el id del archivo: cambia al elegir otro logo.
        'Cache-Control': 'private, max-age=3600',
        'Content-Type': 'image/png',
        'X-Cache': image.fromCache ? 'hit' : 'miss',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (error instanceof QueueAbortedError) return new Response(null, { status: 499, headers: noStore })
    requestLogger(request.headers).error({ err: error }, 'no se pudo dibujar la vista previa de un logo')
    return new Response(null, { status: 503, headers: noStore })
  }
}
