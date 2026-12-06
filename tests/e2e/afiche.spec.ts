import { expect, test } from '@playwright/test'
import { adminSql } from './db'
import { ADMIN, expectAccessible, login } from './support'

// Afiche P4 «Próximo partido»: en la ficha de un partido programado del club, vista previa, descarga de los
// dos formatos (JPEG) y texto sugerido. Los partidos usan fechas desde la 40: `e2e-clean` los borra antes de
// cada corrida.

test('la ficha de un partido programado es simple y ofrece el afiche en 4:5 y 9:16', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === 'celular'
  const round = isMobile ? 52 : 53
  const day = new Date(Date.now() + (isMobile ? 130 : 131) * 86_400_000).toISOString().slice(0, 10)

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
  await sql.end()
  expect(match?.id).toBeTruthy()

  await page.goto(`/admin/partidos/${match?.id}`)
  const section = page.getByRole('region', { name: 'Afiche próximo partido' })
  await expect(section).toBeVisible()

  // Ficha simple: un solo botón principal, solo el afiche (nada de las tarjetas viejas ni Facebook) y, plegados,
  // los datos y el estado.
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'Resultado rápido' })).toBeVisible()
  for (const name of ['Iniciar en vivo', 'Cargar resultado', 'Corregir resultado', /^Ver imagen/]) {
    await expect(main.getByRole('link', { name })).toHaveCount(0)
  }
  for (const name of ['Tarjetas para redes', 'Facebook', 'Tarjeta resultado final']) {
    await expect(main.getByRole('heading', { name, level: 2 })).toHaveCount(0)
  }
  await expect(main.getByText('historias y estados de WhatsApp')).toHaveCount(0)
  // La vista previa se ve al abrir la ficha, sin «Ver imagen».
  const preview = section.getByRole('img', { name: /^Vista previa: Afiche próximo partido/ })
  await expect(preview).toHaveJSProperty('naturalWidth', 1080, { timeout: 30_000 })
  // Plegados y cerrados: al abrirlos aparecen el formulario y el estado.
  const edit = main.locator('details', { hasText: 'Editar datos del partido' })
  await expect(edit).not.toHaveAttribute('open')
  await expect(edit.getByRole('button', { name: 'Guardar', exact: true })).toBeHidden()
  await edit.locator('summary').click()
  await expect(edit.getByRole('combobox', { name: /^Fase/ })).toHaveValue('Cuartos de final')
  const state = main.locator('details', { hasText: 'Estado, anular y eliminar' })
  await state.locator('summary').click()
  await expect(
    state.getByRole('heading', { name: 'Postergar, suspender o cancelar', level: 2 }),
  ).toBeVisible()
  await expect(state.getByRole('button', { name: 'Eliminar partido' })).toBeVisible()
  // Sin resultado no hay nada que anular.
  await expect(state.getByRole('heading', { name: 'Anular resultado', level: 2 })).toHaveCount(0)
  // El texto sugerido (la vista previa repite el título en su texto alternativo).
  const caption = section.getByText(/^PRÓXIMO PARTIDO · Cuartos de final/)
  await expect(caption).toBeVisible()
  await expect(caption).toContainText('Segunda: Cachorros vs Los Litres')
  await expectAccessible(page)

  for (const [label, format, width, height] of [
    ['4:5', 'vertical', 1080, 1350],
    ['9:16', 'historia', 1080, 1920],
  ] as const) {
    const link = section.getByRole('link', { name: `Descargar Afiche próximo partido ${label}` })
    const href = await link.getAttribute('href')
    expect(href).toMatch(new RegExp(`^/api/share/afiche/[0-9a-f-]{36}/${format}\\?v=[0-9a-z]+&descargar=1$`))
    const response = await page.request.get(href ?? '')
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toBe('image/jpeg')
    expect(response.headers()['content-disposition']).toMatch(
      new RegExp(`^attachment; filename="afiche-.+-${format}\\.jpg"$`),
    )
    // Medidas reales del JPEG (marcador SOF0/SOF2).
    const bytes = await response.body()
    let offset = 2
    let size: { width: number; height: number } | null = null
    while (offset < bytes.length && !size) {
      const marker = bytes[offset + 1] ?? 0
      const length = bytes.readUInt16BE(offset + 2)
      if (marker === 0xc0 || marker === 0xc2)
        size = { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) }
      offset += 2 + length
    }
    expect(size).toEqual({ width, height })
  }

  // El afiche no existe en otros formatos.
  const vertical = await section
    .getByRole('link', { name: 'Descargar Afiche próximo partido 4:5' })
    .getAttribute('href')
  const square = (vertical ?? '').replace('/vertical?', '/cuadrado?')
  expect((await page.request.get(square)).status()).toBe(404)
})
