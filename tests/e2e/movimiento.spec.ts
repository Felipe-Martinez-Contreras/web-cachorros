import { expect, test } from '@playwright/test'

// Pulido C4, C8 y C9. Las e2e corren con `reducedMotion: 'reduce'`: los botones conservan un fundido corto de
// color, sin escalar al presionar; las tarjetas con enlace tampoco se mueven.

test('con movimiento reducido, el botón cambia de color sin moverse y la tarjeta no cede', async ({
  page,
}) => {
  await page.goto('/noticias')

  // Lo que cambia de color se funde en 150 ms o menos; lo que se mueve (transform) no se anima.
  const button = page.getByRole('button', { name: 'Filtrar' })
  const transitions = await button.evaluate((el) => {
    const css = getComputedStyle(el)
    const durations = css.transitionDuration.split(',').map((value) => Number.parseFloat(value))
    return css.transitionProperty.split(',').map((property, index) => ({
      property: property.trim(),
      seconds: durations[index % durations.length] ?? 0,
    }))
  })
  const colors = transitions.filter(({ property }) => property === 'color')
  expect(colors.length).toBeGreaterThan(0)
  for (const { seconds } of colors) {
    expect(seconds).toBeGreaterThan(0)
    expect(seconds).toBeLessThanOrEqual(0.15)
  }
  for (const { property, seconds } of transitions) {
    if (property === 'transform' || property === 'all') expect(seconds).toBe(0)
  }

  const card = page.locator('.press-card').first()
  await card.scrollIntoViewIfNeeded()
  const box = await card.boundingBox()
  if (!box) throw new Error('la tarjeta no tiene caja')
  await page.mouse.move(box.x + 8, box.y + 8)
  await page.mouse.down()
  expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
  // Soltar fuera de la tarjeta: no la abre.
  await page.mouse.move(0, 0)
  await page.mouse.up()
})

test.describe('sin preferencia de movimiento', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('al presionar, el botón cede a 0,97 y la tarjeta a 0,98', async ({ page }) => {
    await page.goto('/noticias')

    const button = page.getByRole('button', { name: 'Filtrar' })
    await button.scrollIntoViewIfNeeded()
    const buttonBox = await button.boundingBox()
    if (!buttonBox) throw new Error('el botón no tiene caja')
    await page.mouse.move(buttonBox.x + 4, buttonBox.y + 4)
    await page.mouse.down()
    await expect
      .poll(() => button.evaluate((el) => getComputedStyle(el).transform))
      .toBe('matrix(0.97, 0, 0, 0.97, 0, 0)')
    // Soltar fuera del botón: no envía el formulario.
    await page.mouse.move(0, 0)
    await page.mouse.up()

    const card = page.locator('.press-card').first()
    await card.scrollIntoViewIfNeeded()
    const box = await card.boundingBox()
    if (!box) throw new Error('la tarjeta no tiene caja')
    await page.mouse.move(box.x + 8, box.y + 8)
    await page.mouse.down()
    await expect
      .poll(() => card.evaluate((el) => getComputedStyle(el).transform))
      .toBe('matrix(0.98, 0, 0, 0.98, 0, 0)')
    await page.mouse.move(0, 0)
    await page.mouse.up()
  })
})

test('el foco del teclado marca la tarjeta entera, no solo su enlace', async ({ page }) => {
  await page.goto('/noticias')
  const card = page.locator('.press-card').first()
  await card.getByRole('link').first().focus()
  // `focus()` no siempre activa `:focus-visible`: un Tab de ida y vuelta lo deja como lo haría el teclado.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
  const link = card.getByRole('link').first()
  expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
})

test('Fixture y Posiciones son un control segmentado recto', async ({ page }) => {
  await page.goto('/partidos')
  const sections = page.getByRole('navigation', { name: 'Secciones de partidos' })
  const list = sections.getByRole('list')
  expect(await list.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('2px')
  const current = sections.getByRole('link', { name: 'Fixture y resultados' })
  await expect(current).toHaveAttribute('aria-current', 'page')
  expect(await current.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('0px')
})
