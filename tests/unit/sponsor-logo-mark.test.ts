import { describe, expect, it } from 'vitest'
import {
  isLogoTone,
  logoToneUrl,
  logoToneVersion,
  SPONSOR_BOX_ASPECT,
  sponsorLogoFit,
} from '@/features/sponsors/lib/logo-mark'

const box = (fit: { width: number; height: number }) => ({
  // Área que ocupa el logo, como fracción de la caja.
  area: (fit.width / 100) * (fit.height / 100),
})

describe('caja de los logos de auspiciadores', () => {
  it('ningún logo se sale de su caja', () => {
    for (const [width, height] of [
      [100, 100],
      [1000, 100],
      [100, 1000],
      [250, 100],
      [37, 512],
    ]) {
      const fit = sponsorLogoFit(width, height)
      expect(fit.width).toBeLessThanOrEqual(100)
      expect(fit.height).toBeLessThanOrEqual(100)
      expect(fit.width).toBeGreaterThan(0)
    }
  })

  it('conserva la proporción del logo', () => {
    const fit = sponsorLogoFit(400, 100)
    const ratio = (fit.width * SPONSOR_BOX_ASPECT) / fit.height
    expect(ratio).toBeCloseTo(4, 1)
  })

  it('anchos, del ancho de la caja y redondos se perciben de un tamaño parecido', () => {
    const areas = [sponsorLogoFit(500, 100), sponsorLogoFit(250, 100), sponsorLogoFit(100, 100)].map(
      (fit) => box(fit).area,
    )
    const max = Math.max(...areas)
    const min = Math.min(...areas)
    // Sin compensar, el redondo ocuparía el 40 % y el ancho el 50 % del área del que llena la caja.
    expect(min / max).toBeGreaterThan(0.75)
    // El redondo usa todo el alto; el que llena la caja deja aire alrededor.
    expect(sponsorLogoFit(100, 100).height).toBe(100)
    expect(sponsorLogoFit(250, 100).width).toBe(70)
  })

  it('una silueta de trazos finos se agranda, pero nunca más allá de la caja', () => {
    expect(sponsorLogoFit(250, 100, 0.3).width).toBeGreaterThan(sponsorLogoFit(250, 100).width)
    expect(sponsorLogoFit(250, 100, 0.01).width).toBeLessThanOrEqual(100)
  })

  it('sin medidas supone un logo que llena la caja', () => {
    expect(sponsorLogoFit(null, null)).toEqual(sponsorLogoFit(250, 100))
  })
})

describe('dirección del logo de un solo color', () => {
  const variants = {
    master: 'a/master.png',
    webp: [],
    png512: 'a/512.png',
    logo: { v: 1, coverage: 1, radius: 0.5 },
  }

  it('cambia la versión si cambia el archivo o su proceso', () => {
    const base = logoToneVersion('m1', variants)
    expect(logoToneVersion('m1', variants)).toBe(base)
    expect(logoToneVersion('m1', { ...variants, png512: 'b/512.png' })).not.toBe(base)
    expect(logoToneVersion('m1', { ...variants, logo: { v: 2, coverage: 1, radius: 0.5 } })).not.toBe(base)
    expect(logoToneVersion('m2', variants)).not.toBe(base)
  })

  it('solo blanco o negro', () => {
    expect(isLogoTone('blanco')).toBe(true)
    expect(isLogoTone('negro')).toBe(true)
    expect(isLogoTone('rojo')).toBe(false)
    expect(logoToneUrl('s1', 'negro', 'abc')).toBe('/api/logos/s1/negro?v=abc')
  })
})
