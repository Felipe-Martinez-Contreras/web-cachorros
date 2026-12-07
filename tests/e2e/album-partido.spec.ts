import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { adminSql } from './db'
import { ADMIN, expectAccessible, login } from './support'

// Después del partido, desde el celular: «Subir fotos al álbum» en la ficha crea el álbum del partido, se suben
// varias fotos de una vez, se publica con un toque y la página del partido lo enlaza. Capturas a 375 px.
// Fecha 60: `e2e-clean` borra el partido y su álbum si la prueba se corta antes.

test('sube varias fotos al álbum del partido, lo publica y queda enlazado en el sitio', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'celular', 'El flujo está pensado para el celular.')
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(`album-partido-${name}-375.png`), fullPage: true })
  const round = 60
  const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
  const dir = await mkdtemp(path.join(tmpdir(), 'e2e-'))
  const photos = await Promise.all(
    ['#335577', '#557733', '#773355'].map(async (background, index) => {
      const file = path.join(dir, `e2e-album-${index}.jpg`)
      await sharp({ create: { width: 1600, height: 1200, channels: 3, background } })
        .jpeg()
        .toFile(file)
      return file
    }),
  )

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
    const [match] = await sql<{ id: string; slug: string }[]>`
      select id, slug from matches where round_number = ${round} order by created_at desc limit 1`
    const id = match?.id ?? ''
    expect(id).toBeTruthy()

    // Antes del partido la ficha no ofrece fotos.
    await page.goto(`/admin/partidos/${id}`)
    await expect(page.getByRole('heading', { name: 'Fotos del partido', level: 2 })).toHaveCount(0)

    await page.getByRole('link', { name: 'Resultado rápido' }).click()
    await expect(page.getByRole('heading', { name: 'Resultado rápido', level: 1 })).toBeVisible()
    await page
      .getByRole('textbox', { name: /^Goles de / })
      .first()
      .fill('2')
    await page
      .getByRole('textbox', { name: /^Goles de / })
      .last()
      .fill('0')
    await page.getByRole('button', { name: 'Guardar resultado' }).click()
    await expect(page).toHaveURL(new RegExp(`/admin/partidos/${id}`))

    // 1. Después del partido: sin álbum todavía.
    const section = page.getByRole('region', { name: 'Fotos del partido' })
    await expect(section).toContainText('Todavía no tiene álbum')
    await section.scrollIntoViewIfNeeded()
    await shot('1-ficha')
    await section.getByRole('button', { name: 'Subir fotos al álbum' }).click()

    // 2. El álbum (en borrador) con la subida primero y abierta, y la descripción ya escrita.
    await expect(page).toHaveURL(/\/admin\/galeria\/[^/?]+\?subir=1#subir$/)
    const description = page.getByRole('textbox', { name: /^Descripción de las fotos/ })
    await expect(description).toHaveValue(/^Segunda: .+ vs .+ \(\d{4}-\d{2}-\d{2}\)$/)
    await expect(page.getByText('Sube al menos una foto para publicarlo.')).toBeVisible()
    await expectAccessible(page)
    await shot('2-album')

    await page.locator('input[type="file"]').setInputFiles(photos)
    await page.getByRole('button', { name: 'Subir 3 imágenes' }).click()
    await expect(page.getByText('Se subieron 3 imágenes.')).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('heading', { name: 'Fotos (3)', level: 2 })).toBeVisible()
    await shot('3-subidas')

    // 3. Publicar con un toque.
    await page.getByRole('button', { name: 'Publicar álbum' }).click()
    await expect(page.getByText('Álbum publicado.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Volver a borrador' })).toBeVisible()
    await shot('4-publicado')

    // La ficha del partido lo muestra publicado y enlaza la subida.
    await page.goto(`/admin/partidos/${id}`)
    await expect(section).toContainText('Álbum publicado, con 3 fotos en el sitio')
    await expect(section.getByRole('link', { name: 'Subir fotos al álbum' })).toBeVisible()

    // 4. En el sitio, la página del partido enlaza el álbum.
    await page.goto(`/partidos/${match?.slug}`)
    const publicSection = page.getByRole('region', { name: 'Fotos del partido' })
    await expect(publicSection.getByText('3 fotos')).toBeVisible()
    await publicSection.scrollIntoViewIfNeeded()
    await shot('5-sitio-partido')
    await publicSection.getByRole('link').first().click()
    await expect(page.getByRole('heading', { level: 1, name: /^Segunda: / })).toBeVisible()
    await expectAccessible(page)
  } finally {
    await sql.end()
  }
})
