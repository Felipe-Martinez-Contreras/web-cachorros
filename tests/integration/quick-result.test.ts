import { and, eq } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { testDb } from './db-urls'
import { cleanSport, createSportFixture, type SportFixture } from './fixtures'
import { actAs, ensureTestUsers, invalidatedTags } from './session'

const { db, sql } = await import('@/db/client')
const { albumItems, albums, auditLog, matches, mediaAssets } = await import('@/db/schema')
const actions = await import('@/features/matches/actions')
const { getMatchAdmin, getQuickResult } = await import('@/features/matches/admin-queries')

const admin = postgres(testDb.adminUrl, { max: 1, onnotice: () => {} })
let f: SportFixture

const input = (extra: Record<string, unknown> = {}) => ({
  homeScore: '1',
  awayScore: '1',
  homePenalties: '',
  awayPenalties: '',
  photoMediaId: '',
  focalX: 0.5,
  focalY: 0.3,
  focalZoom: 1.2,
  credit: '',
  ...extra,
})

async function newMatch(round: number): Promise<string> {
  const result = await actions.crearPartido({
    competitionId: f.competitionId,
    seriesId: f.seriesId,
    homeTeamId: f.ownTeamId,
    awayTeamId: f.rivalTeamId,
    date: '2026-12-08',
    time: '15:30',
    venueId: '',
    roundNumber: String(round),
    roundLabel: 'Cuartos de final',
    notes: '',
  })
  expect(result, JSON.stringify(result)).toMatchObject({ ok: true })
  return result.ok ? result.data.id : ''
}

async function newPhoto(storageKey: string, containsMinors = false): Promise<string> {
  const [row] = await admin<{ id: string }[]>`
    insert into media_assets (kind, storage_key, mime, bytes, alt_text, contains_minors, width, height, variants)
    values ('imagen', ${storageKey}, 'image/jpeg', 10, 'Foto del partido', ${containsMinors}, 1600, 1200,
      ${admin.json({ master: `${storageKey}/master.jpg`, webp: [{ width: 1600, height: 1200, path: `${storageKey}/1600.webp` }] })})
    returning id`
  return row?.id ?? ''
}

async function readMatch(id: string) {
  const [row] = await db.select().from(matches).where(eq(matches.id, id))
  if (!row) throw new Error('El partido no existe.')
  return row
}

beforeAll(async () => {
  await cleanSport(admin)
  await admin`delete from media_assets where storage_key like 'resultado-rapido-%'`
  f = await createSportFixture(admin)
  await ensureTestUsers()
})

beforeEach(() => actAs('admin'))

afterAll(async () => {
  await cleanSport(admin)
  await admin`delete from media_assets where storage_key like 'resultado-rapido-%'`
  await admin.end()
  await sql.end()
})

describe('resultado rápido', () => {
  it('exige el permiso de partidos', async () => {
    const id = await newMatch(1)
    await actAs('prensa')
    expect(await actions.guardarResultadoRapido(id, input())).toEqual({
      ok: false,
      message: 'No tienes permiso para hacer esto.',
    })
    expect((await readMatch(id)).status).toBe('programado')
  })

  it('la primera vez, el crédito viene con «BF click Fotos»', async () => {
    await actAs('admin')
    expect((await getQuickResult(await newMatch(8)))?.lastCredit).toBe('BF click Fotos')
  })

  it('deja el partido finalizado con el marcador fijo, sin nómina ni goles', async () => {
    const id = await newMatch(2)
    const result = await actions.guardarResultadoRapido(id, input({ homeScore: '2', awayScore: '0' }))
    expect(result).toEqual({ ok: true, data: { id } })
    const match = await readMatch(id)
    expect(match).toMatchObject({
      status: 'finalizado',
      period: 'terminado',
      resolution: 'normal',
      scoreLocked: true,
      homeScore: 2,
      awayScore: 0,
      homePenalties: null,
      awayPenalties: null,
      cardPhotoMediaId: null,
    })
    expect(match.finishedAt).not.toBeNull()
    expect(match.shareVersion).toBeGreaterThan(1)
    expect(invalidatedTags().length).toBeGreaterThan(0)
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, id), eq(auditLog.action, 'match.result.quick')))
    expect(audit).toMatchObject({ action: 'match.result.quick' })
    expect(JSON.stringify(audit?.meta)).not.toMatch(/Cachorros|Rival/)
  })

  it('guarda los penales solo con empate', async () => {
    const id = await newMatch(3)
    const rejected = await actions.guardarResultadoRapido(
      id,
      input({ homeScore: '2', awayScore: '1', homePenalties: '4', awayPenalties: '3' }),
    )
    expect(rejected).toMatchObject({
      ok: false,
      fieldErrors: { homePenalties: ['Los penales solo se cargan si el partido terminó empatado.'] },
    })
    expect((await readMatch(id)).status).toBe('programado')

    expect(
      await actions.guardarResultadoRapido(id, input({ homePenalties: '4', awayPenalties: '3' })),
    ).toMatchObject({ ok: true })
    expect(await readMatch(id)).toMatchObject({
      resolution: 'penales',
      homeScore: 1,
      awayScore: 1,
      homePenalties: 4,
      awayPenalties: 3,
    })

    // Corregido a un empate sin penales: los penales se borran.
    expect(await actions.guardarResultadoRapido(id, input())).toMatchObject({ ok: true })
    expect(await readMatch(id)).toMatchObject({
      resolution: 'normal',
      homePenalties: null,
      awayPenalties: null,
    })
  })

  it('pone la foto en el álbum del partido con su encuadre y crédito, sin duplicar al repetir', async () => {
    const id = await newMatch(4)
    const photo = await newPhoto('resultado-rapido-1')
    const values = input({
      photoMediaId: photo,
      focalX: 0.4,
      focalY: 0.25,
      focalZoom: 1.45,
      credit: 'Ana Pérez',
    })
    expect(await actions.guardarResultadoRapido(id, values)).toMatchObject({ ok: true })
    expect(await actions.guardarResultadoRapido(id, values)).toMatchObject({ ok: true })

    const match = await readMatch(id)
    expect(match.cardPhotoMediaId).toBe(photo)
    const [media] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, photo))
    expect(media).toMatchObject({ focalX: 0.4, focalY: 0.25, focalZoom: 1.45, credit: 'Ana Pérez' })

    const linked = await db.select().from(albums).where(eq(albums.matchId, id))
    expect(linked).toHaveLength(1)
    expect(linked[0]).toMatchObject({ isPublished: false })
    expect(match.albumId).toBe(linked[0]?.id)
    const items = await db
      .select()
      .from(albumItems)
      .where(eq(albumItems.albumId, linked[0]?.id ?? ''))
    expect(items.map((item) => item.mediaId)).toEqual([photo])
    expect(invalidatedTags()).toContain('gallery')

    // El crédito queda como el último usado para el próximo partido.
    const next = await getQuickResult(await newMatch(5))
    expect(next?.lastCredit).toBe('Ana Pérez')
    expect((await getQuickResult(id))?.photo).toMatchObject({
      id: photo,
      src: '/media/resultado-rapido-1/1600.webp',
      focalZoom: 1.45,
    })

    // Sin foto, la tarjeta deja de usarla (la foto sigue en el álbum).
    expect(await actions.guardarResultadoRapido(id, input())).toMatchObject({ ok: true })
    expect((await readMatch(id)).cardPhotoMediaId).toBeNull()
    expect(await db.select().from(albumItems).where(eq(albumItems.mediaId, photo))).toHaveLength(1)
  })

  it('acepta una foto con menores (la tarjeta sale sin ella) y rechaza una que no existe', async () => {
    const id = await newMatch(6)
    const minors = await newPhoto('resultado-rapido-menores', true)
    expect(await actions.guardarResultadoRapido(id, input({ photoMediaId: minors }))).toMatchObject({
      ok: true,
    })
    expect((await readMatch(id)).cardPhotoMediaId).toBe(minors)

    expect(
      await actions.guardarResultadoRapido(
        id,
        input({ photoMediaId: '01a15f15-bb07-7e50-b715-4482a6b29aef' }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { photoMediaId: ['Esa foto ya no está en la biblioteca. Súbela de nuevo.'] },
    })
  })

  it('no carga resultado en un partido cancelado', async () => {
    const id = await newMatch(7)
    await admin`update matches set status = 'cancelado' where id = ${id}`
    expect(await actions.guardarResultadoRapido(id, input())).toMatchObject({ ok: false })
    expect((await readMatch(id)).status).toBe('cancelado')
  })
})

describe('anular resultado y eliminar', () => {
  it('deja programado un partido con resultado rápido, sin marcador ni penales, y lo registra', async () => {
    const id = await newMatch(9)
    const photo = await newPhoto('resultado-rapido-anular')
    const values = input({ homePenalties: '4', awayPenalties: '3', photoMediaId: photo, credit: 'E2E' })
    expect(await actions.guardarResultadoRapido(id, values)).toMatchObject({ ok: true })

    await actAs('prensa')
    expect(await actions.anularResultado(id)).toMatchObject({ ok: false })
    await actAs('admin')
    const before = (await readMatch(id)).shareVersion
    expect(await actions.anularResultado(id)).toEqual({ ok: true, data: { id } })
    const match = await readMatch(id)
    expect(match).toMatchObject({
      status: 'programado',
      period: 'previa',
      homeScore: 0,
      awayScore: 0,
      homePenalties: null,
      awayPenalties: null,
      resolution: 'normal',
      scoreLocked: false,
      finishedAt: null,
    })
    expect(match.shareVersion).toBeGreaterThan(before)
    expect(invalidatedTags()).toContain(`match:${id}`)
    const [audit] = await db
      .select({ summary: auditLog.summary })
      .from(auditLog)
      .where(and(eq(auditLog.entityId, id), eq(auditLog.action, 'match.result.annul')))
    expect(audit?.summary).toBe('Anuló el resultado 1–1')
    // La foto sigue en el álbum.
    const [album] = await db.select().from(albums).where(eq(albums.matchId, id))
    expect(
      await db
        .select()
        .from(albumItems)
        .where(eq(albumItems.albumId, album?.id ?? '')),
    ).toHaveLength(1)

    expect((await getMatchAdmin(id))?.hasEvents).toBe(false)
    // Ya no hay resultado que anular.
    expect(await actions.anularResultado(id)).toMatchObject({ ok: false })

    // Eliminar funciona aunque tenga álbum y foto de tarjeta: el álbum queda sin partido, sin publicar.
    await db
      .update(albums)
      .set({ isPublished: true })
      .where(eq(albums.id, album?.id ?? ''))
    expect(await actions.eliminarPartido(id)).toEqual({ ok: true, data: { id } })
    expect(await db.select().from(matches).where(eq(matches.id, id))).toHaveLength(0)
    const [orphan] = await db
      .select()
      .from(albums)
      .where(eq(albums.id, album?.id ?? ''))
    expect(orphan).toMatchObject({ matchId: null, isPublished: false })
    expect(
      await db
        .select()
        .from(albumItems)
        .where(eq(albumItems.albumId, album?.id ?? '')),
    ).toHaveLength(1)
    expect(invalidatedTags()).toContain('gallery')
    await db.delete(albums).where(eq(albums.id, album?.id ?? ''))
  })

  it('no anula un partido con eventos ni uno que no terminó', async () => {
    const id = await newMatch(10)
    expect(await actions.anularResultado(id)).toEqual({
      ok: false,
      message: 'Este partido no tiene un resultado que anular.',
    })
    expect(await actions.guardarResultadoRapido(id, input({ homeScore: '2', awayScore: '0' }))).toMatchObject(
      {
        ok: true,
      },
    )
    await admin`insert into match_events (match_id, type, period, minute, team_id)
      values (${id}, 'gol', 'primer_tiempo', 10, ${f.ownTeamId})`
    // La ficha no muestra el botón.
    expect((await getMatchAdmin(id))?.hasEvents).toBe(true)
    const result = await actions.anularResultado(id)
    expect(result).toMatchObject({ ok: false })
    expect(result.ok ? '' : result.message).toMatch(/no se anula/)
    expect(await readMatch(id)).toMatchObject({ status: 'finalizado', homeScore: 2 })
    // Y eliminar mantiene su protección.
    expect(await actions.eliminarPartido(id)).toMatchObject({ ok: false })
  })
})
