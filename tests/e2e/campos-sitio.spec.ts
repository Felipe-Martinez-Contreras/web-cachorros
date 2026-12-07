import { expect, test } from '@playwright/test'

// Pulido, PR 7: los campos del sitio son rectos, con borde de 2 px y a la altura del botón.

test('los filtros de noticias son rectos y a la altura del botón', async ({ page }) => {
  await page.goto('/noticias')
  const select = page.getByRole('combobox').first()
  const style = await select.evaluate((el) => {
    const css = getComputedStyle(el)
    return { radius: css.borderRadius, width: css.borderTopWidth, height: el.getBoundingClientRect().height }
  })
  expect(style.radius).toBe('0px')
  expect(style.width).toBe('2px')
  const button = await page.getByRole('button', { name: 'Filtrar' }).boundingBox()
  expect(Math.abs((button?.height ?? 0) - style.height)).toBeLessThanOrEqual(1)
})
