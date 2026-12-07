import { and, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { mediaAssets, sponsors } from '@/db/schema'
import { QueueAbortedError } from '@/features/media/lib/upload-rules'
import { isLogoVariant, logoToneUrl, logoToneVersion } from '@/features/sponsors/lib/logo-mark'
import { getLogoTone } from '@/features/sponsors/logo-tone'
import { isSponsorVisible } from '@/features/sponsors/queries'
import { isUuid } from '@/lib/form-schemas'
import { requestLogger } from '@/lib/logger'

type Params = { params: Promise<{ id: string; tono: string }> }

const notFound = () =>
  new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' } })

/**
 * `GET /api/logos/[auspiciador]/[blanco|negro|color]?v=<versión>`: el logo de un auspiciador vigente en un
 * solo color, como lo muestra el sitio, o a color con el mismo recorte (al pasar el mouse en la portada). Con la versión vigente se sirve inmutable (Cloudflare lo cachea); sin
 * ella o con una antigua, redirige a la vigente. Solo existe para auspiciadores visibles (la misma regla de
 * la vitrina) y nunca para una imagen marcada con menores. La consulta termina antes de entrar a la cola.
 */
export async function GET(request: Request, { params }: Params) {
  const { id, tono } = await params
  if (!isUuid(id) || !isLogoVariant(tono)) return notFound()
  try {
    const [row] = await db
      .select({ mediaId: mediaAssets.id, variants: mediaAssets.variants })
      .from(sponsors)
      .innerJoin(mediaAssets, eq(mediaAssets.id, sponsors.logoMediaId))
      .where(
        and(eq(sponsors.id, id.toLowerCase()), isSponsorVisible(), eq(mediaAssets.containsMinors, false)),
      )
      .limit(1)
    if (!row?.variants) return notFound()

    const version = logoToneVersion(row.mediaId, row.variants)
    if (new URL(request.url).searchParams.get('v') !== version) {
      return new Response(null, {
        status: 302,
        headers: { Location: logoToneUrl(id.toLowerCase(), tono, version), 'Cache-Control': 'no-store' },
      })
    }
    const image = await getLogoTone({
      mediaId: row.mediaId,
      variants: row.variants,
      tone: tono,
      signal: request.signal,
    })
    if (!image) return notFound()
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(image.bytes.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Cache': image.fromCache ? 'hit' : 'miss',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    // Quien lo pidió se fue antes de su turno en la cola: no se dibujó (y nadie lee la respuesta).
    if (error instanceof QueueAbortedError) return new Response(null, { status: 499 })
    requestLogger(request.headers).error({ err: error }, 'no se pudo generar el logo de un auspiciador')
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
