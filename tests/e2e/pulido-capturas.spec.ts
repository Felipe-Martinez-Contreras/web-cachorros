import { expect, type Page, type TestInfo, test } from '@playwright/test'
import { adminSql } from './db'
import { ADMIN, login } from './support'

// Capturas del plan de pulido (docs/planes/pulido.md) a 375 y 1280 px, con los datos del seed: las pantallas
// del sitio y del panel que el plan revisa. Solo leen: no crean ni cambian nada. Sirven de «antes» y, al cerrar
// cada PR del plan, de «después». Quedan en el artefacto `playwright-report` del CI.

/** A 375 px en el celular (el ancho de las capturas «antes»); en escritorio, los 1280 del proyecto. */
async function camera(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === 'celular') await page.setViewportSize({ width: 375, height: 812 })
  return async (name: string, fullPage = true) => {
    const width = page.viewportSize()?.width ?? 0
    await page.screenshot({ path: testInfo.outputPath(`pulido-${name}-${width}.png`), fullPage })
  }
}

test('capturas del sitio para el plan de pulido', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const shot = await camera(page, testInfo)

  const sql = adminSql()
  const [news] = await sql<{ slug: string }[]>`
    select slug from news where status = 'publicada' and title not like 'E2E%'
    order by published_at desc limit 1`
  const [played] = await sql<{ slug: string }[]>`
    select slug from matches where status = 'finalizado' and round_number < 40
    order by kickoff_at desc limit 1`
  const [series] = await sql<{ slug: string }[]>`
    select s.slug from series s
    where s.is_active and exists (select 1 from squad_registrations r where r.series_id = s.id)
    order by s.sort_order limit 1`
  await sql.end()

  const pages: [string, string | undefined][] = [
    ['portada', '/'],
    ['noticias', '/noticias'],
    ['noticia', news && `/noticias/${news.slug}`],
    ['partidos', '/partidos'],
    ['posiciones', '/partidos/posiciones'],
    ['partido', played && `/partidos/${played.slug}`],
    ['plantel', series && `/plantel/${series.slug}`],
    ['historia', '/historia'],
    ['galeria', '/galeria'],
    ['auspiciadores', '/auspiciadores'],
    ['contacto', '/contacto'],
  ]
  for (const [name, path] of pages) {
    if (!path) continue
    // Sin `networkidle`: en las e2e el marcador en vivo consulta cada 2 s (`LIVE_POLL_MS`) y la red nunca queda
    // quieta. Basta con la carga, las fuentes y las imágenes que ya pidió la página.
    await page.goto(path, { waitUntil: 'load' })
    await page.evaluate(async () => {
      await document.fonts.ready
      const pending = [...document.images].filter((img) => img.loading !== 'lazy' && !img.complete)
      await Promise.all(pending.map((img) => img.decode().catch(() => undefined)))
    })
    await shot(name)
  }

  // Los menús, abiertos sobre la portada: «Más» en el celular y «Club» en el escritorio.
  await page.goto('/', { waitUntil: 'load' })
  if (testInfo.project.name === 'celular') {
    await page.getByRole('button', { name: 'Más' }).click()
    await expect(page.getByRole('dialog', { name: 'Más secciones' })).toBeVisible()
    await shot('menu-mas', false)
  } else {
    await page.getByRole('banner').getByRole('button', { name: 'Club' }).click()
    await expect(page.getByRole('banner').getByRole('link', { name: 'La cancha' })).toBeVisible()
    await shot('menu-club', false)
  }
})

test('capturas del panel para el plan de pulido', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const shot = await camera(page, testInfo)

  const sql = adminSql()
  const [played] = await sql<{ id: string }[]>`
    select id from matches where status = 'finalizado' and round_number < 40
    order by kickoff_at desc limit 1`
  const [upcoming] = await sql<{ id: string }[]>`
    select id from matches where status = 'programado' and round_number < 40 and kickoff_at > now()
    order by kickoff_at limit 1`
  await sql.end()

  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await shot('panel-inicio')

  // Los menús del panel: el del usuario y, en el celular, «Más».
  await page.getByRole('button', { name: `Menú de ${ADMIN.name}` }).click()
  await expect(page.getByRole('link', { name: 'Mi cuenta' })).toBeVisible()
  await shot('panel-menu-usuario', false)
  await page.keyboard.press('Escape')
  if (testInfo.project.name === 'celular') {
    await page
      .getByRole('navigation', { name: 'Accesos del panel' })
      .getByRole('button', { name: 'Más' })
      .click()
    await expect(page.getByRole('heading', { name: 'Todos los módulos' })).toBeVisible()
    await shot('panel-menu-mas', false)
    await page.keyboard.press('Escape')
  }

  await page.goto('/admin/partidos')
  await page.waitForLoadState('networkidle')
  await shot('panel-partidos')

  if (played) {
    await page.goto(`/admin/partidos/${played.id}`)
    await page.waitForLoadState('networkidle')
    await shot('panel-ficha-jugado')
    await page.goto(`/admin/partidos/${played.id}/resultado-rapido`)
    await expect(
      page.getByRole('heading', { name: /Resultado rápido|Corregir resultado/, level: 1 }),
    ).toBeVisible()
    await shot('panel-resultado-rapido')
  }
  if (upcoming) {
    await page.goto(`/admin/partidos/${upcoming.id}`)
    await page.waitForLoadState('networkidle')
    await shot('panel-ficha-proximo')
  }

  await page.goto('/admin/partidos/jornada')
  await page.waitForLoadState('networkidle')
  await shot('panel-programar-jornada')
})
