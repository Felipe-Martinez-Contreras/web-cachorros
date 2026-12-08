import { expect, type Locator, type Page, type TestInfo, test } from '@playwright/test'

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

  // El del encabezado de la sección (el botón de abajo lleva el mismo texto).
  const link = page.getByRole('link', { name: 'Todas las noticias' }).first()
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
test('el encabezado mide 112 px en escritorio, con el escudo centrado y el bloque blanco', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const header = page.getByRole('banner')
  const desktop = testInfo.project.name === 'escritorio'
  const box = await header.boundingBox()
  expect(box?.height).toBe(desktop ? 112 : 64)

  const crest = header.getByRole('link', { name: /ir al inicio/ })
  const crestBox = await crest.locator('.crest').boundingBox()
  expect(crestBox?.width).toBe(desktop ? 88 : 48)
  // Centrado en la barra: el mismo margen arriba y abajo, sin montarse sobre la foto del carrusel.
  const top = (crestBox?.y ?? 0) - (box?.y ?? 0)
  const bottom = (box?.height ?? 0) - top - (crestBox?.height ?? 0)
  expect(top).toBe(desktop ? 12 : 8)
  expect(bottom).toBe(top)
  const frame = await page.locator('.hero-frame').boundingBox()
  if (frame) expect(frame.y).toBeGreaterThanOrEqual((box?.y ?? 0) + (box?.height ?? 0))
  // En ningún ancho intermedio el escudo sale de la barra.
  if (desktop) {
    for (const width of [768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 })
      // La barra y el escudo se miden en el mismo cuadro, con el ancho nuevo ya aplicado: medidos por
      // separado, el CI llegó a leer la barra antes del cambio y el escudo después.
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
      const { bar, shield } = await page.evaluate(() => {
        const rect = (selector: string) => {
          const box = document.querySelector(selector)?.getBoundingClientRect()
          return { top: box?.top ?? 0, bottom: box?.bottom ?? 0 }
        }
        return {
          bar: rect('header.site-header'),
          shield: rect('header.site-header .site-header-crest .crest'),
        }
      })
      expect(shield.top).toBeGreaterThanOrEqual(bar.top)
      expect(shield.bottom).toBeLessThanOrEqual(bar.bottom)
    }
    await page.setViewportSize({ width: 1280, height: 800 })
  }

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

// PR 4: las noticias.
test('noticias: tres tarjetas grises con categoría y fecha, formas naranjas detrás y el botón abajo', async ({
  page,
}, testInfo) => {
  const shot = await camera(page, testInfo)
  await page.goto('/', { waitUntil: 'load' })
  const news = page.getByRole('region', { name: 'Noticias' })
  const cards = news.getByRole('article')
  const count = await cards.count()
  expect(count).toBeGreaterThan(0)
  expect(count).toBeLessThanOrEqual(3)
  await expect(cards.first()).toHaveCSS('background-color', 'rgb(35, 35, 35)')
  // La fecha corta («06.12.26») se ve; el lector de pantalla oye la fecha completa.
  await expect(cards.first().locator('time [aria-hidden="true"]')).toHaveText(/^\d{2}\.\d{2}\.\d{2}$/)

  // En escritorio, una fila de tres; en el celular, una columna.
  const boxes = await cards.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()))
  if (boxes.length > 1) {
    const [first, second] = boxes
    if (testInfo.project.name === 'celular') expect(second.y).toBeGreaterThan(first.y + first.height - 1)
    else expect(second.y).toBe(first.y)
  }

  // Las formas son decorativas: el lector de pantalla no las encuentra.
  await expect(news.locator('.news-shapes')).toHaveAttribute('aria-hidden', 'true')
  await expect(news.locator('.news-shapes > span')).toHaveCount(3)

  // Debajo, el botón principal «Todas las noticias».
  const button = news.locator('.btn-primary', { hasText: 'Todas las noticias' })
  await expect(button).toHaveAttribute('href', '/noticias')
  expect((await button.boundingBox())?.y ?? 0).toBeGreaterThan(boxes.at(-1)?.y ?? 0)

  // No ensancha la página en el celular (las formas se recortan).
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  // Recorte de la página completa: así el encabezado y la barra fijos no tapan la franja.
  const clip = await news.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return { x: box.x, y: box.y + window.scrollY, width: box.width, height: box.height }
  })
  await page.screenshot({
    path: testInfo.outputPath(`portada-bvb-noticias-${page.viewportSize()?.width}.png`),
    fullPage: true,
    clip,
  })
  await shot('portada')
})

/** Recorte de la página completa de una sección: así el encabezado y la barra fijos no la tapan. */
async function sectionShot(page: Page, testInfo: TestInfo, section: Locator, name: string) {
  const clip = await section.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return { x: box.x, y: box.y + window.scrollY, width: box.width, height: box.height }
  })
  await page.screenshot({
    path: testInfo.outputPath(`portada-bvb-${name}-${page.viewportSize()?.width}.png`),
    fullPage: true,
    clip,
    // Sin el encabezado fijo ni la barra inferior del celular encima de la sección.
    style: '.site-header { position: static !important } nav.fixed { display: none !important }',
  })
}

// PR 5: los partidos.
test('partidos: tarjetas blancas con franja negra, la del próximo más arriba y carrusel con flechas', async ({
  page,
}, testInfo) => {
  const shot = await camera(page, testInfo)
  await page.goto('/', { waitUntil: 'load' })
  const center = page.getByRole('region', { name: 'Partidos', exact: true })
  await expect(center.getByRole('link', { name: 'Calendario' })).toHaveAttribute('href', '/partidos')
  const cards = center.getByRole('article')
  const count = await cards.count()
  expect(count).toBeGreaterThan(0)

  // La franja negra (serie y competencia) y el cuerpo blanco.
  const first = cards.first()
  await expect(first.locator('p').first()).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(first.locator('.theme-light')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  // La competencia va corta y entera: nunca recortada con «…».
  const band = await cards.evaluateAll((items) =>
    items.map((item) => {
      const strip = item.querySelector('p')
      const text = [...(strip?.querySelectorAll('span:not(.sr-only)') ?? [])]
        .filter((span) => span.children.length === 0)
        .map((span) => span.textContent ?? '')
      const clipped = [...(strip?.querySelectorAll('span:not(.sr-only)') ?? [])].some(
        (span) =>
          getComputedStyle(span).textOverflow === 'ellipsis' || span.scrollWidth > span.clientWidth + 1,
      )
      return { text: text.join(' '), clipped }
    }),
  )
  for (const item of band) {
    expect(item.clipped).toBe(false)
    expect(item.text).not.toMatch(/…|\[/)
  }
  // El último resultado: el marcador en itálica gruesa, con el texto para el lector de pantalla.
  const last = center.getByRole('article', { name: /^Último resultado: / })
  if ((await last.count()) > 0) {
    const score = last.locator('.match-tile-score')
    await expect(score).toHaveText(/^\d+–\d+$/)
    await expect(score).toHaveCSS('font-style', 'italic')
    await expect(score).toHaveCSS('font-weight', '900')
  }
  // Un partido por jugar lleva «VS»; «Ver partido» lleva a su página.
  const next = center.getByRole('article', { name: /^Próximo partido: / })
  await expect(next.locator('.match-tile-score')).toHaveText('VS')
  await expect(next.getByRole('link', { name: 'Ver partido' })).toHaveAttribute('href', /^\/partidos\/.+/)

  // La foto de fondo, en blanco y negro y oscurecida.
  const photo = center.locator('.match-band-photo img')
  if ((await photo.count()) > 0) await expect(photo).toHaveCSS('filter', 'grayscale(1) brightness(0.45)')

  if (testInfo.project.name === 'escritorio') {
    // La tarjeta del próximo partido va un poco más arriba que la del último resultado.
    if ((await last.count()) > 0) {
      const lastBox = await last.boundingBox()
      const nextBox = await next.boundingBox()
      expect((lastBox?.y ?? 0) - (nextBox?.y ?? 0)).toBe(28)
    }
    // Con más de tres partidos, carrusel: flechas naranjas a los lados de la barra de avance.
    const following = center.getByRole('button', { name: 'Siguientes' })
    if (count > 3) {
      await expect(following).toBeVisible()
      await expect(following).toHaveCSS('color', 'rgb(242, 116, 5)')
      const previous = center.getByRole('button', { name: 'Anteriores' })
      await expect(previous).toBeDisabled()
      // Tres tarjetas a la vista.
      const list = center.getByRole('list', { name: 'Último resultado y próximos partidos' })
      const listBox = await list.boundingBox()
      const visible = await cards.evaluateAll(
        (items, right) => items.filter((item) => item.getBoundingClientRect().right <= right + 1).length,
        (listBox?.x ?? 0) + (listBox?.width ?? 0),
      )
      expect(visible).toBe(3)
      // Con el teclado: la flecha avanza y habilita la anterior.
      await following.focus()
      await page.keyboard.press('Enter')
      await expect(previous).toBeEnabled()
      await sectionShot(page, testInfo, center, 'partidos-avanzado')
      await previous.click()
      await expect(previous).toBeDisabled()
    } else {
      await expect(following).toHaveCount(0)
    }
  } else {
    // En el celular se desliza con el dedo (scroll-snap) y no ensancha la página.
    const list = center.getByRole('list', { name: 'Último resultado y próximos partidos' })
    await expect(list).toHaveCSS('scroll-snap-type', 'x mandatory')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  }

  await page.evaluate(() => document.fonts.ready)
  await sectionShot(page, testInfo, center, 'partidos')
  await shot('portada')
})

// PR 6: las series.
test('series: recuadros con la camiseta naranja que llevan al plantel, con flechas y barra de avance', async ({
  page,
}, testInfo) => {
  const shot = await camera(page, testInfo)
  await page.goto('/', { waitUntil: 'load' })
  const section = page.getByRole('region', { name: 'Nuestras series' })
  await expect(section.getByRole('link', { name: 'Todo el plantel' })).toHaveAttribute('href', '/plantel')
  const list = section.getByRole('list', { name: 'Series del club' })
  const tiles = list.getByRole('link')
  const count = await tiles.count()
  expect(count).toBeGreaterThan(0)

  // Cada recuadro: fondo #1d1d1d, la camiseta naranja (decorativa) y el nombre, que es su nombre accesible.
  const honor = list.getByRole('link', { name: 'Honor', exact: true })
  await expect(honor).toHaveAttribute('href', '/plantel/honor')
  await expect(honor).toHaveCSS('background-color', 'rgb(29, 29, 29)')
  await expect(honor.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  const senior = list.getByRole('link', { name: /^Senior \d+$/ }).first()
  if ((await senior.count()) > 0) {
    const name = (await senior.locator('.series-tile-name').textContent()) ?? ''
    await expect(senior.locator('svg text')).toHaveText(name.replace(/\D/g, ''))
  }
  // Las diagonales negras en X.
  const diagonals = await honor.evaluate((el) => [
    getComputedStyle(el, '::before').transform,
    getComputedStyle(el, '::after').transform,
  ])
  expect(diagonals.every((transform) => transform.startsWith('matrix(1, 0, '))).toBe(true)

  if (testInfo.project.name === 'escritorio') {
    // Cinco a la vista; con más, flechas naranjas y barra de avance, también con el teclado.
    const following = section.getByRole('button', { name: 'Siguientes' })
    if (count > 5) {
      await expect(following).toHaveCSS('color', 'rgb(242, 116, 5)')
      await following.focus()
      await page.keyboard.press('Enter')
      await expect(section.getByRole('button', { name: 'Anteriores' })).toBeEnabled()
      await sectionShot(page, testInfo, section, 'series-avanzado')
      await section.getByRole('button', { name: 'Anteriores' }).click()
    } else {
      await expect(following).toHaveCount(0)
    }
  } else {
    await expect(list).toHaveCSS('scroll-snap-type', 'x mandatory')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  }

  // Lleva al plantel de la serie.
  await page.evaluate(() => document.fonts.ready)
  await sectionShot(page, testInfo, section, 'series')
  await shot('portada')
  await honor.click()
  await expect(page).toHaveURL(/\/plantel\/honor$/)
})
