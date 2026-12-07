import { formatDayMonth, formatLongDate, formatTime } from '@/lib/format'
import { opticalGain } from '@/lib/images/crest'
import type { AficheCardData } from '../dto'
import { clampText, SHARE_FORMATS } from './cards'
import { type FitOptions, type FitResult, type FontMetrics, fitText, textWidthEm } from './font-metrics'
import { AFICHE_ZONES, type ZoneBox, type ZoneFormat, zoneBox } from './zones'

// Piezas puras del afiche P4 «Próximo partido»: los textos que dibuja y el texto sugerido para copiar.

/** Auspiciadores que caben en la franja del afiche (pregunta 20 del plan: todos los activos, máximo 8). */
export const MAX_AFICHE_SPONSORS = 8

/** La fase del afiche: el `round_label` del partido en mayúsculas; vacío o solo un marcador, no se dibuja. */
export function aficheRound(roundLabel: string | null | undefined): string | null {
  const clean = clampText(roundLabel ?? '', 40)
  return clean ? clean.toUpperCase() : null
}

/** «martes 8 de diciembre» (sin el año). */
function longDay(kickoffAt: string): string {
  return formatLongDate(kickoffAt).replace(/ de \d{4}$/, '')
}

/** Alto de línea de los datos cuando van en dos líneas (las tildes no chocan con la línea de arriba). */
export const DATA_LINE_HEIGHT = 1.12

/** La cancha tal como se dibuja: sin marcadores pendientes y nunca cortada. */
function cardVenue(venueName: string | null): string {
  return venueName ? clampText(venueName, Number.POSITIVE_INFINITY) : ''
}

/**
 * La línea de datos de una tarjeta con zonas (fecha, hora si hay y cancha), sin cortar nunca la cancha: en una
 * línea con la fecha larga y luego con la corta (con la letra hasta `minRatio` del alto de la zona); si no
 * cabe, la línea corta achicada hasta la mitad del alto; y si tampoco, en dos líneas (fecha y hora / cancha),
 * con la letra que haga falta.
 */
export function fitDataText(
  parts: { longDay: string; shortDay: string; time: string | null; venueName: string | null },
  metrics: FontMetrics,
  box: Pick<ZoneBox, 'width' | 'height'>,
  minRatio = 0.62,
): FitResult {
  const venue = cardVenue(parts.venueName)
  const join = (...items: (string | null)[]) => items.filter(Boolean).join(' · ').toUpperCase()
  const options: FitOptions = {
    width: box.width,
    height: box.height,
    minSize: box.height * minRatio,
    letterSpacing: DATA_TRACKING,
  }
  for (const text of [join(parts.longDay, parts.time, venue), join(parts.shortDay, parts.time, venue)]) {
    const fit = fitText(text, metrics, options)
    if (fit.fits) return fit
  }
  const shrunk = fitText(join(parts.shortDay, parts.time, venue), metrics, {
    ...options,
    minSize: box.height * 0.5,
  })
  if (shrunk.fits || !venue) return shrunk
  const long = join(parts.longDay, parts.time)
  const venueLine = venue.toUpperCase()
  const first =
    textWidthEm(long, metrics, DATA_TRACKING) <= textWidthEm(venueLine, metrics, DATA_TRACKING)
      ? long
      : join(parts.shortDay, parts.time)
  return fitLines([first, venueLine], metrics, box, DATA_LINE_HEIGHT, DATA_TRACKING)
}

/**
 * La línea de datos va al 70 % del tamaño que tenía (sus zonas también miden el 70 % de antes): se mide como
 * antes, en una zona de su alto original, y se achica. Así no cambia qué texto elige (fecha larga o corta, una
 * o dos líneas), solo su tamaño.
 */
export const DATA_SCALE = 0.7

/** `fitDataText` sobre la zona achicada (`DATA_SCALE`): el mismo texto de antes, al 70 %. */
export function fitScaledDataText(
  parts: Parameters<typeof fitDataText>[0],
  metrics: FontMetrics,
  box: Pick<ZoneBox, 'width' | 'height'>,
  minRatio?: number,
): FitResult {
  const fit = fitDataText(parts, metrics, { width: box.width, height: box.height / DATA_SCALE }, minRatio)
  return { ...fit, size: Math.floor(fit.size * DATA_SCALE) }
}

/** Líneas ya decididas, con la letra mayor con la que caben todas (siempre caben: la letra se achica). */
function fitLines(
  lines: string[],
  metrics: FontMetrics,
  box: Pick<ZoneBox, 'width' | 'height'>,
  lineHeight: number,
  letterSpacing: number,
): FitResult {
  const widest = Math.max(...lines.map((line) => textWidthEm(line, metrics, letterSpacing)))
  const size = Math.floor(Math.min(box.height / (lines.length * lineHeight), box.width / widest))
  return { size, lines, fits: true }
}

/** Las partes de la línea de datos del afiche: fecha larga, corta, hora y cancha. */
export function aficheDataParts(kickoffAt: string, venueName: string | null) {
  return {
    longDay: longDay(kickoffAt),
    shortDay: formatDayMonth(kickoffAt),
    time: `${formatTime(kickoffAt)} H`,
    venueName,
  }
}

export type AficheCaptionInput = {
  clubName: string
  rivalName: string
  seriesName: string
  roundLabel: string | null
  kickoffAt: string
  venueName: string | null
  clubSide: 'local' | 'visita'
}

/** Texto sugerido para acompañar el afiche en redes. */
export function aficheCaption(input: AficheCaptionInput): string {
  const round = clampText(input.roundLabel ?? '', 40)
  const day = longDay(input.kickoffAt).replace(/^./, (letter) => letter.toUpperCase())
  const versus =
    input.clubSide === 'local'
      ? `${input.clubName} vs ${input.rivalName}`
      : `${input.rivalName} vs ${input.clubName}`
  return [
    `PRÓXIMO PARTIDO${round ? ` · ${round}` : ''}`,
    `${input.seriesName}: ${versus}`,
    `📅 ${day}, ${formatTime(input.kickoffAt)} h`,
    input.venueName ? `📍 ${clampText(input.venueName, 80)}` : null,
    `¡Vamos, ${input.clubName}! 🧡`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
}

export const AFICHE_TITLE = 'PRÓXIMO PARTIDO'

/** Métricas de las dos fuentes del afiche: Anton (títulos) y Barlow Condensed Bold (datos). */
export type AficheFonts = { title: FontMetrics; data: FontMetrics }

/** Espaciado de letras (em) de los datos y de la serie. */
export const DATA_TRACKING = 0.04
export const SERIES_TRACKING = 0.08

/** Cómo se mide cada texto del afiche: lo usan el render y las pruebas de que cabe. */
export function aficheTextFits(data: Pick<AficheCardData, 'match'>, format: ZoneFormat, fonts: AficheFonts) {
  const { width, height } = SHARE_FORMATS[format]
  const zones = AFICHE_ZONES[format]
  const box = (zone: keyof typeof zones) => zoneBox(zones[zone], width, height)
  const title = box('titulo')
  const phase = box('fase')
  const crests = box('escudos')
  const series = box('serie')
  const info = box('datos')
  const rival = data.match.clubSide === 'local' ? data.match.away : data.match.home
  const center = crestsCenter(crests)
  const round = aficheRound(data.match.roundLabel)

  const dataFit = fitScaledDataText(
    aficheDataParts(data.match.kickoffAt, data.match.venueName),
    fonts.data,
    info,
  )

  return {
    title: fitText(AFICHE_TITLE, fonts.title, {
      width: title.width,
      height: title.height,
      minSize: title.height * 0.5,
    }),
    // La fase no llena su zona: con el acercamiento del fondo, en la historia el papel termina justo debajo.
    round: round
      ? fitText(round, fonts.title, {
          width: phase.width,
          height: phase.height,
          maxSize: phase.height * 0.86,
          minSize: phase.height * 0.5,
        })
      : null,
    rival: fitText(rival.name.toUpperCase(), fonts.title, {
      width: center.width,
      height: center.nameHeight,
      maxLines: 2,
      lineHeight: RIVAL_LINE_HEIGHT,
      maxSize: center.nameHeight * 0.62,
      minSize: center.nameHeight * 0.24,
    }),
    series: fitText(data.match.seriesName.toUpperCase(), fonts.data, {
      width: series.width * 0.84,
      height: series.height * 0.8,
      minSize: series.height * 0.4,
      letterSpacing: SERIES_TRACKING,
    }),
    data: dataFit,
  }
}

/** Alto de línea del rival en dos líneas: deja lugar a las tildes de la segunda. */
export const RIVAL_LINE_HEIGHT = 1.12

/** La columna del centro de los escudos: «VS» arriba y el nombre del rival debajo. */
export function crestsCenter(box: ZoneBox) {
  const gap = box.height * 0.16
  const width = box.width - 2 * box.height - 2 * gap
  const versus = box.height * 0.3
  return { gap, width, versus, nameHeight: box.height - versus }
}

/** Proporción (ancho / alto) de cada recuadro de auspiciador. */
export const SPONSOR_BOX_RATIO = 1.6
/** Separación entre recuadros (y entre filas), en px del lienzo. */
export const SPONSOR_GAP = 14
/** Hasta 5 van en una fila; de 6 a 8, en dos filas de 4. */
const SPONSORS_PER_ROW = 4
const SINGLE_ROW_MAX = 5
/** Lo máximo que ocupa un logo dentro de su recuadro (margen interno parejo). */
export const SPONSOR_LOGO_MAX = { width: 0.7, height: 0.72 } as const
/** Un logo que llena su espacio máximo ocupa esto de él; los que ocupan menos se agrandan (`opticalGain`). */
const SPONSOR_LOGO_BASE = 0.75

export type SponsorGrid = {
  /** Índices de los auspiciadores de cada fila. */
  rows: number[][]
  boxWidth: number
  boxHeight: number
  gap: number
}

/**
 * Los recuadros de la franja: todos iguales, de proporción `SPONSOR_BOX_RATIO`, en filas centradas. Nunca más
 * grandes que los de una fila de 5 a lo ancho de la zona (así se ven iguales con 2 o con 5 auspiciadores) ni
 * más altos de lo que deja la zona.
 */
export function sponsorGrid(box: Pick<ZoneBox, 'width' | 'height'>, count: number): SponsorGrid {
  const gap = SPONSOR_GAP
  if (count === 0) return { rows: [], boxWidth: 0, boxHeight: 0, gap }
  const perRow = count <= SINGLE_ROW_MAX ? count : SPONSORS_PER_ROW
  const rows: number[][] = []
  for (let index = 0; index < count; index += perRow) {
    rows.push(Array.from({ length: Math.min(perRow, count - index) }, (_, offset) => index + offset))
  }
  const widest = (columns: number) => (box.width - gap * (columns - 1)) / columns
  const boxHeight = Math.min(
    widest(SINGLE_ROW_MAX) / SPONSOR_BOX_RATIO,
    widest(perRow) / SPONSOR_BOX_RATIO,
    (box.height - gap * (rows.length - 1)) / rows.length,
  )
  return { rows, boxWidth: boxHeight * SPONSOR_BOX_RATIO, boxHeight, gap }
}

/**
 * Medida del logo dentro de su recuadro, con tamaño óptico: contenido en el 70 % del ancho y el 72 % del alto
 * y agrandado según lo que ocupa su silueta (`coverage`), sin pasarse de ese espacio. Así un logo ancho y uno
 * redondo pesan lo mismo.
 */
export function sponsorLogoSize(
  image: { width: number; height: number; coverage?: number },
  boxWidth: number,
  boxHeight: number,
): { width: number; height: number } {
  const maxWidth = boxWidth * SPONSOR_LOGO_MAX.width
  const maxHeight = boxHeight * SPONSOR_LOGO_MAX.height
  const ratio = image.width / image.height
  const fitWidth = Math.min(maxWidth, maxHeight * ratio)
  const fitHeight = fitWidth / ratio
  const coverage = Math.min(1, Math.max(0, image.coverage ?? 1))
  const area = ((fitWidth * fitHeight) / (maxWidth * maxHeight)) * coverage
  const scale = Math.min(SPONSOR_LOGO_BASE * opticalGain(area), maxWidth / fitWidth, maxHeight / fitHeight)
  return { width: Math.round(fitWidth * scale), height: Math.round(fitHeight * scale) }
}
