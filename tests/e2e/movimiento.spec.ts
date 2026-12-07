import { expect, test } from '@playwright/test'

// Pulido C4, C8 y C9. Las e2e corren con `reducedMotion: 'reduce'`: los botones conservan un fundido corto de
// color, sin escalar al presionar; las tarjetas con enlace tampoco se mueven.

test('con movimiento reducido, el botón cambia de color sin moverse y la tarjeta no cede', async ({
  page,
}) => {
  await page.goto('/noticias')

  const button = page.getByRole('button', { name: 'Filtrar' })
  const timing = await button.evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(timing).toBe('0.15s, 0.15s, 0.15s, 0s')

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
