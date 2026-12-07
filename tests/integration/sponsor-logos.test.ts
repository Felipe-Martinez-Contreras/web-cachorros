import { rm } from 'node:fs/promises'
import postgres from 'postgres'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testDb } from './db-urls'
import { actAs, ensureTestUsers } from './session'

// Logos de auspiciadores en un solo color (`/api/logos` y la vista previa del panel), con el mismo proceso
// de una subida real.
const { sql } = await import('@/db/client')
const { uploadsDir } = await import('@/features/media/files')
const { processImage } = await import('@/lib/images/process')
const { shareCacheDir } = await import('@/features/share/images')
const { getActiveSponsors } = await import('@/features/sponsors/queries')
const route = await import('@/app/api/logos/[id]/[tono]/route')
const adminRoute = await import('@/app/api/admin/logos/[id]/route')

const admin = postgres(testDb.adminUrl, { max: 1, onnotice: () => {} })
const ALT = 'Logo de auspiciador (prueba)'

function getLogo(id: string, tono: string, query = '') {
  return route.GET(new Request(`http://localhost:3000/api/logos/${id}/${tono}${query}`), {
    params: Promise.resolve({ id, tono }),
  })
}

/** Un logo a color: un círculo rojo con una franja blanca adentro (lo claro de adentro queda calado). */
async function logoMedia(): Promise<string> {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      <circle cx="200" cy="200" r="190" fill="#c8102e"/><rect x="60" y="180" width="280" height="40" fill="#ffffff"/>
    </svg>`,
  )
  const processed = await processImage(svg, { uploadsDir: uploadsDir(), kind: 'logo' })
  const [media] = await admin<{ id: string }[]>`
    insert into media_assets (kind, storage_key, mime, bytes, width, height, variants, alt_text)
    values ('imagen', ${processed.storageKey}, ${processed.mime}, ${processed.bytes}, ${processed.width},
      ${processed.height}, ${admin.json(processed.variants)}, ${ALT}) returning id`
  return media?.id ?? ''
}

async function sponsor(slug: string, logoId: string, active = true): Promise<string> {
  const [row] = await admin<{ id: string }[]>`
    insert into sponsors (name, slug, tier, is_active, logo_media_id)
    values (${`Prueba ${slug}`}, ${slug}, 'colaborador', ${active}, ${logoId}) returning id`
  return row?.id ?? ''
}

/** Los colores de los píxeles visibles del PNG: deben ser uno solo. */
async function visibleColors(bytes: ArrayBuffer): Promise<Set<string>> {
  const { data } = await sharp(Buffer.from(bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const colors = new Set<string>()
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) > 0) colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
  }
  return colors
}

let logoId = ''
let visible = ''
let hidden = ''

beforeAll(async () => {
  await rm(shareCacheDir(), { recursive: true, force: true })
  await admin`delete from sponsors where slug like 'logo-prueba-%'`
  await admin`delete from media_assets where alt_text = ${ALT}`
  await ensureTestUsers()
  logoId = await logoMedia()
  visible = await sponsor('logo-prueba-visible', logoId)
  hidden = await sponsor('logo-prueba-oculto', logoId, false)
})

afterAll(async () => {
  await admin`delete from sponsors where slug like 'logo-prueba-%'`
  await admin`delete from media_assets where alt_text = ${ALT}`
  await admin.end()
  await sql.end()
})

describe('logos de un solo color', () => {
  it('la vitrina entrega las dos direcciones versionadas y el tamaño dentro de la caja', async () => {
    const mark = (await getActiveSponsors()).find((row) => row.id === visible)?.mark
    expect(mark?.blanco).toMatch(new RegExp(`^/api/logos/${visible}/blanco\\?v=[a-z0-9]+$`))
    expect(mark?.negro).toMatch(new RegExp(`^/api/logos/${visible}/negro\\?v=[a-z0-9]+$`))
    // Redondo: usa todo el alto de la caja.
    expect(mark?.height).toBe(100)
  })

  it('sin versión redirige a la vigente; con ella, un PNG inmutable de un solo color', async () => {
    const redirect = await getLogo(visible, 'blanco')
    expect(redirect.status).toBe(302)
    const location = redirect.headers.get('Location') ?? ''
    const query = location.slice(location.indexOf('?'))

    const white = await getLogo(visible, 'blanco', query)
    expect(white.status).toBe(200)
    expect(white.headers.get('Content-Type')).toBe('image/png')
    expect(white.headers.get('Cache-Control')).toContain('immutable')
    expect(white.headers.get('X-Cache')).toBe('miss')
    expect(await visibleColors(await white.arrayBuffer())).toEqual(new Set(['255,255,255']))

    const black = await getLogo(visible, 'negro', query)
    expect(await visibleColors(await black.arrayBuffer())).toEqual(new Set(['0,0,0']))

    // La segunda vez sale del disco.
    expect((await getLogo(visible, 'blanco', query)).headers.get('X-Cache')).toBe('hit')
  })

  it('el logo a color tiene la misma medida que el de un solo color y conserva sus colores', async () => {
    const mark = (await getActiveSponsors()).find((row) => row.id === visible)?.mark
    expect(mark?.color).toMatch(new RegExp(`^/api/logos/${visible}/color\\?v=[a-z0-9]+$`))
    const query = (mark?.color ?? '').slice((mark?.color ?? '').indexOf('?'))
    const color = await getLogo(visible, 'color', query)
    expect(color.status).toBe(200)
    const colorBytes = Buffer.from(await color.arrayBuffer())
    const whiteBytes = Buffer.from(await (await getLogo(visible, 'blanco', query)).arrayBuffer())
    const [colorMeta, whiteMeta] = await Promise.all([
      sharp(colorBytes).metadata(),
      sharp(whiteBytes).metadata(),
    ])
    // Se superponen exactos en la misma caja.
    expect([colorMeta.width, colorMeta.height]).toEqual([whiteMeta.width, whiteMeta.height])
    const colors = await visibleColors(
      colorBytes.buffer.slice(colorBytes.byteOffset, colorBytes.byteOffset + colorBytes.byteLength),
    )
    // El rojo del círculo y la franja blanca de adentro (no se cala).
    expect([...colors].some((rgb) => rgb.startsWith('200,16,46'))).toBe(true)
    expect(colors.has('255,255,255')).toBe(true)
    expect((await getLogo(visible, 'gris', query)).status).toBe(404)
  })

  it('la franja clara de adentro queda calada (knockout), no como un bloque', async () => {
    const location = (await getLogo(visible, 'blanco')).headers.get('Location') ?? ''
    const response = await getLogo(visible, 'blanco', location.slice(location.indexOf('?')))
    const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const alphaAt = (x: number, y: number) => data[(y * info.width + x) * 4 + 3] ?? 0
    const middle = Math.round(info.height / 2)
    expect(alphaAt(Math.round(info.width / 2), middle)).toBe(0)
    expect(alphaAt(Math.round(info.width / 2), Math.round(info.height * 0.2))).toBeGreaterThan(200)
  })

  it('no existe para un auspiciador oculto, un color desconocido o una imagen con menores', async () => {
    expect((await getLogo(hidden, 'blanco')).status).toBe(404)
    expect((await getLogo(visible, 'rojo')).status).toBe(404)
    expect((await getLogo('no-es-un-id', 'blanco')).status).toBe(404)
    await admin`update media_assets set contains_minors = true where id = ${logoId}`
    expect((await getLogo(visible, 'blanco')).status).toBe(404)
    expect((await getActiveSponsors()).find((row) => row.id === visible)?.mark).toBeNull()
    await admin`update media_assets set contains_minors = false where id = ${logoId}`
  })

  it('la vista previa del panel pide sesión y muestra el logo en blanco', async () => {
    const get = (id: string) =>
      adminRoute.GET(new Request(`http://localhost:3000/api/admin/logos/${id}`), {
        params: Promise.resolve({ id }),
      })
    await actAs('nadie')
    expect((await get(logoId)).status).toBe(401)
    await actAs('admin')
    const response = await get(logoId)
    expect(response.status).toBe(200)
    expect(await visibleColors(await response.arrayBuffer())).toEqual(new Set(['255,255,255']))
  })
})
