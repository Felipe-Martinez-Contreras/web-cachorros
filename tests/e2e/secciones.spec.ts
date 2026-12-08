import { expect, test } from '@playwright/test'
import { HIDDEN_SECTIONS, isHiddenPath, isSectionHidden, SECTION_PATHS } from '../../src/config/secciones'
import { expectAccessible } from './support'

// Simplificación del sitio: secciones ocultas (`src/config/secciones.ts`) y secciones fusionadas.
const hiddenPaths = [...HIDDEN_SECTIONS].map((key) => SECTION_PATHS[key])

test('las secciones ocultas responden 404 real y ningún enlace del sitio las nombra', async ({
  page,
  request,
}) => {
  for (const path of hiddenPaths) {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status(), `${path} responde 404`).toBe(404)
  }

  for (const path of [
    '/',
    '/partidos/posiciones',
    '/club/la-cancha',
    '/auspiciadores',
    '/contacto',
    '/historia',
  ]) {
    await page.goto(path)
    const hrefs = await page
      .locator('a[href]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
    expect(
      hrefs.filter((href) => isHiddenPath(href)),
      `${path} no enlaza secciones ocultas`,
    ).toEqual([])
  }

  const sitemap = await (await request.get('/sitemap.xml')).text()
  for (const path of hiddenPaths) expect(sitemap, `${path} fuera del sitemap`).not.toContain(`${path}<`)
})

test('con las formativas ocultas, sus series no salen en las pestañas de Partidos ni Plantel', async ({
  page,
}) => {
  test.skip(!isSectionHidden('formativas'), 'la sección formativas está visible')
  for (const path of ['/partidos', '/plantel/honor']) {
    await page.goto(path)
    await expect(page.getByRole('link', { name: 'Honor', exact: true }).first()).toBeVisible()
    await expect(page.locator('main a[href*="formativas"]'), `${path} sin pestaña Formativas`).toHaveCount(0)
  }
})

test('/videos y /apoya-al-club redirigen con 301 a su nueva página', async ({ request }) => {
  // Con socios oculta, /apoya-al-club no redirige a un 404: responde 404 directamente.
  const moved: [string, string][] = [['/videos', '/galeria?vista=videos']]
  if (isSectionHidden('socios')) {
    expect((await request.get('/apoya-al-club', { maxRedirects: 0 })).status()).toBe(404)
  } else moved.push(['/apoya-al-club', '/socios'])
  for (const [from, to] of moved) {
    const response = await request.get(from, { maxRedirects: 0 })
    expect(response.status(), from).toBe(301)
    const location = new URL(response.headers().location ?? '', 'http://localhost')
    expect(`${location.pathname}${location.search}`).toBe(to)
  }
})

test('la galería tiene pestañas Fotos y Videos que se usan con el teclado', async ({ page }) => {
  await page.goto('/galeria')
  const tabs = page.getByRole('navigation', { name: 'Secciones de la galería' })
  await expect(tabs.getByRole('link', { name: 'Fotos' })).toHaveAttribute('aria-current', 'page')

  await tabs.getByRole('link', { name: 'Videos' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/galeria\?vista=videos$/)
  await expect(tabs.getByRole('link', { name: 'Videos' })).toHaveAttribute('aria-current', 'page')
  await expectAccessible(page)
})

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('las pestañas de la galería son enlaces', async ({ page }) => {
    await page.goto('/galeria')
    await page
      .getByRole('navigation', { name: 'Secciones de la galería' })
      .getByRole('link', { name: 'Videos' })
      .click()
    await expect(page).toHaveURL(/\/galeria\?vista=videos$/)
  })
})

test('capturas: el sitio sin «Hazte socio» y /socios con su 404', async ({ page }, testInfo) => {
  test.skip(!isSectionHidden('socios'), 'la sección socios está visible')
  const width = page.viewportSize()?.width ?? testInfo.project.name
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Hazte socio' })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath(`socios-oculta-portada-${width}.png`) })
  if (testInfo.project.name === 'celular') {
    await page.getByRole('button', { name: 'Más' }).click()
    await expect(page.getByRole('heading', { name: 'Menú', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Hazte socio' })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`socios-oculta-menu-${width}.png`) })
    await page.keyboard.press('Escape')
  }
  await page.goto('/socios')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath(`socios-oculta-404-${width}.png`) })
})
