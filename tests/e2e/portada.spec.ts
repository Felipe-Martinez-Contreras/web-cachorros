import { spawnSync } from 'node:child_process'
import { expect, type Page, test } from '@playwright/test'
import { isSectionHidden } from '../../src/config/secciones'
import { expectAccessible } from './support'

/** Errores de consola y de página: un error de hidratación de React aparece aquí. */
function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'la página no debe tener scroll horizontal').toBeLessThanOrEqual(0)
}

test.describe('portada', () => {
  test('muestra las capas con los datos del seed, sin errores de hidratación', async ({ page }) => {
    const errors = collectErrors(page)
    await page.goto('/')

    await expect(page.locator('html')).toHaveAttribute('lang', 'es-CL')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Los Cachorros')

    // La portada ya no lleva la cuenta regresiva: es la foto del club y las últimas noticias.
    const hero = page.getByRole('region', { name: 'Presentación' })
    await expect(hero.locator('.plate')).toHaveCount(0)

    // Centro de partidos: la serie destacada (Honor), con su último resultado, el próximo partido y el
    // siguiente; cada tarjeta con fecha, cancha y «Ver el partido». Asoma en la primera vista.
    const center = page.getByRole('region', { name: 'Partidos', exact: true })
    await expect(center).toBeInViewport()
    const tabs = center.getByRole('navigation', { name: 'Series del centro de partidos' })
    await expect(tabs.getByRole('link', { name: 'Honor' })).toHaveAttribute('aria-current', 'page')
    // Solo series activas con partidos en la temporada; nunca las formativas mientras estén ocultas.
    await expect(tabs.getByRole('link', { name: 'Formativas' })).toHaveCount(0)
    const cards = center.getByRole('article')
    await expect(cards).toHaveCount(3)
    // La tarjeta central: las placas de la cuenta regresiva (días, horas y minutos), calculadas en el
    // cliente, y la fecha como texto para el lector de pantalla.
    const next = cards.filter({ hasText: 'Próximo partido' })
    await expect(next.getByText(/^Cancha /)).toBeVisible()
    // `\p{L}`: los días y meses llevan tildes («sábado», «miércoles») que `\w` no reconoce.
    await expect(
      next.getByText(/^Comienza el \p{L}+ \d+ de \p{L}+ de \d{4}, \d{2}:\d{2} h\.$/u),
    ).toBeAttached()
    await expect(next.locator('.plate')).toHaveCount(3)
    await expect(next.locator('.plate >> text=/^\\d{2,3}$/').first()).toBeVisible()
    await expect(center.getByRole('link', { name: 'Ver el partido' })).toHaveCount(3)

    // Orden de la fase 3b (el palmarés no aparece: el seed solo trae títulos con marcador).
    const order = await page
      .locator('main section[aria-label]')
      .evaluateAll((sections) => sections.map((section) => section.getAttribute('aria-label')))
    expect(order).toEqual([
      'Presentación',
      'Tabla de posiciones',
      'Noticias',
      // «Hazte socio» sale solo con la sección visible (`src/config/secciones.ts`).
      ...(isSectionHidden('socios') ? [] : ['Hazte socio']),
      'Nuestras series',
      'Galería',
      'Redes sociales',
      'Auspiciadores',
    ])
    await expect(page.getByRole('region', { name: 'Partidos', exact: true })).toBeVisible()
    // Ya no están «Últimos resultados» ni los accesos rápidos; una sección sin datos no aparece.
    for (const name of ['Últimos resultados', 'Accesos rápidos', 'Palmarés']) {
      await expect(page.getByRole('region', { name, exact: true })).toHaveCount(0)
    }
    await expect(page.getByText(/^(Todavía no hay|Aún no hay|No hay) /)).toHaveCount(0)

    // Noticias no repite las del carrusel de la portada.
    const news = page.getByRole('region', { name: 'Noticias' })
    await expect(news.getByRole('article').first()).toBeVisible()
    for (const slide of await hero.getByRole('group').all()) {
      const label = (await slide.getAttribute('aria-label')) ?? ''
      const title = label.replace(/^\d+ de \d+: /, '')
      if (label.startsWith('1 de')) continue
      await expect(news.getByRole('link', { name: title, exact: true })).toHaveCount(0)
    }

    // Socios: la oferta sale de los planes de /socios y el botón es el naranjo «Hazte socio». Con la sección
    // oculta, ni la franja ni el botón del encabezado.
    const membership = page.getByRole('region', { name: 'Hazte socio' })
    if (isSectionHidden('socios')) {
      await expect(membership).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Hazte socio' })).toHaveCount(0)
    } else {
      await expect(membership.getByText(/^\$\d{1,3}(\.\d{3})*$/).first()).toBeVisible()
      await expect(membership.getByRole('link', { name: 'Hazte socio' })).toHaveAttribute('href', '/socios')
    }

    // Nuestras series: una ficha por serie activa, al plantel; sin las formativas (sección oculta).
    const series = page.getByRole('region', { name: 'Nuestras series' })
    await expect(series.getByRole('link', { name: /Honor/ })).toHaveAttribute('href', '/plantel/honor')
    await expect(series.getByRole('link', { name: /Formativas/ })).toHaveCount(0)

    // Galería: álbumes y videos recientes, sin avance automático, y «Ver galería».
    const gallery = page.getByRole('region', { name: 'Galería' })
    await expect(
      gallery.getByRole('list', { name: 'Últimos álbumes y videos' }).getByRole('link').first(),
    ).toBeVisible()
    await expect(gallery.getByRole('link', { name: 'Ver galería' })).toHaveAttribute('href', '/galeria')
    await expect(page.getByRole('region', { name: 'Redes sociales' }).getByRole('listitem')).toHaveCount(6)
    // Los logos están bajo el pliegue y son `loading="lazy"`: se cargan al acercarse.
    const sponsors = page.getByRole('region', { name: 'Auspiciadores' })
    await sponsors.scrollIntoViewIfNeeded()
    await expect(sponsors.getByRole('img', { name: /Ferretería El Roble/ })).toBeVisible()

    // La fila del club está en la mini-tabla.
    const table = page.getByRole('table')
    await expect(table.getByRole('row', { name: /Cachorros/ })).toHaveAttribute('aria-current', 'true')

    // Lo no confirmado se ve marcado, nunca inventado.
    await expect(
      page.getByRole('contentinfo').getByText(/\[COMPLETAR: dirección de la cancha\]/),
    ).toBeVisible()

    expect(errors).toEqual([])
  })

  test('el carrusel de la portada avanza solo, se pausa y lleva a la noticia', async ({ browser }) => {
    test.setTimeout(60_000)
    const context = await browser.newContext({ reducedMotion: 'no-preference' })
    const page = await context.newPage()
    await page.goto('/')
    const hero = page.getByRole('region', { name: 'Presentación' })
    const indicators = hero.getByRole('button', { name: /^Ver la diapositiva / })
    // La del club y las dos últimas noticias con foto.
    await expect(indicators).toHaveCount(3)
    await expect(indicators.nth(0)).toHaveAttribute('aria-current', 'true')
    // Avanza solo cada 7 s.
    await expect(indicators.nth(1)).toHaveAttribute('aria-current', 'true', { timeout: 10_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeHidden()

    // Con pausa, no avanza.
    await hero.getByRole('button', { name: 'Pausar el carrusel' }).click()
    await page.waitForTimeout(8000)
    await expect(indicators.nth(1)).toHaveAttribute('aria-current', 'true')
    await expect(hero.getByRole('button', { name: 'Reanudar el carrusel' })).toBeVisible()

    // Cada noticia lleva la etiqueta con la categoría y el titular enlazado a la noticia.
    await indicators.nth(2).click()
    const slide = hero.getByRole('group', { name: /^3 de 3: / })
    await slide.getByRole('link').click()
    await expect(page).toHaveURL(/\/noticias\/[^/]+$/)
    await context.close()
  })

  test('con movimiento reducido o sin JavaScript, el carrusel se queda en la foto del club', async ({
    browser,
  }) => {
    test.setTimeout(60_000)
    const reduced = await browser.newPage({ reducedMotion: 'reduce' })
    await reduced.goto('/')
    const hero = reduced.getByRole('region', { name: 'Presentación' })
    await expect(hero.getByRole('button', { name: 'Reanudar el carrusel' })).toBeVisible()
    await reduced.waitForTimeout(8000)
    await expect(reduced.getByRole('heading', { level: 1 })).toBeVisible()
    await reduced.close()

    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Presentación' }).getByRole('button')).toHaveCount(0)
    await context.close()
  })

  test('en el celular, el centro de partidos abre en «Próximo partido» con las vecinas asomando', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'el carrusel es solo del celular')
    await page.goto('/')
    const center = page.getByRole('region', { name: 'Partidos', exact: true })
    const cards = center.getByRole('article')
    await expect(cards).toHaveCount(3)
    // Se baja hasta la sección (de ancho completo): desplazar hasta una tarjeta movería el carrusel.
    await center.scrollIntoViewIfNeeded()
    const boxes = await cards.evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect()
        return { left: box.left, right: box.right }
      }),
    )
    const width = page.viewportSize()?.width ?? 360
    const [last, next, following] = boxes
    expect(next?.left).toBeGreaterThan(0)
    expect(next?.right).toBeLessThan(width)
    // El último resultado asoma a la izquierda y el siguiente partido a la derecha.
    expect(last?.right).toBeGreaterThan(0)
    expect(last?.left).toBeLessThan(0)
    expect(following?.left).toBeLessThan(width)
    expect(following?.right).toBeGreaterThan(width)
  })

  test('la diapositiva del club lleva a la historia con «Conoce al club»', async ({ page }) => {
    await page.goto('/')
    await page
      .getByRole('region', { name: 'Presentación' })
      .getByRole('link', { name: 'Conoce al club' })
      .click()
    await expect(page).toHaveURL(/\/historia$/)
  })

  test('las pestañas del centro de partidos cambian de serie, también sin JavaScript', async ({
    browser,
  }) => {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({ javaScriptEnabled })
      const page = await context.newPage()
      await page.goto('/')
      const center = page.getByRole('region', { name: 'Partidos', exact: true })
      await center
        .getByRole('navigation', { name: 'Series del centro de partidos' })
        .getByRole('link', { name: 'Tercera' })
        .click()
      await expect(page).toHaveURL(/\/\?serie=tercera#partidos$/)
      await expect(
        center.getByRole('navigation', { name: 'Series del centro de partidos' }).getByRole('link', {
          name: 'Tercera',
        }),
      ).toHaveAttribute('aria-current', 'page')
      await expect(center.getByRole('article').first()).toBeVisible()
      await context.close()
    }
  })

  for (const width of [360, 768, 1280]) {
    test(`no tiene scroll horizontal ni saltos de layout a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.addInitScript(() => {
        // Suma los desplazamientos de layout que no vienen de una interacción (CLS).
        ;(window as unknown as { __cls: number }).__cls = 0
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & {
            value: number
            hadRecentInput: boolean
          })[]) {
            if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })
      await page.goto('/')
      await page.waitForLoadState('networkidle')
      await expectNoHorizontalScroll(page)
      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
      expect(cls, 'CLS de la portada').toBeLessThanOrEqual(0.1)
    })
  }

  test('no se mueve cuando la fuente llega tarde', async ({ page }) => {
    // En una red lenta, Archivo llega después del primer pintado. Las fuentes de respaldo ajustadas
    // (src/styles/fonts.css) ocupan el mismo ancho, así que los titulares no cambian de línea.
    await page.setViewportSize({ width: 412, height: 823 })
    await page.route('**/*.woff2', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
    await page.addInitScript(() => {
      ;(window as unknown as { __cls: number }).__cls = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number
          hadRecentInput: boolean
        })[]) {
          if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value
        }
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('/')
    const display = page.getByRole('heading', { level: 1 })
    // Un título de sección en Archivo ancha (118 %): su respaldo también tiene el mismo ancho.
    const section = page.getByRole('heading', { level: 2, name: 'Noticias', exact: true })
    const before = await display.boundingBox()
    const sectionBefore = await section.boundingBox()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    const after = await display.boundingBox()
    const sectionAfter = await section.boundingBox()

    // El titular ocupa las mismas líneas con la fuente de respaldo que con la definitiva.
    expect(after?.height).toBe(before?.height)
    expect(sectionAfter?.height).toBe(sectionBefore?.height)
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
    expect(cls, 'CLS con la fuente retrasada').toBeLessThanOrEqual(0.05)
  })

  test('el título cabe en 2 líneas o menos en escritorio y el botón se ve sin desplazar', async ({
    page,
  }) => {
    // El título real del club (el seed trae otro más corto): se pone en la página ya dibujada, con el mismo CSS.
    const TITLE = 'Los hijos de leones no ceden jamás'
    const measure = async (width: number, height: number) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await page.evaluate(() => document.fonts.ready)
      const heading = page.getByRole('heading', { level: 1 })
      await heading.evaluate((element, text) => {
        element.textContent = text
      }, TITLE)
      const lines = await heading.evaluate((element) => {
        const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight)
        return Math.round(element.getBoundingClientRect().height / lineHeight)
      })
      // Sin palabras cortadas: con `overflow-wrap: normal`, una palabra que no cabe desbordaría.
      const overflow = await heading.evaluate((element) => element.scrollWidth - element.clientWidth)
      const cta = await page
        .getByRole('region', { name: 'Presentación' })
        .getByRole('link')
        .last()
        .boundingBox()
      // En el celular, la barra inferior tapa el final de la pantalla.
      const bottomNav = page.locator('nav.fixed[aria-label="Principal"]')
      const limit = (await bottomNav.isVisible()) ? ((await bottomNav.boundingBox())?.y ?? height) : height
      return { lines, overflow, ctaBottom: (cta?.y ?? 0) + (cta?.height ?? 0), limit }
    }

    for (const [width, height] of [
      [1280, 800],
      [1920, 1080],
    ] as const) {
      const result = await measure(width, height)
      // En la caja negra del carrusel (bvb.de), el título real del club va en 1 o 2 líneas.
      expect(result.lines, `líneas del título a ${width} px`).toBeLessThanOrEqual(2)
      expect(result.overflow).toBeLessThanOrEqual(0)
      expect(result.ctaBottom, `botón a ${width}×${height}`).toBeLessThanOrEqual(result.limit)
    }
    const mobile = await measure(360, 800)
    expect(mobile.lines).toBeGreaterThanOrEqual(2)
    expect(mobile.lines).toBeLessThanOrEqual(4)
    expect(mobile.overflow).toBeLessThanOrEqual(0)
    expect(mobile.ctaBottom, 'botón a 360×800').toBeLessThanOrEqual(mobile.limit)

    // Sin el escudo grande sobre el título: el de la barra de navegación ya identifica al club.
    await expect(page.getByRole('region', { name: 'Presentación' }).locator('.crest')).toHaveCount(0)
  })

  test('no tiene violaciones de accesibilidad serias ni críticas', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expectAccessible(page)
  })

  test('se navega completa con el teclado y el foco siempre se ve', async ({ page }, testInfo) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Saltar al contenido' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.locator('#contenido')).toBeFocused()

    // Cada elemento que recibe el foco con Tab tiene un contorno visible. En una tarjeta con enlace, el
    // contorno es de la tarjeta entera (pulido C5).
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      const outline = await page.evaluate(() => {
        const focused = document.activeElement ?? document.body
        const style = getComputedStyle(focused.closest('.press-card') ?? focused)
        return { tag: document.activeElement?.tagName, style: style.outlineStyle, width: style.outlineWidth }
      })
      expect(outline.style, `foco visible en ${outline.tag}`).not.toBe('none')
      expect(Number.parseFloat(outline.width)).toBeGreaterThanOrEqual(2)
    }

    if (testInfo.project.name === 'escritorio') {
      // El desplegable «Club» se abre con el teclado y se cierra con Escape o tocando afuera (popover nativo).
      const club = page.getByRole('banner').getByRole('button', { name: 'Club' })
      const cancha = page.getByRole('banner').getByRole('link', { name: 'La cancha' })
      await club.focus()
      await page.keyboard.press('Enter')
      await expect(cancha).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(cancha).toBeHidden()
      await club.click()
      await expect(cancha).toBeVisible()
      // Un punto vacío del encabezado (sobre el menú): tocar afuera cierra sin activar nada debajo.
      await page.mouse.click(640, 8)
      await expect(cancha).toBeHidden()
    } else {
      // «Más» de la barra inferior abre el menú completo (el mismo del encabezado) y se cierra con Escape.
      await page.getByRole('button', { name: 'Más' }).click()
      const sheet = page.getByRole('dialog', { name: 'Menú' })
      await expect(sheet.getByRole('link', { name: 'Galería' })).toBeVisible()
      await expect(sheet.getByRole('link', { name: 'Contacto' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden()
      // Al navegar desde la hoja, se cierra: el marco del sitio no se vuelve a dibujar.
      await page.getByRole('button', { name: 'Más' }).click()
      await sheet.getByRole('link', { name: 'Contacto' }).click()
      await expect(page).toHaveURL(/\/contacto$/)
      await expect(sheet).toBeHidden()
    }
  })

  test('lo inexistente es un 404 con el marco del sitio', async ({ page }) => {
    const missing = await page.goto('/no-existe')
    expect(missing?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: 'Este balón se fue afuera' })).toBeVisible()
    // La página 404 lleva el encabezado y el pie del sitio (especificación 3.6).
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeVisible()
    await expectAccessible(page)
  })

  test('las imágenes se sirven procesadas y fuera de la carpeta de subidas no hay nada', async ({
    request,
  }) => {
    const image = await request.get('/media/seed-escudo/w96.webp')
    expect(image.status()).toBe(200)
    expect(image.headers()['content-type']).toBe('image/webp')
    expect((await request.get('/media/..%2F..%2F.env')).status()).toBe(404)
    expect((await request.get('/media/seed-escudo/no-existe.webp')).status()).toBe(404)
  })
})

test.describe('portada sin JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('muestra su contenido y la navegación funciona', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Los Cachorros')
    await expect(page.getByRole('region', { name: 'Noticias' }).getByRole('article').first()).toBeVisible()
    // Los carruseles se deslizan sin JavaScript: sin flechas (aparecen solo cuando funcionan).
    await expect(page.getByRole('region', { name: 'Galería' }).getByRole('button')).toHaveCount(0)
    // Sin JavaScript la cuenta regresiva queda en su texto estático equivalente.
    await expect(page.getByText(/^Comienza el /)).toBeAttached()
    await page.getByRole('contentinfo').getByRole('link', { name: 'Contacto' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Contacto' })).toBeVisible()
  })
})

test.describe('portada con un partido en vivo', () => {
  const seed = (args: string[]) => {
    const result = spawnSync(process.execPath, ['scripts/run.mjs', 'seed', ...args], { encoding: 'utf8' })
    if (result.status !== 0) throw new Error(`Falló el seed:\n${result.stdout}${result.stderr}`)
  }

  /**
   * El seed escribe en la base sin pasar por el panel, así que nada invalida la caché: la franja
   * (`revalidate` de 30 s) sigue mostrando el estado anterior hasta que vence. Se recarga la portada hasta
   * que el servidor entregue el estado esperado. Sin esta espera al final, el partido en vivo seguía en
   * caché cuando el seed tardaba menos de 30 s, y la prueba siguiente (que espera «Próximo partido») fallaba.
   */
  async function waitForMatchday(page: Page, state: 'En vivo' | 'Próximo partido') {
    await expect(async () => {
      await page.goto('/')
      const center = page.getByRole('region', { name: 'Partidos', exact: true })
      // La tarjeta central del centro de partidos: «En vivo: …» o «Próximo partido: …».
      await expect(center.getByRole('article', { name: new RegExp(`^${state}: `) })).toBeVisible({
        timeout: 2000,
      })
    }).toPass({ timeout: 90_000 })
  }

  test.beforeAll(() => {
    test.setTimeout(180_000)
    seed(['--en-vivo'])
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(180_000)
    seed([])
    const page = await browser.newPage()
    await waitForMatchday(page, 'Próximo partido')
    await page.close()
  })

  test('las placas del centro de partidos muestran el marcador EN VIVO renderizado en el servidor', async ({
    page,
  }) => {
    await waitForMatchday(page, 'En vivo')

    // En la tarjeta central, el marcador en placas (en vez de la cuenta regresiva), con su texto
    // equivalente para lectores de pantalla, y el enlace al partido.
    const card = page
      .getByRole('region', { name: 'Partidos', exact: true })
      .getByRole('article', { name: /^En vivo: / })
    await expect(card.getByText(/Cachorros 1, .+ 0\.|.+ 0, Cachorros 1\./)).toBeAttached()
    await expect(card.locator('.plate')).toHaveCount(2)
    await expect(card.getByRole('link', { name: 'Ver el partido' })).toBeVisible()
  })
})
