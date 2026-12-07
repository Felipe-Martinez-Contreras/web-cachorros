import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { santiagoWallTime } from '@/features/matches/lib/schedule'
import type { CardMatch } from '@/features/share/dto'
import {
  AFICHE_TITLE,
  type AficheFonts,
  aficheCaption,
  aficheDataParts,
  aficheRound,
  aficheTextFits,
  crestsCenter,
  DATA_LINE_HEIGHT,
  fitDataText,
  MAX_AFICHE_SPONSORS,
  SPONSOR_BOX_RATIO,
  SPONSOR_GAP,
  SPONSOR_LOGO_MAX,
  sponsorGrid,
  sponsorLogoSize,
} from '@/features/share/lib/afiche'
import { fitText, readFontMetrics, textWidthEm } from '@/features/share/lib/font-metrics'
import { AFICHE_ZONES, FOTO_ZONES, zoneBox } from '@/features/share/lib/zones'

const fontDir = path.resolve('src', 'assets', 'fonts', 'og')
const fonts: AficheFonts = {
  title: readFontMetrics(readFileSync(path.join(fontDir, 'Anton-Regular.ttf'))),
  data: readFontMetrics(readFileSync(path.join(fontDir, 'BarlowCondensed-Bold.ttf'))),
}

const at = (day: string, time: string) => santiagoWallTime(day, time).toISOString()

const match = (over: Partial<CardMatch> = {}): CardMatch => ({
  clubSide: 'local',
  home: { name: 'Cachorros', crest: null },
  away: { name: 'Deportivo Ejemplo', crest: null },
  seriesName: 'Segunda',
  competitionName: 'Campeonato',
  roundLabel: 'Cuartos de final',
  kickoffAt: at('2026-12-08', '15:30'),
  venueName: 'Estadio Municipal',
  status: 'programado',
  resolution: 'normal',
  homeScore: 0,
  awayScore: 0,
  homePenalties: null,
  awayPenalties: null,
  ...over,
})

describe('métricas de la fuente', () => {
  it('lee los anchos reales de los glifos', () => {
    expect(fonts.title.unitsPerEm).toBe(2048)
    expect(textWidthEm('W', fonts.title)).toBeGreaterThan(textWidthEm('I', fonts.title))
    expect(textWidthEm('ÑÓ', fonts.data)).toBeGreaterThan(0)
    // El espaciado suma entre cada par de letras.
    expect(textWidthEm('AB', fonts.data, 0.1)).toBeCloseTo(textWidthEm('AB', fonts.data) + 0.1)
  })

  it('lee un cmap de formato 12', () => {
    // Fuente mínima: head, hhea, hmtx (glifo 0 de 500 y glifo 1 de 1000) y un cmap 12 con «A» → glifo 1.
    const tables: [string, Uint8Array][] = []
    const head = new Uint8Array(54)
    new DataView(head.buffer).setUint16(18, 1000)
    const hhea = new Uint8Array(36)
    new DataView(hhea.buffer).setUint16(34, 2)
    const hmtx = new Uint8Array(8)
    new DataView(hmtx.buffer).setUint16(0, 500)
    new DataView(hmtx.buffer).setUint16(4, 1000)
    const cmap = new Uint8Array(4 + 8 + 28)
    const c = new DataView(cmap.buffer)
    c.setUint16(2, 1)
    c.setUint16(4, 3)
    c.setUint16(6, 10)
    c.setUint32(8, 12)
    c.setUint16(12, 12)
    c.setUint32(12 + 12, 1)
    c.setUint32(12 + 16, 0x41)
    c.setUint32(12 + 20, 0x41)
    c.setUint32(12 + 24, 1)
    tables.push(['cmap', cmap], ['head', head], ['hhea', hhea], ['hmtx', hmtx])
    const total = 12 + tables.length * 16 + tables.reduce((sum, [, data]) => sum + data.length, 0)
    const font = new Uint8Array(total)
    const view = new DataView(font.buffer)
    view.setUint16(4, tables.length)
    let offset = 12 + tables.length * 16
    tables.forEach(([tag, data], index) => {
      const record = 12 + index * 16
      for (let i = 0; i < 4; i++) view.setUint8(record + i, tag.charCodeAt(i))
      view.setUint32(record + 8, offset)
      view.setUint32(record + 12, data.length)
      font.set(data, offset)
      offset += data.length
    })
    const metrics = readFontMetrics(font)
    expect(metrics.advance(0x41)).toBe(1000)
    expect(metrics.advance(0x42)).toBe(500)
  })
})

describe('fitText', () => {
  it('elige el tamaño mayor que cabe en el ancho y el alto', () => {
    const fit = fitText('PRÓXIMO PARTIDO', fonts.title, { width: 900, height: 115, minSize: 40 })
    expect(fit.fits).toBe(true)
    expect(fit.lines).toEqual(['PRÓXIMO PARTIDO'])
    expect(textWidthEm(fit.lines[0] ?? '', fonts.title) * fit.size).toBeLessThanOrEqual(900)
    expect(fit.size).toBeLessThanOrEqual(115)
  })

  it('parte en líneas solo si no cabe en una', () => {
    const fit = fitText('SOCIAL Y DEPORTIVO POBLACIÓN EJEMPLO DEL SUR', fonts.title, {
      width: 500,
      height: 100,
      maxLines: 2,
      minSize: 20,
    })
    expect(fit.fits).toBe(true)
    expect(fit.lines).toHaveLength(2)
  })

  it('avisa si ni con la letra mínima cabe', () => {
    const fit = fitText('UN TEXTO DEMASIADO LARGO PARA UNA CAJA CHICA', fonts.data, {
      width: 100,
      height: 20,
      minSize: 18,
    })
    expect(fit.fits).toBe(false)
    expect(fit.size).toBe(18)
  })

  it('un texto vacío no ocupa líneas', () => {
    expect(fitText('  ', fonts.data, { width: 100, height: 20, minSize: 10 }).lines).toEqual([])
  })
})

describe('textos del afiche', () => {
  it('la fase sale del round_label, en mayúsculas; vacía o marcador, no se dibuja', () => {
    expect(aficheRound('Cuartos de final')).toBe('CUARTOS DE FINAL')
    expect(aficheRound('')).toBeNull()
    expect(aficheRound(null)).toBeNull()
    expect(aficheRound('[COMPLETAR: fase]')).toBeNull()
  })

  describe('línea de datos', () => {
    const box = { width: 950, height: 61 }
    const parts = (venue: string | null) => aficheDataParts(at('2026-12-08', '15:30'), venue)

    it('va en una línea con la fecha larga si cabe', () => {
      expect(fitDataText(parts('Estadio Municipal'), fonts.data, box).lines).toEqual([
        'MARTES 8 DE DICIEMBRE · 15:30 H · ESTADIO MUNICIPAL',
      ])
      expect(fitDataText(parts(null), fonts.data, box).lines).toEqual(['MARTES 8 DE DICIEMBRE · 15:30 H'])
    })

    it('después con la fecha corta, y achica la letra antes de pasar a dos líneas', () => {
      const venue = 'Estadio Municipal de Sagrada Familia Norte'
      const fit = fitDataText(parts(venue), fonts.data, box)
      expect(fit.lines).toEqual([`MAR 8 DIC · 15:30 H · ${venue.toUpperCase()}`])
    })

    it('nunca corta la cancha con «…»: pasa a dos líneas (fecha y hora / cancha)', () => {
      const venue = 'Complejo Deportivo Municipal Población Ejemplo del Sur, cancha 2 y camarines nuevos'
      const fit = fitDataText(parts(venue), fonts.data, box)
      expect(fit.fits).toBe(true)
      expect(fit.lines).toHaveLength(2)
      expect(fit.lines[1]).toBe(venue.toUpperCase())
      expect(fit.lines.join(' ')).not.toContain('…')
      for (const line of fit.lines)
        expect(textWidthEm(line, fonts.data, 0.04) * fit.size).toBeLessThanOrEqual(box.width)
      expect(fit.lines.length * fit.size * DATA_LINE_HEIGHT).toBeLessThanOrEqual(box.height)
    })

    it('no dibuja los marcadores pendientes', () => {
      expect(fitDataText(parts('[COMPLETAR: cancha]'), fonts.data, box).lines).toEqual([
        'MARTES 8 DE DICIEMBRE · 15:30 H',
      ])
    })
  })

  const hardest = [
    match(),
    match({
      clubSide: 'visita',
      home: { name: 'Social y Deportivo Población Ejemplo del Sur', crest: null },
      away: { name: 'Cachorros', crest: null },
      seriesName: 'Senior 35',
      roundLabel: 'Final campeón general',
      kickoffAt: at('2026-12-27', '11:00'),
      venueName: 'Complejo Deportivo Municipal Población Ejemplo del Sur, cancha 2',
    }),
    match({
      away: { name: 'Deportivo Unión San Rafael de Sagrada Familia', crest: null },
      seriesName: 'Tercera',
      roundLabel: 'Cuartos de final · Vuelta',
      kickoffAt: at('2026-12-09', '20:00'),
      venueName: 'Estadio Municipal de Sagrada Familia',
    }),
  ]

  for (const format of ['vertical', 'historia'] as const) {
    it(`${format}: todos los textos caben en su zona, aun con los nombres más largos`, () => {
      const { width, height } = {
        vertical: { width: 1080, height: 1350 },
        historia: { width: 1080, height: 1920 },
      }[format]
      const box = (zone: keyof (typeof AFICHE_ZONES)['vertical']) =>
        zoneBox(AFICHE_ZONES[format][zone], width, height)
      for (const data of hardest) {
        const fits = aficheTextFits({ match: data }, format, fonts)
        const within = (
          fit: { size: number; lines: string[]; fits: boolean },
          metrics: AficheFonts['title'],
          maxWidth: number,
          maxHeight: number,
          spacing = 0,
          lineHeight = 1,
        ) => {
          expect(fit.fits).toBe(true)
          for (const line of fit.lines)
            expect(textWidthEm(line, metrics, spacing) * fit.size).toBeLessThanOrEqual(maxWidth)
          expect(fit.lines.length * fit.size * lineHeight).toBeLessThanOrEqual(maxHeight)
        }
        within(fits.title, fonts.title, box('titulo').width, box('titulo').height)
        expect(fits.title.lines).toEqual([AFICHE_TITLE])
        if (fits.round) within(fits.round, fonts.title, box('fase').width, box('fase').height)
        const center = crestsCenter(box('escudos'))
        within(fits.rival, fonts.title, center.width, center.nameHeight, 0, 1.12)
        within(fits.series, fonts.data, box('serie').width * 0.84, box('serie').height, 0.08)
        const twoLines = fits.data.lines.length > 1
        within(
          fits.data,
          fonts.data,
          box('datos').width,
          box('datos').height,
          0.04,
          twoLines ? DATA_LINE_HEIGHT : 1,
        )
        // La cancha va entera y los datos no bajan de un tamaño legible.
        if (data.venueName) expect(fits.data.lines.join(' ')).toContain(data.venueName.toUpperCase())
        expect(fits.data.size).toBeGreaterThanOrEqual(
          Math.floor(box('datos').height * (twoLines ? 0.4 : 0.5)),
        )
      }
    })
  }

  describe('recuadros de los auspiciadores', () => {
    const formats = [
      ['afiche 4:5', zoneBox(AFICHE_ZONES.vertical.auspiciadores, 1080, 1350)],
      ['afiche 9:16', zoneBox(AFICHE_ZONES.historia.auspiciadores, 1080, 1920)],
      ['resultado 9:16', zoneBox(FOTO_ZONES.historia.auspiciadores, 1080, 1920)],
    ] as const

    for (const [name, box] of formats) {
      it(`${name}: todos iguales, de 1,6:1, dentro de la zona y del margen lateral`, () => {
        for (let count = 1; count <= MAX_AFICHE_SPONSORS; count++) {
          const grid = sponsorGrid(box, count)
          expect(grid.boxWidth / grid.boxHeight).toBeCloseTo(SPONSOR_BOX_RATIO)
          expect(grid.gap).toBe(SPONSOR_GAP)
          expect(grid.rows.flat()).toEqual(Array.from({ length: count }, (_, index) => index))
          for (const row of grid.rows) {
            expect(row.length * grid.boxWidth + (row.length - 1) * grid.gap).toBeLessThanOrEqual(
              box.width + 1e-6,
            )
          }
          const rows = grid.rows.length
          expect(rows * grid.boxHeight + (rows - 1) * grid.gap).toBeLessThanOrEqual(box.height + 1e-6)
        }
      })
    }

    it('hasta 5 van en una fila; de 6 a 8, en dos filas de 4', () => {
      const box = zoneBox(FOTO_ZONES.historia.auspiciadores, 1080, 1920)
      expect(sponsorGrid(box, 5).rows).toEqual([[0, 1, 2, 3, 4]])
      expect(sponsorGrid(box, 6).rows).toEqual([
        [0, 1, 2, 3],
        [4, 5],
      ])
      expect(sponsorGrid(box, 8).rows.map((row) => row.length)).toEqual([4, 4])
    })

    it('con pocos auspiciadores los recuadros no crecen más que los de una fila de 5', () => {
      const box = zoneBox(FOTO_ZONES.historia.auspiciadores, 1080, 1920)
      expect(sponsorGrid(box, 2).boxWidth).toBeCloseTo(sponsorGrid(box, 5).boxWidth)
    })
  })

  describe('tamaño óptico del logo', () => {
    const [boxWidth, boxHeight] = [180, 112.5]
    const maxWidth = boxWidth * SPONSOR_LOGO_MAX.width
    const maxHeight = boxHeight * SPONSOR_LOGO_MAX.height

    it('nunca pasa del 70 % del ancho ni del 72 % del alto del recuadro', () => {
      for (const image of [
        { width: 900, height: 200, coverage: 0.3 },
        { width: 200, height: 200, coverage: 0.2 },
        { width: 200, height: 600, coverage: 1 },
        { width: 400, height: 400 },
      ]) {
        const size = sponsorLogoSize(image, boxWidth, boxHeight)
        expect(size.width).toBeLessThanOrEqual(Math.ceil(maxWidth))
        expect(size.height).toBeLessThanOrEqual(Math.ceil(maxHeight))
        expect(size.width / size.height).toBeCloseTo(image.width / image.height, 1)
      }
    })

    it('un logo que ocupa poco se agranda: uno redondo y uno ancho se acercan en área visible', () => {
      const round = { width: 400, height: 400, coverage: 0.785 }
      const square = { width: 400, height: 400, coverage: 1 }
      const wide = { width: 900, height: 220, coverage: 0.55 }
      const area = (image: { width: number; height: number; coverage: number }) => {
        const size = sponsorLogoSize(image, boxWidth, boxHeight)
        return size.width * size.height * image.coverage
      }
      // El redondo crece más que el cuadrado lleno, hasta pesar parecido.
      expect(sponsorLogoSize(round, boxWidth, boxHeight).height).toBeGreaterThan(
        sponsorLogoSize(square, boxWidth, boxHeight).height,
      )
      expect(area(round) / area(square)).toBeGreaterThan(0.85)
      // El ancho llega al 70 % del ancho (su tope): no se agranda más.
      expect(sponsorLogoSize(wide, boxWidth, boxHeight).width).toBe(Math.round(maxWidth))
    })
  })

  it('el texto sugerido trae fase, serie, rival, día, hora y cancha', () => {
    const text = aficheCaption({
      clubName: 'Cachorros',
      rivalName: 'Deportivo Ejemplo',
      seriesName: 'Segunda',
      roundLabel: 'Cuartos de final',
      kickoffAt: at('2026-12-08', '15:30'),
      venueName: 'Estadio Municipal',
      clubSide: 'visita',
    })
    expect(text).toBe(
      [
        'PRÓXIMO PARTIDO · Cuartos de final',
        'Segunda: Deportivo Ejemplo vs Cachorros',
        '📅 Martes 8 de diciembre, 15:30 h',
        '📍 Estadio Municipal',
        '¡Vamos, Cachorros! 🧡',
      ].join('\n'),
    )
    const plain = aficheCaption({
      clubName: 'Cachorros',
      rivalName: 'Rival',
      seriesName: 'Honor',
      roundLabel: null,
      kickoffAt: at('2026-12-08', '15:30'),
      venueName: null,
      clubSide: 'local',
    })
    expect(plain.split('\n')[0]).toBe('PRÓXIMO PARTIDO')
    expect(plain).not.toContain('📍')
  })
})
