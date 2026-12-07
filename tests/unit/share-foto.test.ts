import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { santiagoWallTime } from '@/features/matches/lib/schedule'
import type { CardMatch } from '@/features/share/dto'
import type { AficheFonts } from '@/features/share/lib/afiche'
import { shareExt, templateFormats } from '@/features/share/lib/cards'
import { readFontMetrics } from '@/features/share/lib/font-metrics'
import {
  fotoCaption,
  fotoFade,
  fotoFitsStatus,
  fotoPhotoBox,
  fotoPhotoCrop,
  fotoPlacement,
  fotoTextFits,
  fotoTopFade,
  scoreLine,
} from '@/features/share/lib/foto'
import {
  FOTO_BLEND,
  FOTO_NO_PHOTO_CRESTS,
  FOTO_ZONES,
  type FotoZone,
  fotoFocalAnchor,
  STORY_SAFE_AREA,
  type Zone,
} from '@/features/share/lib/zones'

const fontDir = path.resolve('src', 'assets', 'fonts', 'og')
const fonts: AficheFonts = {
  title: readFontMetrics(readFileSync(path.join(fontDir, 'Anton-Regular.ttf'))),
  data: readFontMetrics(readFileSync(path.join(fontDir, 'BarlowCondensed-Bold.ttf'))),
}

const match = (over: Partial<CardMatch> = {}): CardMatch => ({
  clubSide: 'local',
  home: { name: 'Cachorros', crest: null },
  away: { name: 'Deportivo Ejemplo', crest: null },
  seriesName: 'Segunda',
  competitionName: 'Campeonato',
  roundLabel: 'Cuartos de final',
  kickoffAt: santiagoWallTime('2026-12-08', '15:30').toISOString(),
  venueName: 'Estadio Municipal',
  status: 'finalizado',
  resolution: 'penales',
  homeScore: 1,
  awayScore: 1,
  homePenalties: 4,
  awayPenalties: 3,
  ...over,
})

const textZones = (format: keyof typeof FOTO_ZONES) =>
  (Object.entries(FOTO_ZONES[format]) as [FotoZone, Zone][]).filter(([name]) => name !== 'foto')

const overlaps = (a: Zone, b: Zone) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

describe('zonas de la P6', () => {
  for (const format of ['vertical', 'historia'] as const) {
    it(`${format}: dentro del lienzo y los textos sin solaparse`, () => {
      const zones = [...textZones(format), ['foto', FOTO_ZONES[format].foto] as const]
      for (const [name, [x, y, width, height]] of zones) {
        expect(x, name).toBeGreaterThanOrEqual(0)
        expect(y, name).toBeGreaterThanOrEqual(0)
        expect(x + width, name).toBeLessThanOrEqual(100)
        expect(y + height, name).toBeLessThanOrEqual(100)
      }
      const texts = textZones(format)
      for (const [index, [name, zone]] of texts.entries()) {
        for (const [other, next] of texts.slice(index + 1))
          expect(overlaps(zone, next), `${name} y ${other}`).toBe(false)
      }
      // Sin foto, los escudos grandes no tocan los demás textos.
      for (const [name, zone] of texts.filter(([name]) => name !== 'escudos'))
        expect(overlaps(FOTO_NO_PHOTO_CRESTS[format], zone), name).toBe(false)
    })
  }

  for (const format of ['vertical', 'historia'] as const) {
    it(`${format}: la foto llega a negro total antes de los escudos (el marcador va sobre negro liso)`, () => {
      const [, photoTop, , photoHeight] = FOTO_ZONES[format].foto
      const [, crestsTop] = FOTO_ZONES[format].escudos
      expect(photoTop + photoHeight).toBeLessThanOrEqual(crestsTop)
      expect(fotoFade(1, format)).toBe(0)
    })
  }

  it('4:5: con foto, escudos y marcador grandes (cerca de la versión sin foto)', () => {
    expect(FOTO_ZONES.vertical.escudos[3]).toBeGreaterThanOrEqual(FOTO_NO_PHOTO_CRESTS.vertical[3] * 0.65)
  })

  it('historia: la foto desde arriba hasta el 64 %; el fundido a negro va del 52 % al 64 %', () => {
    const [, top, , height] = FOTO_ZONES.historia.foto
    expect([top, top + height]).toEqual([0, 64])
    const canvasY = (y: number) => (top + y * height) / 100
    const at = (percent: number) => fotoFade((percent / 100 - top / 100) / (height / 100), 'historia')
    expect(canvasY(FOTO_BLEND.historia.fadeOutFrom)).toBeCloseTo(0.52)
    // Arriba no hay fundido: la foto se ve entera desde el borde (solo el degradado suave del título).
    expect(at(0)).toBe(1)
    expect(at(40)).toBe(1)
    expect(at(58)).toBeCloseTo(0.5)
    expect(at(64)).toBe(0)
    expect(FOTO_BLEND.historia.titleShadeAlpha).toBeLessThan(0.8)
  })

  it('historia: escudos, datos y auspiciadores del 64 % al 87 %, sin huecos entre ellos', () => {
    const { escudos, datos, auspiciadores } = FOTO_ZONES.historia
    expect(escudos[1]).toBe(64)
    // Los escudos y el marcador conservan su tamaño (8 % del alto); los datos van al 70 % (antes 3,2 %).
    expect(escudos[3]).toBe(8)
    expect(datos[3]).toBeCloseTo(3.2 * 0.7)
    expect(auspiciadores[1] + auspiciadores[3]).toBeCloseTo(STORY_SAFE_AREA.bottom)
    expect(datos[1] - (escudos[1] + escudos[3])).toBeLessThanOrEqual(1)
    expect(auspiciadores[1] - (datos[1] + datos[3])).toBeLessThanOrEqual(1)
  })

  it('historia: la cara va al 38 %, bajo el título y la línea de serie y fase', () => {
    const { titulo, serie } = FOTO_ZONES.historia
    expect(FOTO_BLEND.historia.faceY).toBe(0.38)
    expect(FOTO_BLEND.historia.faceY * 100).toBeGreaterThan(
      Math.max(titulo[1] + titulo[3], serie[1] + serie[3]) + 5,
    )
  })

  it('historia: los textos dentro del área segura', () => {
    for (const [name, [, y, , height]] of textZones('historia')) {
      expect(y, name).toBeGreaterThanOrEqual(STORY_SAFE_AREA.top)
      expect(y + height, name).toBeLessThanOrEqual(STORY_SAFE_AREA.bottom)
    }
  })

  it('solo en historias (9:16), en JPEG, y solo con el partido terminado', () => {
    expect(templateFormats('foto')).toEqual(['historia'])
    expect(shareExt({ template: 'foto', format: 'historia' })).toBe('jpg')
    expect(fotoFitsStatus('finalizado')).toBe(true)
    expect(fotoFitsStatus('programado')).toBe(false)
  })
})

describe('fundidos de la foto', () => {
  for (const format of ['vertical', 'historia'] as const) {
    it(`${format}: entra (si tiene fundido de entrada), se ve entera al medio y sale a negro`, () => {
      const { fadeIn, fadeOutFrom } = FOTO_BLEND[format]
      if (fadeIn > 0) {
        expect(fotoFade(0, format)).toBe(0)
        expect(fotoFade(fadeIn / 2, format)).toBeCloseTo(0.5)
      }
      expect(fotoFade(fadeIn, format)).toBe(1)
      expect(fotoFade(fadeOutFrom, format)).toBe(1)
      expect(fotoFade(1, format)).toBe(0)
      for (let y = 0; y <= 1; y += 0.05) {
        expect(fotoFade(y, format)).toBeGreaterThanOrEqual(0)
        expect(fotoFade(y, format)).toBeLessThanOrEqual(1)
      }
    })
  }
})

describe('borde de arriba cuando la foto baja', () => {
  it('arriba queda negro limpio y la foto entra con un degradado corto, sin llegar a la cara', () => {
    const offset = 0.2
    const length = fotoTopFade('historia', offset)
    expect(fotoFade(0.1, 'historia', offset)).toBe(0)
    expect(fotoFade(offset, 'historia', offset)).toBe(0)
    expect(fotoFade(offset + length / 2, 'historia', offset)).toBeCloseTo(0.5)
    expect(fotoFade(offset + length, 'historia', offset)).toBe(1)
    // Corto, como el inferior, y termina antes de la cara.
    expect(length).toBeLessThanOrEqual(1 - FOTO_BLEND.historia.fadeOutFrom + 1e-9)
    expect(offset + length).toBeLessThan(fotoFocalAnchor('historia'))
  })
})

describe('recorte de la foto', () => {
  it('tiene la proporción exacta de su zona y no se sale de la foto', () => {
    for (const format of ['vertical', 'historia'] as const) {
      const box = fotoPhotoBox(format)
      for (const focal of [
        { focalX: 0, focalY: 0, focalZoom: 1 },
        { focalX: 1, focalY: 1, focalZoom: 1.6 },
        { focalX: 0.5, focalY: 0.3, focalZoom: 1.2 },
      ]) {
        const { crop, offset } = fotoPlacement(4000, 3000, focal, format)
        // Si la foto bajó, lo que se usa ocupa solo el resto de la zona.
        expect(crop.width / crop.height).toBeCloseTo(box.width / (box.height * (1 - offset)), 1)
        expect(crop.left).toBeGreaterThanOrEqual(0)
        expect(crop.top).toBeGreaterThanOrEqual(0)
        expect(crop.left + crop.width).toBeLessThanOrEqual(4000)
        expect(crop.top + crop.height).toBeLessThanOrEqual(3000)
      }
    }
  })

  it('el zoom acerca y queda entre 1,0 y 1,6 (por defecto 1,2)', () => {
    const at = (focalZoom?: number) =>
      fotoPhotoCrop(4000, 3000, { focalX: 0.5, focalY: 0.4, focalZoom }, 'vertical')
    expect(at(1.6).width).toBeLessThan(at(1).width)
    expect(at(3).width).toBe(at(1.6).width)
    expect(at(undefined).width).toBe(at(1.2).width)
  })

  it('si la cara está muy arriba en la foto, la baja dentro de su zona: nunca queda bajo el título', () => {
    // Una foto horizontal con la cara al 10 % de su alto: el recorte no alcanza a bajarla.
    const focal = { focalX: 0.5, focalY: 0.1, focalZoom: 1.2 }
    const { crop, offset } = fotoPlacement(4000, 2667, focal, 'historia')
    expect(offset).toBeGreaterThan(0)
    expect(crop.top).toBe(0)
    const [, top, , height] = FOTO_ZONES.historia.foto
    const faceInZone = offset + ((0.1 * 2667 - crop.top) / crop.height) * (1 - offset)
    expect(top + faceInZone * height).toBeCloseTo(FOTO_BLEND.historia.faceY * 100, 0)
    // Lo que se usa de la foto ocupa el resto de la zona, con su misma proporción.
    const box = fotoPhotoBox('historia')
    expect(crop.width / crop.height).toBeCloseTo(box.width / (box.height * (1 - offset)), 1)
  })

  it('si el encuadre alcanza, no la baja', () => {
    expect(fotoPlacement(2000, 6000, { focalX: 0.5, focalY: 0.5, focalZoom: 1 }, 'historia').offset).toBe(0)
  })

  it('deja el punto focal a la altura de la cara pedida en el lienzo', () => {
    // Una foto alta: hay margen para mover el recorte hacia arriba y abajo.
    for (const format of ['vertical', 'historia'] as const) {
      const crop = fotoPhotoCrop(2000, 6000, { focalX: 0.5, focalY: 0.5, focalZoom: 1 }, format)
      const focalInCrop = (0.5 * 6000 - crop.top) / crop.height
      expect(focalInCrop).toBeCloseTo(fotoFocalAnchor(format), 2)
      const [, top, , height] = FOTO_ZONES[format].foto
      expect(top + focalInCrop * height).toBeCloseTo(FOTO_BLEND[format].faceY * 100, 1)
    }
  })
})

describe('textos de la P6', () => {
  it('el marcador va local – visita', () => {
    expect(scoreLine(match({ homeScore: 2, awayScore: 0 }))).toBe('2 – 0')
  })

  for (const format of ['vertical', 'historia'] as const) {
    for (const hasPhoto of [true, false]) {
      it(`${format}${hasPhoto ? '' : ' sin foto'}: todo cabe, también con penales y nombres largos`, () => {
        const fits = fotoTextFits(
          match({
            venueName: 'Complejo Deportivo Municipal Profesor Juan Pérez de Sagrada Familia',
            roundLabel: 'Semifinal de la Copa de Campeones',
          }),
          format,
          fonts,
          hasPhoto,
        )
        expect(fits.title.fits).toBe(true)
        expect(fits.series.fits).toBe(true)
        expect(fits.round?.fits).toBe(true)
        expect(fits.score.fits).toBe(true)
        expect(fits.penalties?.fits).toBe(true)
        expect(fits.data.fits).toBe(true)
        // La cancha va entera, nunca con «…».
        expect(fits.data.lines.join(' ')).toContain(
          'COMPLEJO DEPORTIVO MUNICIPAL PROFESOR JUAN PÉREZ DE SAGRADA FAMILIA',
        )
        expect(fits.data.lines.join(' ')).not.toContain('…')
        expect(fits.penalties?.lines).toEqual(['PENALES 4 – 3'])
      })
    }
  }

  it('sin penales ni fase no dibuja esas líneas', () => {
    const fits = fotoTextFits(
      match({ homePenalties: null, awayPenalties: null, roundLabel: null }),
      'vertical',
      fonts,
      true,
    )
    expect(fits.penalties).toBeNull()
    expect(fits.round).toBeNull()
  })
})

describe('texto sugerido de la P6', () => {
  const input = {
    clubName: 'Cachorros',
    rivalName: 'Deportivo Ejemplo',
    seriesName: 'Segunda',
    roundLabel: 'Cuartos de final',
    venueName: 'Estadio Municipal',
    clubSide: 'local' as const,
    homeScore: 1,
    awayScore: 1,
    homePenalties: 4,
    awayPenalties: 3,
    credit: 'Ana Pérez',
  }

  it('lleva el resultado, los penales y «Foto: [crédito]»', () => {
    expect(fotoCaption(input)).toBe(
      [
        'RESULTADO FINAL · Cuartos de final',
        'Segunda: Cachorros 1 – 1 Deportivo Ejemplo (penales 4 – 3)',
        '📍 Estadio Municipal',
        'Foto: Ana Pérez',
      ].join('\n'),
    )
  })

  it('de visita, el rival va primero; sin crédito no hay línea de foto', () => {
    const text = fotoCaption({
      ...input,
      clubSide: 'visita',
      homePenalties: null,
      awayPenalties: null,
      credit: null,
    })
    expect(text).toContain('Segunda: Deportivo Ejemplo 1 – 1 Cachorros')
    expect(text).not.toContain('Foto:')
    expect(text).not.toContain('penales')
  })
})
