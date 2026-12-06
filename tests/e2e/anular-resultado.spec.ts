import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import sharp from 'sharp'
import { adminSql } from './db'
import { ADMIN, login } from './support'

// Un partido de prueba con «Resultado rápido» (y foto) se anula desde su ficha y después se elimina; el álbum
// queda sin partido y sin publicar. Fecha 56: `e2e-clean` borra el partido si la prueba se corta antes.

/** Abre el plegado «Estado, anular y eliminar» de la ficha (si no está abierto). */
async function openStateFold(page: Page) {
  const fold = page.getByRole('main').locator('details', { hasText: 'Estado, anular y eliminar' })
  if ((await fold.getAttribute('open')) === null) await fold.locator('summary').click()
}

test('anula el resultado rápido y elimina el partido, sin borrar el álbum', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'celular', 'Basta con una corrida: es el mismo flujo en el escritorio.')
  const round = 56
  const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
  const photo = path.join(await mkdtemp(path.join(tmpdir(), 'e2e-')), 'e2e-anular.jpg')
  await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#445566' } })
    .jpeg()
    .toFile(photo)

  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.goto('/admin/partidos/nuevo')
  await page.getByRole('combobox', { name: 'Serie' }).selectOption({ label: 'Segunda' })
  await page.getByRole('combobox', { name: 'Visita' }).selectOption({ label: 'Deportivo Los Litres' })
  await page.getByLabel('Día', { exact: true }).fill(day)
  await page.getByLabel('Hora', { exact: true }).fill('15:30')
  await page.getByRole('spinbutton', { name: /^Número de fecha/ }).fill(String(round))
  await page.getByRole('button', { name: 'Programar partido' }).click()
  await expect(page.getByText('Partido programado.')).toBeVisible()

  const sql = adminSql()
  try {
    const [match] = await sql<{ id: string }[]>`
      select id from matches where round_number = ${round} order by created_at desc limit 1`
    const id = match?.id ?? ''
    expect(id).toBeTruthy()

    // Sin resultado no hay nada que anular (todo va plegado en «Estado, anular y eliminar»).
    await page.goto(`/admin/partidos/${id}`)
    await openStateFold(page)
    await expect(page.getByRole('heading', { name: 'Eliminar', level: 2 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Anular resultado', level: 2 })).toHaveCount(0)

    await page.getByRole('link', { name: 'Resultado rápido' }).click()
    await expect(page.getByRole('heading', { name: 'Resultado rápido', level: 1 })).toBeVisible()
    await page
      .getByRole('textbox', { name: /^Goles de / })
      .first()
      .fill('3')
    await page
      .getByRole('textbox', { name: /^Goles de / })
      .last()
      .fill('1')
    await page.locator('input[type="file"]').setInputFiles(photo)
    await expect(page.getByRole('button', { name: /^Elegir el punto focal/ })).toBeVisible()
    await page.getByRole('button', { name: 'Guardar resultado' }).click()
    await expect(page).toHaveURL(new RegExp(`/admin/partidos/${id}`))

    // Finalizado: eliminar lo rechaza, como antes.
    await openStateFold(page)
    await page.getByRole('button', { name: 'Eliminar partido' }).click()
    await page.getByRole('button', { name: 'Sí, eliminar' }).click()
    await expect(page.getByText(/ya tiene resultado cargado y no se elimina/)).toBeVisible()

    await page.getByRole('button', { name: 'Anular resultado' }).click()
    const dialog = page.getByRole('dialog', { name: '¿Anular el resultado de este partido?' })
    await expect(dialog).toContainText('Se borra el 3–1')
    await dialog.getByRole('button', { name: 'Sí, anular' }).click()
    await expect(page.getByText('Resultado anulado. El partido quedó programado.')).toBeVisible()
    await openStateFold(page)
    await expect(page.getByRole('heading', { name: 'Anular resultado', level: 2 })).toHaveCount(0)

    const [annulled] = await sql<{ status: string; home_score: number; album_id: string | null }[]>`
      select status, home_score, album_id from matches where id = ${id}`
    expect(annulled).toMatchObject({ status: 'programado', home_score: 0 })
    const albumId = annulled?.album_id ?? ''
    expect(albumId).toBeTruthy()
    const [audit] = await sql<{ count: number }[]>`
      select count(*)::int as count from audit_log where entity_id = ${id} and action = 'match.result.annul'`
    expect(audit?.count).toBe(1)

    await page.getByRole('button', { name: 'Eliminar partido' }).click()
    await page.getByRole('button', { name: 'Sí, eliminar' }).click()
    await expect(page).toHaveURL(/\/admin\/partidos$/)
    await expect(page.getByText('Partido eliminado.')).toBeVisible()

    const [album] = await sql<{ match_id: string | null; is_published: boolean; items: number }[]>`
      select match_id, is_published, (select count(*)::int from album_items where album_id = albums.id) as items
      from albums where id = ${albumId}`
    expect(album).toEqual({ match_id: null, is_published: false, items: 1 })
    await sql`delete from albums where id = ${albumId}`
  } finally {
    await sql.end()
  }
})
