import { describe, expect, it } from 'vitest'
import {
  parseShareRequest,
  shareCachePath,
  shareExt,
  shareFilename,
  templateFormats,
} from '@/features/share/lib/cards'
import {
  AFICHE_BACKGROUND_REGIONS,
  AFICHE_PAPER_ZONES,
  AFICHE_ZONES,
  type AficheZone,
  STORY_SAFE_AREA,
  type Zone,
  zoneBox,
} from '@/features/share/lib/zones'

const ID = '01a15f15-bb07-7e50-b715-4482a6b29aef'
/** El fondo se dibuja con un acercamiento de 1,02 centrado (`scripts/afiche-fondos.ts`). */
const ZOOM = 1.02
const zoomed = (percent: number) => 50 + (percent - 50) * ZOOM

const entries = (format: keyof typeof AFICHE_ZONES) =>
  Object.entries(AFICHE_ZONES[format]) as [AficheZone, Zone][]

const overlaps = (a: Zone, b: Zone) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

describe('zonas del afiche P4', () => {
  for (const format of ['vertical', 'historia'] as const) {
    it(`${format}: todas dentro del lienzo y sin solaparse`, () => {
      const zones = entries(format)
      for (const [name, [x, y, width, height]] of zones) {
        expect(x, name).toBeGreaterThanOrEqual(0)
        expect(y, name).toBeGreaterThanOrEqual(0)
        expect(x + width, name).toBeLessThanOrEqual(100)
        expect(y + height, name).toBeLessThanOrEqual(100)
      }
      for (const [index, [name, zone]] of zones.entries()) {
        for (const [other, next] of zones.slice(index + 1)) {
          expect(overlaps(zone, next), `${name} y ${other}`).toBe(false)
        }
      }
    })

    it(`${format}: lo oscuro va sobre el papel y lo claro sobre el negro del fondo`, () => {
      const { paperEnd, blackStart } = AFICHE_BACKGROUND_REGIONS[format]
      for (const [name, [, y, , height]] of entries(format)) {
        if (AFICHE_PAPER_ZONES.includes(name)) expect(y + height, name).toBeLessThanOrEqual(zoomed(paperEnd))
        else expect(y, name).toBeGreaterThanOrEqual(zoomed(blackStart))
      }
    })
  }

  it('historia: nada sobre el 13 % ni bajo el 87 % (área segura: 13 % arriba y 13 % abajo)', () => {
    expect(STORY_SAFE_AREA).toEqual({ top: 13, bottom: 87 })
    for (const [name, [, y, , height]] of entries('historia')) {
      expect(y, name).toBeGreaterThanOrEqual(STORY_SAFE_AREA.top)
      expect(y + height, name).toBeLessThanOrEqual(STORY_SAFE_AREA.bottom + 1e-9)
    }
  })

  it('los escudos y la serie conservan su tamaño; los datos van al 70 % y los auspiciadores crecen', () => {
    // Antes: escudos 12 y 10,5 % de alto; serie 3,5 y 3 %; datos 4,5 y 4,2 %; auspiciadores 4,5 y 4 %.
    expect(AFICHE_ZONES.vertical.escudos[3]).toBe(12)
    expect(AFICHE_ZONES.historia.escudos[3]).toBe(10.5)
    expect(AFICHE_ZONES.vertical.serie[3]).toBe(3.5)
    expect(AFICHE_ZONES.historia.serie[3]).toBe(3)
    expect(AFICHE_ZONES.vertical.datos[3]).toBeCloseTo(4.5 * 0.7)
    expect(AFICHE_ZONES.historia.datos[3]).toBeCloseTo(4.2 * 0.7)
    expect(AFICHE_ZONES.vertical.auspiciadores[3]).toBeGreaterThanOrEqual(4.5 * 2)
    expect(AFICHE_ZONES.historia.auspiciadores[3]).toBeGreaterThanOrEqual(4 * 1.5)
    const [, y, , height] = AFICHE_ZONES.historia.auspiciadores
    expect(y + height).toBe(STORY_SAFE_AREA.bottom)
  })

  it('pasa las zonas a px', () => {
    expect(zoneBox([6, 70, 88, 12], 1080, 1350)).toEqual({ left: 65, top: 945, width: 950, height: 162 })
  })
})

describe('plantilla afiche', () => {
  it('solo existe en 4:5 y 9:16, en JPEG', () => {
    expect(templateFormats('afiche')).toEqual(['vertical', 'historia'])
    expect(parseShareRequest('afiche', ID, 'vertical')).toEqual({
      template: 'afiche',
      id: ID,
      format: 'vertical',
    })
    expect(parseShareRequest('afiche', ID, 'historia')).not.toBeNull()
    expect(parseShareRequest('afiche', ID, 'cuadrado')).toBeNull()
    expect(parseShareRequest('afiche', ID, 'og')).toBeNull()
    expect(parseShareRequest('afiche', 'no-es-uuid', 'vertical')).toBeNull()
    expect(shareExt({ template: 'afiche', format: 'historia' })).toBe('jpg')
    expect(shareCachePath({ template: 'afiche', id: ID, format: 'vertical' }, '3abca1')).toBe(
      `afiche/${ID}-v3abca1-vertical.jpg`,
    )
    expect(shareFilename({ template: 'afiche', format: 'historia' }, 'cachorros-vs-rival')).toBe(
      'afiche-cachorros-vs-rival-historia.jpg',
    )
  })

  it('las demás plantillas no cambian de formato ni de extensión', () => {
    expect(shareExt({ template: 'proximo', format: 'vertical' })).toBe('png')
    expect(shareExt({ template: 'resultado', format: 'og' })).toBe('jpg')
    expect(parseShareRequest('proximo', ID, 'cuadrado')).not.toBeNull()
    expect(parseShareRequest('noticia', ID, 'og')).not.toBeNull()
    expect(parseShareRequest('noticia', ID, 'vertical')).toBeNull()
  })
})
