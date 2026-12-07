import postgres from 'postgres'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { testDb } from './db-urls'
import { cleanSport, createMatch, createSportFixture, type SportFixture } from './fixtures'
import { actAs, ensureTestUsers, invalidatedTags } from './session'

// Álbum del partido: «Subir fotos al álbum» de la ficha, publicar con un toque y el enlace desde el partido.
const { sql } = await import('@/db/client')
const { proxySql } = await import('@/db/proxy-client')
const { abrirAlbumDelPartido } = await import('@/features/matches/actions')
const { publicarAlbum, agregarFotoAlbum } = await import('@/features/gallery/actions')
const { getMatchAlbums } = await import('@/features/gallery/queries')
const { getMatchAlbumAdmin } = await import('@/features/gallery/admin-queries')

const admin = postgres(testDb.adminUrl, { max: 1, onnotice: () => {} })
let f: SportFixture

async function insertPhoto(key: string, containsMinors = false): Promise<string> {
  const [row] = await admin<{ id: string }[]>`
    insert into media_assets (kind, storage_key, mime, bytes, alt_text, contains_minors, width, height, variants)
    values ('imagen', ${key}, 'image/jpeg', 10, ${`Foto ${key}`}, ${containsMinors}, 1200, 800,
      ${admin.json({ master: `${key}.jpg`, webp: [{ width: 640, path: `${key}-640.webp` }] })})
    returning id`
  return row?.id ?? ''
}

async function okId(result: Promise<{ ok: boolean; data?: { id: string }; message?: string }>) {
  const value = await result
  expect(value, value.message).toMatchObject({ ok: true })
  return value.data?.id ?? ''
}

beforeAll(async () => {
  await cleanSport(admin)
  await admin`delete from media_assets where storage_key like 'album-partido-%'`
  await ensureTestUsers()
  f = await createSportFixture(admin)
})

beforeEach(() => actAs('admin'))

afterAll(async () => {
  await cleanSport(admin)
  await admin`delete from media_assets where storage_key like 'album-partido-%'`
  await admin.end()
  await sql.end()
  await proxySql.end()
})

describe('álbum del partido', () => {
  it('«Subir fotos al álbum» crea el álbum en borrador una sola vez, aunque se toque dos veces', async () => {
    const matchId = await createMatch(admin, f, 'album-partido-1')
    const [first, second] = await Promise.all([abrirAlbumDelPartido(matchId), abrirAlbumDelPartido(matchId)])
    expect(first).toMatchObject({ ok: true })
    expect(second).toMatchObject({ ok: true, data: first.ok ? first.data : {} })
    const rows = await admin<{ id: string; is_published: boolean; title: string }[]>`
      select id, is_published, title from albums where match_id = ${matchId}`
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      is_published: false,
      title: expect.stringMatching(/^Honor: Prueba vs Rival/),
    })
    // Un borrador no cambia nada del sitio.
    expect(invalidatedTags()).toEqual([])
    expect(await getMatchAlbumAdmin(matchId)).toMatchObject({
      isPublished: false,
      photos: 0,
      publicPhotos: 0,
    })
  })

  it('publicar exige una foto publicable, toma la portada y enlaza el álbum desde el partido', async () => {
    const matchId = await createMatch(admin, f, 'album-partido-2')
    const albumId = await okId(abrirAlbumDelPartido(matchId))
    expect(await publicarAlbum(albumId, true)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/^Sube al menos una foto/),
    })

    // Una foto con menores no cuenta para publicar ni sale en el sitio.
    const minors = await insertPhoto('album-partido-menores', true)
    await admin`insert into album_items (album_id, media_id, sort_order) values (${albumId}, ${minors}, 0)`
    expect(await publicarAlbum(albumId, true)).toMatchObject({ ok: false })

    const photo = await insertPhoto('album-partido-foto')
    await okId(agregarFotoAlbum(albumId, { mediaId: photo, caption: '', sortOrder: '1' }))
    expect(await getMatchAlbums(matchId)).toEqual([])

    await okId(publicarAlbum(albumId, true))
    expect(invalidatedTags()).toContain('gallery')
    const [album] = await admin<{ is_published: boolean; cover_media_id: string }[]>`
      select is_published, cover_media_id from albums where id = ${albumId}`
    expect(album).toEqual({ is_published: true, cover_media_id: photo })
    expect(await getMatchAlbums(matchId)).toEqual([
      expect.objectContaining({
        id: albumId,
        photoCount: 1,
        cover: expect.objectContaining({ alt: 'Foto album-partido-foto' }),
      }),
    ])
    expect(await getMatchAlbumAdmin(matchId)).toMatchObject({ isPublished: true, photos: 2, publicPhotos: 1 })

    await okId(publicarAlbum(albumId, false))
    expect(await getMatchAlbums(matchId)).toEqual([])
  })

  it('un álbum con menores no se publica sin la confirmación de autorizaciones', async () => {
    const matchId = await createMatch(admin, f, 'album-partido-3')
    const albumId = await okId(abrirAlbumDelPartido(matchId))
    await admin`update albums set contains_minors = true where id = ${albumId}`
    const photo = await insertPhoto('album-partido-menores-ok')
    await okId(agregarFotoAlbum(albumId, { mediaId: photo, caption: '', sortOrder: '0' }))
    expect(await publicarAlbum(albumId, true)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/autorizaciones/),
    })
    const [album] = await admin<
      { is_published: boolean }[]
    >`select is_published from albums where id = ${albumId}`
    expect(album?.is_published).toBe(false)
  })

  it('sin permiso no abre ni publica', async () => {
    const matchId = await createMatch(admin, f, 'album-partido-4')
    actAs('nadie')
    expect(await abrirAlbumDelPartido(matchId)).toMatchObject({ ok: false })
    expect(await admin`select 1 from albums where match_id = ${matchId}`).toHaveLength(0)
  })
})
