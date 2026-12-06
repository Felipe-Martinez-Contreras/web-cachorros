import { expect, type Page, test } from '@playwright/test'
import { ADMIN, expectAccessible, login, openUserMenu } from './support'

const GROUPS = [
  'Inicio',
  'Jornadas',
  'Posiciones',
  'Noticias',
  'Galería',
  'Plantel',
  'Comunidad',
  'Temporada',
  'Sitio',
  'Administración',
]
const OUT_OF_MENU = ['Tienda', 'Facebook', 'Eventos', 'Sistema de diseño', 'Mi cuenta']

async function enter(page: Page) {
  await login(page, ADMIN.email)
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible()
}

/** El menú completo: el lateral en escritorio, la hoja «Más» en el celular. */
async function openMenu(page: Page, isMobile: boolean) {
  if (!isMobile) return page.getByRole('navigation', { name: 'Módulos del panel' })
  await page.getByRole('button', { name: 'Más' }).click()
  return page.getByRole('navigation', { name: 'Todos los módulos' })
}

test('el menú agrupa los módulos y cada grupo muestra sus pestañas', async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name === 'celular'
  await enter(page)

  const menu = await openMenu(page, isMobile)
  const links = menu.getByRole('link')
  await expect(links).toHaveCount(GROUPS.length)
  for (const [index, label] of GROUPS.entries()) {
    await expect(links.nth(index)).toHaveAccessibleName(new RegExp(`^${label}`))
  }
  await expect(menu.getByRole('link', { name: /^Temporada/ })).toContainText('Configuración anual')
  for (const label of OUT_OF_MENU) await expect(menu.getByRole('link', { name: label })).toHaveCount(0)
  if (isMobile) await expectAccessible(page)

  // Comunidad: el grupo abre Socios y sus pestañas llevan a las direcciones de siempre.
  await menu.getByRole('link', { name: /^Comunidad/ }).click()
  await expect(page).toHaveURL(/\/admin\/socios$/)
  const tabs = page.getByRole('navigation', { name: 'Secciones de Comunidad' })
  await expect(tabs.getByRole('link')).toHaveText(['Socios', 'Mensajes', 'Auspiciadores'])
  await expect(tabs.getByRole('link', { name: 'Socios' })).toHaveAttribute('aria-current', 'page')
  await tabs.getByRole('link', { name: 'Mensajes' }).click()
  await expect(page).toHaveURL(/\/admin\/mensajes$/)
  await expect(page.getByRole('heading', { name: 'Mensajes', level: 1 })).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Mensajes' })).toHaveAttribute('aria-current', 'page')
  await expectAccessible(page)

  // Las pestañas no ensanchan la página en el celular: se desplazan dentro de su barra.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  // En el celular, la fila se desliza y deja a la vista la pestaña activa (la última de Temporada).
  await page.goto('/admin/canchas')
  const seasonTabs = page.getByRole('navigation', { name: 'Secciones de Temporada' })
  await expect(seasonTabs.getByRole('link', { name: 'Canchas' })).toBeInViewport()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0)

  // Temporada se marca como configuración anual también sobre sus pestañas.
  await page.goto('/admin/rivales')
  await expect(page.getByText('Temporada · Configuración anual')).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Secciones de Temporada' }).getByRole('link', { name: 'Rivales' }),
  ).toHaveAttribute('aria-current', 'page')
})

test('Mi cuenta está en el menú del usuario', async ({ page }) => {
  await enter(page)
  await openUserMenu(page)
  await expect(page.getByText(`Sesión de ${ADMIN.name}`)).toBeVisible()
  await page.getByRole('link', { name: 'Mi cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Mi cuenta', level: 1 })).toBeVisible()
  // Al navegar, el menú del usuario se cierra.
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeHidden()
})

test('los módulos fuera del menú siguen por su dirección', async ({ page }) => {
  await enter(page)
  for (const [path, heading] of [
    ['/admin/tienda', 'Tienda'],
    ['/admin/eventos', 'Eventos'],
    ['/admin/sistema-de-diseno', 'Sistema de diseño'],
    ['/admin/cuenta', 'Mi cuenta'],
  ] as const) {
    const response = await page.goto(path)
    expect(response?.status(), path).toBe(200)
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  }
  // Facebook está apagado (src/config/panel.ts): sus pantallas no existen.
  for (const path of ['/admin/facebook', '/admin/facebook/ajustes', '/admin/configuracion/facebook']) {
    expect((await page.goto(path))?.status(), path).toBe(404)
  }
})

test('sin JavaScript, el menú y las pestañas llegan en el HTML', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  await enter(page)
  // La sesión se toma con JavaScript (el login usa /api/auth) y se abre el panel en un contexto sin él.
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
  })
  const noJs = await context.newPage()
  await noJs.goto('/admin/galeria/videos')
  const tabs = noJs.getByRole('navigation', { name: 'Secciones de Galería' })
  await expect(tabs.getByRole('link')).toHaveText(['Fotos', 'Videos', 'Biblioteca de medios'])
  await expect(tabs.getByRole('link', { name: 'Videos' })).toHaveAttribute('aria-current', 'page')
  // El menú lateral es de escritorio (en el celular, la hoja «Más» se abre con el popover nativo).
  if (testInfo.project.name === 'escritorio') {
    await expect(
      noJs.getByRole('navigation', { name: 'Módulos del panel' }).getByRole('link', { name: /^Galería/ }),
    ).toHaveAttribute('aria-current', 'page')
  }
  await context.close()
})

// Capturas del menú para revisar el diseño: quedan en `test-results/` (el CI las sube con el reporte).
test('capturas del menú a 375 y 1280 px', async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name === 'celular'
  const width = isMobile ? 375 : 1280
  await page.setViewportSize({ width, height: isMobile ? 812 : 800 })
  await enter(page)
  const shot = (name: string) => page.screenshot({ path: testInfo.outputPath(`menu-${name}-${width}.png`) })

  await shot('inicio')
  if (isMobile) {
    await page.getByRole('button', { name: 'Más' }).click()
    await expect(page.getByRole('heading', { name: 'Todos los módulos' })).toBeVisible()
    await shot('mas')
    await page.keyboard.press('Escape')
  }
  await page.goto('/admin/socios')
  await expect(page.getByRole('navigation', { name: 'Secciones de Comunidad' })).toBeVisible()
  await shot('comunidad')
  await page.goto('/admin/temporadas')
  await expect(page.getByRole('navigation', { name: 'Secciones de Temporada' })).toBeVisible()
  await shot('temporada')
  await page.goto('/admin/canchas')
  await expect(page.getByRole('heading', { name: 'Canchas', level: 1 })).toBeVisible()
  await shot('temporada-canchas')
  await page.goto('/admin/auspiciadores/reporte')
  await expect(page.getByRole('navigation', { name: 'Secciones de Auspiciadores' })).toBeVisible()
  await shot('auspiciadores-reporte')
  await openUserMenu(page)
  await expect(page.getByRole('link', { name: 'Mi cuenta' })).toBeVisible()
  await shot('usuario')
})
