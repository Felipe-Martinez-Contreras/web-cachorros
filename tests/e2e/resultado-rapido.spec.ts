import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { adminSql } from './db'
import { ADMIN, expectAccessible, login } from './support'

// «Resultado rápido» en el celular: marcador empatado con penales, foto con punto focal y zoom, y la descarga
// de la P6 «Resultado final» en 9:16 (solo historias). Fecha 54: `e2e-clean` borra el partido, su álbum y la foto.

test('carga el resultado rápido con penales y foto, y descarga la tarjeta', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'celular', 'La pantalla está pensada para el celular.')
  const round = 54
  const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
  const photo = path.join(await mkdtemp(path.join(tmpdir(), 'e2e-')), 'e2e-resultado.jpg')
  await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#556677' } })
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
  await page.getByRole('combobox', { name: /^Fase/ }).selectOption('Cuartos de final')
  await page.getByRole('button', { name: 'Programar partido' }).click()
  await expect(page.getByText('Partido programado.')).toBeVisible()

  const sql = adminSql()
  const [match] = await sql<{ id: string }[]>`
    select id from matches where round_number = ${round} order by created_at desc limit 1`
  expect(match?.id).toBeTruthy()

  await page.goto(`/admin/partidos/${match?.id}`)
  await page.getByRole('link', { name: 'Resultado rápido' }).click()
  await expect(page.getByRole('heading', { name: 'Resultado rápido', level: 1 })).toBeVisible()

  // Los penales aparecen solo con el marcador empatado.
  const home = page.getByRole('textbox', { name: /^Goles de / }).first()
  const away = page.getByRole('textbox', { name: /^Goles de / }).last()
  // Con − / + no hace falta el teclado: + desde vacío pone 1; − no baja de 0.
  const plusHome = page.getByRole('button', { name: /^Sumar uno a / }).first()
  await plusHome.click()
  await plusHome.click()
  await expect(home).toHaveValue('2')
  await page
    .getByRole('button', { name: /^Sumar uno a / })
    .nth(1)
    .click()
  await expect(away).toHaveValue('1')
  await expect(page.getByRole('textbox', { name: /^Penales de / })).toHaveCount(0)
  await home.fill('1')
  await page
    .getByRole('textbox', { name: /^Penales de / })
    .first()
    .fill('4')
  await page
    .getByRole('textbox', { name: /^Penales de / })
    .last()
    .fill('3')

  await page.getByRole('textbox', { name: 'Crédito de la foto' }).fill('E2E Fotógrafa')
  await page.locator('input[type="file"]').setInputFiles(photo)
  const focal = page.getByRole('button', { name: /^Elegir el punto focal/ })
  await expect(focal).toBeVisible()
  await focal.click({ position: { x: 40, y: 30 } })
  await page.getByRole('slider', { name: /^Acercar/ }).fill('1.4')
  await expect(page.getByText('Acercar: 140 %')).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Guardar resultado' }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/partidos/${match?.id}`))
  const section = page.getByRole('region', { name: 'Tarjeta resultado final' })
  await expect(section).toBeVisible()
  const caption = section.getByText(/^RESULTADO FINAL · Cuartos de final/)
  await expect(caption).toContainText('(penales 4 – 3)')
  await expect(caption).toContainText('Foto: E2E Fotógrafa')

  const [saved] = await sql<
    {
      status: string
      resolution: string
      score_locked: boolean
      focal_zoom: number
      album_id: string | null
    }[]
  >`
    select m.status, m.resolution, m.score_locked, a.focal_zoom, m.album_id
    from matches m join media_assets a on a.id = m.card_photo_media_id where m.id = ${match?.id ?? ''}`
  await sql.end()
  expect(saved).toMatchObject({ status: 'finalizado', resolution: 'penales', score_locked: true })
  expect(saved?.focal_zoom).toBeCloseTo(1.4)
  expect(saved?.album_id).toBeTruthy()

  // La P6 se publica solo en historias: no se ofrece el 4:5.
  await expect(section.getByRole('link', { name: 'Descargar Resultado final con foto 4:5' })).toHaveCount(0)
  const href = await section
    .getByRole('link', { name: 'Descargar Resultado final con foto 9:16' })
    .getAttribute('href')
  expect(href).toMatch(/^\/api\/share\/foto\/[0-9a-f-]{36}\/historia\?v=[0-9a-z]+&descargar=1$/)
  const response = await page.request.get(href ?? '')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toBe('image/jpeg')
  const meta = await sharp(await response.body()).metadata()
  expect({ width: meta.width, height: meta.height }).toEqual({ width: 1080, height: 1920 })
  expect((await page.request.get((href ?? '').replace('/historia?', '/vertical?'))).status()).toBe(404)
})
