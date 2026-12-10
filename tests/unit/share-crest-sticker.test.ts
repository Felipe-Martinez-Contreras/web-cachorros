import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { stickerCrestImage, withOutline } from '@/features/share/crest-card'

const SIDE = 200

/** Escudo de prueba: un cuadrado rojo con un centro blanco y una franja oscura, sobre fondo transparente. */
async function testCrest(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}">
    <rect x="50" y="50" width="100" height="100" fill="#c62828"/>
    <rect x="80" y="80" width="40" height="40" fill="#ffffff"/>
    <rect x="50" y="140" width="100" height="10" fill="#101010"/>
  </svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

async function decode(src: string) {
  const png = Buffer.from(src.replace('data:image/png;base64,', ''), 'base64')
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const at = (x: number, y: number) => {
    const i = (y * info.width + x) * 4
    return [data[i], data[i + 1], data[i + 2], data[i + 3]] as const
  }
  return { width: info.width, height: info.height, at }
}

describe('calcomanía del escudo rival', () => {
  it('conserva los colores tal como se subió: ni knockout, ni claros quitados, ni desaturado', async () => {
    const image = await stickerCrestImage(await testCrest())
    expect(image).not.toBeNull()
    const out = await decode(image?.src ?? '')
    // El lienzo crece solo el margen del borde (1 % de 100 px → 1 px, más 1 de suavizado por lado).
    const pad = (out.width - SIDE) / 2
    expect(pad).toBe(2)
    expect(out.at(60 + pad, 60 + pad)).toEqual([198, 40, 40, 255])
    expect(out.at(100 + pad, 100 + pad)).toEqual([255, 255, 255, 255])
    expect(out.at(100 + pad, 145 + pad)).toEqual([16, 16, 16, 255])
  })

  it('agrega un borde blanco al 85 % pegado a la silueta y nada más lejos', async () => {
    const image = await stickerCrestImage(await testCrest())
    const out = await decode(image?.src ?? '')
    const pad = (out.width - SIDE) / 2
    // Justo afuera del borde izquierdo del escudo: blanco al 85 %.
    const [r, g, b, a] = out.at(49 + pad, 100 + pad)
    expect([r, g, b]).toEqual([255, 255, 255])
    expect(a).toBeGreaterThanOrEqual(Math.round(0.85 * 255) - 1)
    expect(a).toBeLessThanOrEqual(Math.round(0.85 * 255))
    // Lejos del escudo: transparente.
    expect(out.at(40 + pad, 100 + pad)[3]).toBe(0)
    expect(out.at(pad, pad)[3]).toBe(0)
  })

  it('el borde sigue la silueta y crece con el escudo', () => {
    const width = 41
    const data = new Uint8ClampedArray(width * width * 4)
    const center = 20
    data[(center * width + center) * 4 + 3] = 255
    const out = withOutline({ data, width, height: width }, 5, 0.85)
    const alpha = (x: number, y: number) => out.data[(y * width + x) * 4 + 3] ?? 0
    // Un punto se vuelve un disco que llega 5 px más allá de su canto: lleno hasta 5 px, vacío desde 6.
    for (const [dx, dy] of [
      [5, 0],
      [0, -5],
      [-3, 4],
    ] as const)
      expect(alpha(center + dx, center + dy)).toBe(Math.round(0.85 * 255))
    expect(alpha(center + 6, center)).toBe(0)
    expect(alpha(center + 5, center + 5)).toBe(0)
  })

  it('un escudo sin nada visible no se trata', async () => {
    const empty = await sharp({
      create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer()
    expect(await stickerCrestImage(empty)).toBeNull()
  })
})
