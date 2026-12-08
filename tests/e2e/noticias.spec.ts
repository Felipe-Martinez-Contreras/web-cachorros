import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import sharp from 'sharp'
import { ADMIN, expectAccessible, login } from './support'

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'la página no debe tener scroll horizontal').toBeLessThanOrEqual(0)
}

const NOT_FOUND = 'Este balón se fue afuera'

let dir: string
let photo: string

test.beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'cachorros-e2e-noticias-'))
  photo = path.join(dir, 'foto-noticia.jpg')
  await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 200, g: 90, b: 20 } } })
    .jpeg({ quality: 85 })
    .toFile(photo)
})

test.afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

test('crear una noticia con foto desde el panel: se ve en el sitio en la carga siguiente', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000)
  const stamp = `${testInfo.project.name} ${Date.now()}`
  const title = `E2E Noticia ${stamp}`
  const slug = `e2e-noticia-${stamp.replace(/\s+/g, '-')}`
  const bodyText = `Texto de la noticia de prueba ${stamp}.`

  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.goto('/admin/noticias')
  await expect(page.getByRole('heading', { name: 'Noticias', level: 1 })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Nueva noticia' }).click()
  await expect(page.getByRole('heading', { name: 'Nueva noticia', level: 1 })).toBeVisible()

  // Sin título no se guarda.
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByText('Escribe el título.')).toBeVisible()

  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(title)

  // Foto principal: se sube desde el mismo formulario.
  await page.getByRole('button', { name: 'Elegir imagen' }).first().click()
  const library = page.getByRole('dialog', { name: 'Elegir imagen' })
  await library.getByText('Subir una imagen nueva').click()
  await library.locator('input[type="file"]').setInputFiles(photo)
  await library
    .getByRole('textbox', { name: 'Descripción de la imagen' })
    .fill(`E2E foto de la noticia ${stamp}`)
  await library.getByRole('button', { name: 'Subir 1 imagen' }).click()
  await expect(library).toBeHidden({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Cambiar imagen' })).toBeVisible()
  // Mide 1600 px: puede salir en el carrusel de la portada, así que el panel avisa (y deja guardarla).
  await expect(page.getByRole('status').filter({ hasText: 'Esta foto mide 1.600 px de ancho' })).toBeVisible()

  // El editor carga aparte; se escribe como en cualquier campo de texto.
  const editor = page.getByRole('textbox', { name: 'Texto de la noticia' })
  await editor.click()
  await page.keyboard.type(bodyText)
  await page.getByRole('button', { name: 'Negrita' }).click()
  // El botón devuelve el foco al editor: se escribe recién cuando la negrita quedó activa (si no, en un
  // CI lento se pierden las primeras teclas).
  await expect(page.getByRole('button', { name: 'Negrita' })).toHaveAttribute('aria-pressed', 'true')
  await expect(editor).toBeFocused()
  await page.keyboard.type(' Importante.')
  await expectNoHorizontalScroll(page)

  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page).toHaveURL(/\/admin\/noticias\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Borrador guardado.')).toBeVisible()
  const editUrl = page.url()

  // Un borrador no existe para el sitio.
  expect((await request.get(`/noticias/${slug}`, { maxRedirects: 0 })).status()).toBe(404)

  // La vista previa muestra lo guardado.
  await page.getByRole('link', { name: 'Vista previa' }).click()
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  await expect(page.getByText(bodyText)).toBeVisible()
  await expect(page.getByText('Todavía no está publicada.')).toBeVisible()
  await page.goto(editUrl)

  await page.getByRole('button', { name: 'Publicar ahora' }).click()
  await page.getByRole('button', { name: 'Sí, publicar' }).click()
  await expect(page.getByText('Noticia publicada.')).toBeVisible()

  // En la carga siguiente está en la portada (la noticia con foto más reciente es la segunda diapositiva
  // del carrusel, y por eso no se repite en «Noticias»), en el listado y en su página.
  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Presentación' })
  await hero.getByRole('button', { name: `Ver la diapositiva 2: ${title}` }).click()
  await expect(hero.getByRole('link', { name: title })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Noticias' }).getByRole('link', { name: title })).toHaveCount(
    0,
  )
  await page.goto('/noticias')
  await page.getByRole('link', { name: title }).click()
  await expect(page).toHaveURL(new RegExp(`/noticias/${slug}$`))
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  // Next conserva oculta la pantalla anterior (el listado, con el resumen): se busca dentro del texto.
  await expect(page.locator('article .rich-text').getByText(bodyText)).toBeVisible()
  await expect(page.locator('article strong', { hasText: 'Importante.' })).toBeVisible()
  await expect(page.getByRole('img', { name: `E2E foto de la noticia ${stamp}` })).toBeVisible()
  await expectNoHorizontalScroll(page)
  await expectAccessible(page)

  // Corregir el título no cambia la dirección; el cambio se ve en la carga siguiente.
  await page.goto(editUrl)
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(`${title} corregida`)
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Noticia guardada.')).toBeVisible()
  await page.goto(`/noticias/${slug}`)
  await expect(page.getByRole('heading', { name: `${title} corregida`, level: 1, exact: true })).toBeVisible()

  // Cambiar la dirección deja una redirección 301 desde la antigua.
  // La dirección está en «Opciones avanzadas», cerrada por defecto.
  await page.goto(editUrl)
  await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toBeEnabled()
  await page.getByText('Opciones avanzadas', { exact: true }).click()
  await page.getByRole('textbox', { name: /^Dirección en el sitio/ }).fill(`${slug}-nueva`)
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Noticia guardada.')).toBeVisible()
  const moved = await request.get(`/noticias/${slug}`, { maxRedirects: 0 })
  expect(moved.status()).toBe(301)
  expect(moved.headers().location).toContain(`/noticias/${slug}-nueva`)

  // Al volver a borrador deja de existir en el sitio (guardar llevó a la lista: se vuelve a la noticia).
  await page.goto(editUrl)
  await page.getByRole('button', { name: 'Volver a borrador' }).click()
  await page.getByRole('button', { name: 'Sí, despublicar' }).click()
  await expect(page.getByText('La noticia volvió a borrador.')).toBeVisible()
  expect((await page.goto(`/noticias/${slug}-nueva`))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: NOT_FOUND })).toBeVisible()
})

test('un borrador se guarda solo mientras se escribe', async ({ page }, testInfo) => {
  const title = `E2E Borrador ${testInfo.project.name} ${Date.now()}`
  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.goto('/admin/noticias/nueva')
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(title)
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page).toHaveURL(/\/admin\/noticias\/[0-9a-f-]{36}$/)

  await page.getByRole('textbox', { name: /^Resumen/ }).fill('Resumen escrito sin tocar Guardar.')
  await expect(page.getByText(/^Borrador guardado a las /)).toBeVisible({ timeout: 15_000 })
  await page.reload()
  await expect(page.getByRole('textbox', { name: /^Resumen/ })).toHaveValue(
    'Resumen escrito sin tocar Guardar.',
  )
})

test('las opciones avanzadas van cerradas al final y se abren solas si tienen un error', async ({ page }) => {
  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.goto('/admin/noticias/nueva')
  const title = page.getByRole('textbox', { name: 'Título', exact: true })
  await expect(title).toBeEnabled()

  // Cerradas: sus campos no se ven.
  const summary = page.getByText('Opciones avanzadas', { exact: true })
  const seoTitle = page.getByRole('textbox', { name: /^Título para buscadores/ })
  await expect(summary).toBeVisible()
  await expect(seoTitle).toBeHidden()
  await expect(page.getByRole('textbox', { name: /^Dirección en el sitio/ })).toBeHidden()
  await expectAccessible(page)

  // Un error en un campo avanzado: al guardar, el grupo se abre y el foco va a ese campo.
  await title.fill('E2E noticia con error en opciones avanzadas')
  await summary.click()
  await seoTitle.fill('Un título para buscadores demasiado largo, con mucho más de setenta caracteres')
  await summary.click()
  await expect(seoTitle).toBeHidden()
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(seoTitle).toBeVisible()
  await expect(seoTitle).toBeFocused()
  await expect(page).toHaveURL(/\/admin\/noticias\/nueva$/)
  await expect(page.getByText('Imagen al compartir').first()).toBeVisible()
  await expect(
    page.getByText('Normalmente déjala vacía: al compartir se usa la foto principal.'),
  ).toBeVisible()
})

test('las categorías se administran desde el panel', async ({ page }, testInfo) => {
  const name = `E2E Categoría ${testInfo.project.name} ${Date.now()}`
  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
  await page.goto('/admin/noticias/categorias')
  await expect(page.getByRole('heading', { name: 'Categorías de noticias', level: 1 })).toBeVisible()
  await page.getByRole('textbox', { name: 'Nombre' }).fill(name)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Categoría guardada.')).toBeVisible()
  await page.getByRole('link', { name }).click()
  await page.getByRole('button', { name: 'Eliminar categoría' }).click()
  await page.getByRole('button', { name: 'Sí, eliminar' }).click()
  await expect(page).toHaveURL(/\/admin\/noticias\/categorias$/)
  await expect(page.getByRole('link', { name })).toHaveCount(0)
})

test.describe('noticias sin JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('el listado, los filtros y el detalle muestran su contenido', async ({ page }) => {
    expect((await page.goto('/noticias'))?.status()).toBe(200)
    await expect(page.getByRole('heading', { name: 'Noticias', level: 1 })).toBeVisible()
    const cards = page.getByRole('main').getByRole('article')
    await expect(cards.first()).toBeVisible()
    const total = await cards.count()
    expect(total).toBeGreaterThanOrEqual(6)

    // Los filtros son un formulario GET.
    await page.getByRole('combobox', { name: 'Categoría' }).selectOption({ label: 'Formativas' })
    await page.getByRole('button', { name: 'Filtrar' }).click()
    await expect(page).toHaveURL(/categoria=formativas/)
    await expect(cards).toHaveCount(1)
    await expect(page.getByRole('link', { name: /convocatoria a las divisiones formativas/ })).toBeVisible()

    await page.goto('/noticias?serie=honor')
    await expect(page.getByRole('combobox', { name: 'Serie' })).toHaveValue('honor')
    await expect(cards).toHaveCount(1)

    // La crónica abre con el marcador de su partido y enlaza a él.
    await cards.getByRole('link').first().click()
    await expect(page).toHaveURL(/\/noticias\/cronica-honor$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Honor se impuso')
    await expect(page.getByRole('link', { name: 'Ver el detalle del partido' })).toBeVisible()
    await expect(page.getByText(/Los Cachorros se quedaron con los tres puntos/)).toBeVisible()
    await expect(page.getByRole('link', { name: /Compartir en WhatsApp/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Más noticias' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Series de esta noticia' }).getByRole('link')).toHaveText(
      'Honor',
    )
  })

  test('un filtro que no existe se ignora y una página fuera de rango muestra la última', async ({
    page,
  }) => {
    expect((await page.goto('/noticias?categoria=no-existe&pagina=999'))?.status()).toBe(200)
    await expect(page.getByRole('main').getByRole('article').first()).toBeVisible()
  })
})

test('el feed RSS lista las noticias con direcciones absolutas', async ({ request, baseURL }) => {
  const response = await request.get('/noticias/rss.xml')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/rss+xml')
  const xml = await response.text()
  expect(xml).toContain('<rss version="2.0"')
  expect(xml).toContain(`<link>${baseURL}/noticias/cronica-honor</link>`)
  expect(xml).not.toContain('<script')
})

test('el listado de noticias es accesible y no desborda', async ({ page }) => {
  await page.goto('/noticias')
  await expect(page.getByRole('heading', { name: 'Noticias', level: 1 })).toBeVisible()
  await expectNoHorizontalScroll(page)
  await expectAccessible(page)
  await page.goto('/noticias/cronica-honor')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expectNoHorizontalScroll(page)
  await expectAccessible(page)
})
