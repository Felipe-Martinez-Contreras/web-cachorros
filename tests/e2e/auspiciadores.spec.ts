import { expect, test } from '@playwright/test'
import {
  ADMIN,
  expectAccessible,
  login,
  openModule,
  uniqueIp,
  useOwnIp,
  waitForMail,
  waitForMailMatching,
  waitForTurnstile,
} from './support'

test('vitrina por nivel con enlaces que cuentan clics, y reporte del mes en el panel', async ({
  page,
  request,
}, testInfo) => {
  await page.goto('/auspiciadores')
  await expect(page.getByRole('heading', { level: 1, name: 'Auspiciadores' })).toBeVisible()
  await expect(page.locator('#nivel-principal')).toBeVisible()
  const web = page.getByRole('link', { name: /^Sitio web de Ferretería El Roble/ })
  await expect(web).toHaveAttribute('href', '/r/auspiciador/ferreteria-el-roble?a=web')
  await expect(web).toHaveAttribute('rel', 'noopener sponsored')
  await expectAccessible(page)

  // El enlace cuenta y redirige; no se sigue la redirección (example.com no es parte de la prueba).
  const response = await request.get('/r/auspiciador/ferreteria-el-roble?a=web', { maxRedirects: 0 })
  expect(response.status()).toBe(302)
  expect(response.headers().location).toBe('https://example.com/ferreteria-el-roble')

  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await openModule(page, 'Auspiciadores', testInfo.project.name === 'celular')
  await page
    .getByRole('navigation', { name: 'Secciones de Auspiciadores' })
    .getByRole('link', { name: 'Reporte de clics' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Reporte de clics' })).toBeVisible()
  await expect(
    page.getByRole('heading', { level: 3, name: /^Ferretería El Roble \(ejemplo\): \d+ clics$/ }),
  ).toBeVisible()
  await expectAccessible(page)

  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Exportar CSV' }).click()
  expect((await download).suggestedFilename()).toMatch(/^clics-auspiciadores-\d{4}-\d{2}\.csv$/)
})

test('crear un auspiciador lo muestra en la vitrina; uno vencido se oculta solo', async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name} ${Date.now()}`
  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await openModule(page, 'Auspiciadores', testInfo.project.name === 'celular')
  await page.getByRole('link', { name: 'Nuevo auspiciador' }).click()
  await page.getByRole('textbox', { name: 'Nombre' }).fill(`E2E Auspiciador ${stamp}`)
  await page.getByRole('combobox', { name: 'Nivel' }).selectOption('colaborador')
  await page.getByRole('textbox', { name: /^Sitio web/ }).fill('https://example.com/e2e')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page).toHaveURL(/\/admin\/auspiciadores$/)

  await page.goto('/auspiciadores')
  await expect(page.getByRole('heading', { level: 3, name: `E2E Auspiciador ${stamp}` })).toBeVisible()

  // Con una vigencia ya terminada, desaparece de la vitrina.
  await page.goto('/admin/auspiciadores')
  await page.getByRole('link', { name: `E2E Auspiciador ${stamp}` }).click()
  await page.getByRole('textbox', { name: /^Vigente hasta/ }).fill('2020-12-31')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: `E2E Auspiciador ${stamp}` })
      .getByText('Vencido'),
  ).toBeVisible()
  await page.goto('/auspiciadores')
  await expect(page.getByRole('heading', { level: 3, name: `E2E Auspiciador ${stamp}` })).toHaveCount(0)
})

test('el formulario de interés llega a la bandeja de auspicios', async ({ page, request }, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`
  const sender = { business: `E2E Comercio ${stamp}`, email: `e2e-auspicio-${stamp}@cachorros.test` }
  await useOwnIp(page, uniqueIp(testInfo.project.name))
  await page.goto('/auspiciadores')
  const form = page.getByRole('main')
  await form.getByRole('textbox', { name: 'Comercio o empresa' }).fill(sender.business)
  await form.getByRole('textbox', { name: 'Tu nombre' }).fill('Rosa Díaz')
  await form.getByRole('textbox', { name: 'Correo' }).fill(sender.email)
  await form.getByRole('combobox', { name: /^Nivel que te interesa/ }).selectOption('oficial')
  await form.getByRole('checkbox', { name: /Acepto la política de privacidad/ }).check()
  await waitForTurnstile(page)
  // El servidor exige al menos 3 s desde que se dibujó el formulario.
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Enviar interés' }).click()
  await expect(page.getByRole('status').filter({ hasText: '¡Gracias por tu interés!' })).toBeVisible()

  expect(await waitForMail(request, sender.email)).toContain(`el auspicio de ${sender.business}`)
  expect(await waitForMailMatching(request, `to:auspicios@cachorros.test "${sender.business}"`)).toContain(
    'Nivel de interés: Auspiciador oficial',
  )

  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.goto('/admin/auspiciadores/solicitudes')
  await page.getByRole('link', { name: sender.business }).click()
  await expect(page.getByRole('heading', { level: 1, name: sender.business })).toBeVisible()
  await expectAccessible(page)
})

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('la vitrina muestra los auspiciadores con sus enlaces', async ({ page }) => {
    await page.goto('/auspiciadores')
    await expect(page.getByRole('heading', { level: 3, name: 'Ferretería El Roble (ejemplo)' })).toBeVisible()
    await expect(page.getByRole('link', { name: /^WhatsApp de Minimarket Don Tito/ })).toHaveAttribute(
      'href',
      '/r/auspiciador/minimarket-don-tito?a=whatsapp',
    )
  })
})

/** Dos rectángulos (de `boundingBox`) se tocan. */
const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

test('logos de un solo color en cajas iguales, sin superponerse, y capturas a 375 y 1280 px', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === 'celular'
  if (isMobile) await page.setViewportSize({ width: 375, height: 812 })
  const width = page.viewportSize()?.width ?? 0

  // /auspiciadores: tarjetas oscuras, el logo en blanco arriba y el nombre abajo.
  await page.goto('/auspiciadores')
  const cards = page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3 }) })
  const count = await cards.count()
  expect(count).toBeGreaterThan(1)
  const sizes = new Set<string>()
  for (let index = 0; index < count; index++) {
    const card = cards.nth(index)
    await card.scrollIntoViewIfNeeded()
    const logo = card.locator('img')
    if ((await logo.count()) === 0) continue
    await expect(logo).toHaveAttribute('src', /^\/api\/logos\/[^/]+\/blanco\?v=/)
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true)
    const box = await logo.locator('xpath=..').boundingBox()
    const image = await logo.boundingBox()
    const name = await card.getByRole('heading', { level: 3 }).boundingBox()
    const cardBox = await card.boundingBox()
    if (!box || !image || !name || !cardBox) throw new Error('sin medidas')
    sizes.add(`${Math.round(box.width)}x${Math.round(box.height)}`)
    // El logo queda dentro de su caja y de la tarjeta, y no toca el nombre.
    expect(image.x).toBeGreaterThanOrEqual(box.x - 0.5)
    expect(image.y).toBeGreaterThanOrEqual(box.y - 0.5)
    expect(image.x + image.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
    expect(image.y + image.height).toBeLessThanOrEqual(box.y + box.height + 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width)
    expect(overlaps(image, name)).toBe(false)
  }
  // La misma caja para todos.
  expect(sizes.size).toBe(1)
  await expectAccessible(page)
  await page.screenshot({ path: testInfo.outputPath(`auspiciadores-${width}.png`), fullPage: true })

  // Portada: una fila pareja de logos en negro y el botón debajo, separado.
  await page.goto('/')
  const band = page.getByRole('region', { name: 'Auspiciadores' })
  await band.scrollIntoViewIfNeeded()
  const strip = band.getByRole('list', { name: 'Auspiciadores' })
  const logos = strip.locator('img.sponsor-mark-mono')
  await expect(logos.first()).toHaveAttribute('src', /^\/api\/logos\/[^/]+\/negro\?v=/)
  for (const logo of await logos.all()) {
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true)
  }
  const stripBox = await strip.boundingBox()
  const button = await band.getByRole('link', { name: '¿Quieres auspiciar al club?' }).boundingBox()
  if (!stripBox || !button) throw new Error('sin medidas')
  expect(button.y).toBeGreaterThan(stripBox.y + stripBox.height + 16)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await band.screenshot({ path: testInfo.outputPath(`portada-auspiciadores-${width}.png`) })
})

test('portada: el logo pasa a color y sube al pasar el mouse; lleva al auspiciador en una pestaña nueva', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === 'celular'
  // El destino real (example.com) no es parte de la prueba: se responde aquí, después de pasar por el conteo.
  await page
    .context()
    .route('https://example.com/**', (route) =>
      route.fulfill({ body: 'auspiciador', contentType: 'text/plain' }),
    )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const band = page.getByRole('region', { name: 'Auspiciadores' })
  await band.scrollIntoViewIfNeeded()
  const link = band.getByRole('link', { name: /^Ferretería El Roble.*pestaña nueva/ })
  await expect(link).toHaveAttribute('href', '/r/auspiciador/ferreteria-el-roble')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener sponsored')
  const width = page.viewportSize()?.width ?? 0
  // El logo a color no se pide al cargar la portada.
  await expect(band.locator('img.sponsor-mark-color')).toHaveCount(0)
  await expect
    .poll(() =>
      link
        .locator('img.sponsor-mark-mono')
        .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true)
  await band.screenshot({ path: testInfo.outputPath(`portada-auspiciadores-normal-${width}.png`) })
  if (isMobile) {
    // En el celular no hay hover: el toque lleva al enlace.
    const [popup] = await Promise.all([page.waitForEvent('popup'), link.tap()])
    await expect(popup).toHaveURL('https://example.com/ferreteria-el-roble')
    await popup.close()
    return
  }

  const mark = link.locator('.sponsor-mark')
  await link.hover()
  const color = link.locator('img.sponsor-mark-color')
  await expect(color).toHaveAttribute('src', /^\/api\/logos\/[^/]+\/color\?v=/)
  await expect(link).toHaveAttribute('data-color', 'listo')
  await expect.poll(() => color.evaluate((img) => getComputedStyle(img).opacity)).toBe('1')
  await expect
    .poll(() => link.locator('img.sponsor-mark-mono').evaluate((img) => getComputedStyle(img).opacity))
    .toBe('0')
  // Sube y crece apenas, sin cambiar de lugar en la fila (es una transformación).
  await expect.poll(() => mark.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none')
  const [colorBox, monoBox] = await Promise.all([
    color.boundingBox(),
    link.locator('img.sponsor-mark-mono').boundingBox(),
  ])
  if (!colorBox || !monoBox) throw new Error('sin medidas')
  expect(Math.abs(colorBox.x - monoBox.x)).toBeLessThan(1)
  expect(Math.abs(colorBox.width - monoBox.width)).toBeLessThan(1)
  await band.screenshot({ path: testInfo.outputPath(`portada-auspiciadores-hover-${width}.png`) })

  // Con prefers-reduced-motion cambia el color sin movimiento.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => mark.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
  await expect.poll(() => color.evaluate((img) => getComputedStyle(img).opacity)).toBe('1')

  // /auspiciadores: toda la tarjeta lleva al auspiciador y sube apenas al pasar el mouse.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/auspiciadores')
  const card = page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3, name: /Ferretería El Roble/ }) })
  const cardLink = card.getByRole('link', { name: /^Ferretería El Roble.*pestaña nueva/ })
  await expect(cardLink).toHaveAttribute('href', '/r/auspiciador/ferreteria-el-roble')
  await expect(cardLink).toHaveAttribute('target', '_blank')
  // Sobre el logo de la tarjeta (arriba): ahí lo que recibe el mouse es el enlace extendido del nombre.
  const logoSpot = { x: 40, y: 40 }
  await card.hover({ position: logoSpot })
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none')
  await page.screenshot({ path: testInfo.outputPath(`auspiciadores-hover-${width}.png`) })
  // Un toque en el logo (fuera del nombre) abre el enlace de la tarjeta; los botones siguen siendo propios.
  const [popup] = await Promise.all([page.waitForEvent('popup'), card.click({ position: logoSpot })])
  await expect(popup).toHaveURL('https://example.com/ferreteria-el-roble')
  await popup.close()
  await expect(card.getByRole('link', { name: /^Sitio web de Ferretería El Roble/ })).toHaveAttribute(
    'href',
    '/r/auspiciador/ferreteria-el-roble?a=web',
  )
})

test('el formulario del auspiciador muestra cómo se verá el logo y explica el reporte de clics', async ({
  page,
}, testInfo) => {
  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await openModule(page, 'Auspiciadores', testInfo.project.name === 'celular')
  await page
    .getByRole('link', { name: /^Ferretería El Roble/ })
    .first()
    .click()
  const preview = page.getByRole('figure').filter({ hasText: 'Así se verá en el sitio, sobre fondo oscuro.' })
  await expect(preview.locator('img')).toHaveAttribute('src', /^\/api\/admin\/logos\/[^/]+$/)
  await expect
    .poll(() =>
      preview.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true)
  await expect(page.getByText(/cada clic en ellos se cuenta en el «Reporte de clics»/)).toBeVisible()
  await preview.scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath(`panel-auspiciador-${page.viewportSize()?.width}.png`) })
})
