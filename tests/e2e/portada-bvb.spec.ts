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
