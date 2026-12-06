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
  fotoTextFits,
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
      // El último 10 % de la foto, ya casi negro.
      expect(fotoFade(0.9, format)).toBeLessThanOrEqual(0.05)
    })

    it(`${format}: con foto, escudos y marcador grandes (cerca de la versión sin foto)`, () => {
      expect(FOTO_ZONES[format].escudos[3]).toBeGreaterThanOrEqual(FOTO_NO_PHOTO_CRESTS[format][3] * 0.65)
    })
  }

  it('historia: los textos dentro del área segura', () => {
    for (const [name, [, y, , height]] of textZones('historia')) {
      expect(y, name).toBeGreaterThanOrEqual(STORY_SAFE_AREA.top)
      expect(y + height, name).toBeLessThanOrEqual(STORY_SAFE_AREA.bottom)
    }
  })

  it('historia: fundido de 15 % y degradado de 25 % (pregunta 12 del plan)', () => {
    expect(FOTO_BLEND.historia.fadeIn).toBe(0.15)
    expect(FOTO_BLEND.historia.titleShade).toBe(25)
  })

  it('solo en 4:5 y 9:16, en JPEG, y solo con el partido terminado', () => {
    expect(templateFormats('foto')).toEqual(['vertical', 'historia'])
    expect(shareExt({ template: 'foto', format: 'vertical' })).toBe('jpg')
    expect(fotoFitsStatus('finalizado')).toBe(true)
    expect(fotoFitsStatus('programado')).toBe(false)
  })
})

describe('fundidos de la foto', () => {
  for (const format of ['vertical', 'historia'] as const) {
    it(`${format}: entra desde negro, se ve entera al medio y sale a negro`, () => {
      const { fadeIn, fadeOutFrom } = FOTO_BLEND[format]
      expect(fotoFade(0, format)).toBe(0)
      expect(fotoFade(fadeIn / 2, format)).toBeCloseTo(0.5)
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

describe('recorte de la foto', () => {
  it('tiene la proporción exacta de su zona y no se sale de la foto', () => {
    for (const format of ['vertical', 'historia'] as const) {
      const box = fotoPhotoBox(format)
      for (const focal of [
        { focalX: 0, focalY: 0, focalZoom: 1 },
        { focalX: 1, focalY: 1, focalZoom: 1.6 },
        { focalX: 0.5, focalY: 0.3, focalZoom: 1.2 },
      ]) {
        const crop = fotoPhotoCrop(4000, 3000, focal, format)
        expect(crop.width / crop.height).toBeCloseTo(box.width / box.height, 2)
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
