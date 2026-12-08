import { expect, type Page, type TestInfo, test } from '@playwright/test'

// Portada al estilo bvb.de (docs/diseno/maqueta-portada), PR 1: el lenguaje común. Títulos de sección y menú
// en Archivo ancha, el enlace «Ver todo» naranjo y el botón principal con borde de 3 px y relleno en diagonal.

const ORANGE = 'rgb(242, 116, 5)'

test('los títulos de sección van en Archivo ancha, sin mayúsculas forzadas, con su enlace naranjo', async ({
  page,
}) => {
  await page.goto('/')
  const title = page.getByRole('heading', { level: 2, name: 'Noticias', exact: true })
  const css = await title.evaluate((el) => {
    const style = getComputedStyle(el)
    return { stretch: style.fontStretch, weight: style.fontWeight, transform: style.textTransform }
  })
  expect(css).toEqual({ stretch: '118%', weight: '800', transform: 'none' })

  const link = page.getByRole('link', { name: 'Todas las noticias' })
  const linkCss = await link.evaluate((el) => {
    const style = getComputedStyle(el)
    return { color: style.color, weight: style.fontWeight, transform: style.textTransform }
  })
  expect(linkCss).toEqual({ color: ORANGE, weight: '900', transform: 'uppercase' })
})

test('el botón principal tiene borde de 3 px y su relleno en diagonal llega a ~65 %', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'celular', 'Sin hover en el celular')
  await page.goto('/')
  const button = page.locator('.site-public .btn-primary').first()
  await button.scrollIntoViewIfNeeded()
  expect(await button.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('3px')
  await button.hover()
  // El relleno es un pseudoelemento inclinado; su ancho (sin contar lo que sobra a la izquierda) es ~65 %.
  const fill = await button.evaluate((el) => {
    const before = getComputedStyle(el, '::before')
    return { width: Number.parseFloat(before.width), blend: before.mixBlendMode, box: el.clientWidth }
  })
  expect(fill.blend).toBe('difference')
  const reach = fill.width / fill.box
  expect(reach).toBeGreaterThan(0.6)
  expect(reach).toBeLessThan(0.85)
})

/** Capturas «después» a 375 y 1280 px (quedan en el artefacto `playwright-report` del CI). */
async function camera(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === 'celular') await page.setViewportSize({ width: 375, height: 812 })
  return async (name: string, fullPage = true) => {
    const width = page.viewportSize()?.width ?? 0
    await page.screenshot({ path: testInfo.outputPath(`portada-bvb-${name}-${width}.png`), fullPage })
  }
}

test('capturas de la portada al estilo bvb.de', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const shot = await camera(page, testInfo)
  await page.goto('/', { waitUntil: 'load' })
  await page.evaluate(async () => {
    await document.fonts.ready
    const pending = [...document.images].filter((img) => img.loading !== 'lazy' && !img.complete)
    await Promise.all(pending.map((img) => img.decode().catch(() => undefined)))
  })
  await shot('portada')
  if (testInfo.project.name !== 'celular') {
    const button = page.locator('.site-public .btn-primary').first()
    await button.scrollIntoViewIfNeeded()
    await button.hover()
    await page.waitForTimeout(300)
    const box = await button.boundingBox()
    if (box) {
      await page.screenshot({
        path: testInfo.outputPath(`portada-bvb-boton-hover-${page.viewportSize()?.width}.png`),
        clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 },
      })
    }
  }
})

// PR 2: el encabezado.
test('el encabezado mide 112 px en escritorio, con el escudo grande que sobresale y el bloque blanco', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const header = page.getByRole('banner')
  const desktop = testInfo.project.name === 'escritorio'
  const box = await header.boundingBox()
  expect(box?.height).toBe(desktop ? 112 : 64)

  const crest = header.getByRole('link', { name: /ir al inicio/ })
  const crestBox = await crest.locator('.crest').boundingBox()
  if (desktop) expect(crestBox?.width).toBe(92)
  // Sobresale hacia abajo del encabezado.
  expect((crestBox?.y ?? 0) + (crestBox?.height ?? 0)).toBeGreaterThan(box?.height ?? 0)

  // Las redes del bloque blanco salen de Configuración: Instagram y Facebook, si el club las cargó.
  const instagram = header.getByRole('link', { name: /^Instagram del club/ })
  if (desktop && (await instagram.count()) > 0) await expect(instagram).toBeVisible()

  // El botón «Menú» abre el menú completo, que se cierra con Escape.
  await header.getByRole('button', { name: 'Menú', exact: true }).click()
  const menu = page.getByRole('dialog', { name: 'Menú' })
  await expect(menu.getByRole('link', { name: 'Noticias' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Contacto' })).toBeVisible()
  // «Escríbenos por WhatsApp» cabe en una línea, también a 360 px.
  const whatsapp = menu.getByRole('link', { name: /WhatsApp/ })
  if ((await whatsapp.count()) > 0) expect((await whatsapp.boundingBox())?.height).toBeLessThanOrEqual(48)
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  if (!desktop) {
    // En el celular, «Más» de la barra inferior abre el mismo menú.
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Más' }).click()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
  }
  // Al navegar desde el menú, se cierra.
  await header.getByRole('button', { name: 'Menú', exact: true }).click()
  await menu.getByRole('link', { name: 'Historia' }).click()
  await expect(page).toHaveURL(/\/historia$/)
  await expect(menu).toBeHidden()
})

test('capturas del encabezado y su menú', async ({ page }, testInfo) => {
  const shot = await camera(page, testInfo)
  await page.goto('/', { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await shot('encabezado', false)
  await page.getByRole('banner').getByRole('button', { name: 'Menú', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Menú' })).toBeVisible()
  await page.waitForTimeout(300)
  await shot('menu', false)
})

// PR 3: el carrusel de portada.
test('el carrusel va en un marco con la esquina cortada, el pie abajo a la izquierda y las barras debajo', async ({
  page,
}, testInfo) => {
  const shot = await camera(page, testInfo)
  await page.goto('/', { waitUntil: 'load' })
  const hero = page.getByRole('region', { name: 'Presentación' })
  const frame = hero.locator('.hero-frame')
  expect(await frame.evaluate((el) => getComputedStyle(el).clipPath)).toContain('polygon')
  const frameBox = await frame.boundingBox()
  const width = page.viewportSize()?.width ?? 0
  // Margen lateral: 12 px en el celular y 44 px en escritorio.
  expect(frameBox?.x).toBe(testInfo.project.name === 'celular' ? 12 : 44)

  // La etiqueta inclinada y el título en su caja negra, abajo a la izquierda, pegados al marco.
  const tag = hero.locator('.tag-slant').first()
  await expect(tag).toHaveText(/Desde \d{4}/)
  expect((await tag.boundingBox())?.x).toBe(frameBox?.x)

  // Las barras van debajo del marco; la activa es naranja y más ancha.
  const indicators = hero.getByRole('button', { name: /^Ver la diapositiva / })
  const indicatorBox = await indicators.first().boundingBox()
  expect(indicatorBox?.y ?? 0).toBeGreaterThan((frameBox?.y ?? 0) + (frameBox?.height ?? 0))
  const fill = indicators.first().locator('.bg-accent')
  await expect(fill).toHaveCSS('background-color', ORANGE)

  // Las fotos piden hasta el ancho del marco: a 1280 px con densidad 2, la variante de 2560.
  if (width >= 1024) {
    const sizes = await hero.locator('img').first().getAttribute('sizes')
    expect(sizes).toContain('calc(100vw - 88px)')
  }

  await shot('carrusel-club', false)
  await indicators.nth(1).click()
  await expect(hero.getByRole('group', { name: /^2 de / })).toBeVisible()
  await page.waitForTimeout(300)
  await shot('carrusel-noticia', false)
})
