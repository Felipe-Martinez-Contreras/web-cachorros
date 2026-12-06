import { CARD_PHOTO_ZOOM, clampCardZoom, penaltiesLine } from '@/features/matches/lib/quick-result'
import { formatDayMonth, formatLongDate } from '@/lib/format'
import { type CropRect, type FocalPoint, focalCrop } from '@/lib/images/focal-crop'
import type { CardMatch } from '../dto'
import { type AficheFonts, aficheRound, DATA_TRACKING, SERIES_TRACKING } from './afiche'
import { clampText, SHARE_FORMATS } from './cards'
import { type FitOptions, fitText } from './font-metrics'
import {
  FOTO_BLEND,
  FOTO_NO_PHOTO_CRESTS,
  FOTO_ZONES,
  fotoFocalAnchor,
  type ZoneBox,
  type ZoneFormat,
  zoneBox,
} from './zones'

// Piezas puras de la P6 «Resultado final» (foto completa): el recorte de la foto, sus fundidos, los textos
// medidos y el texto sugerido.

export const FOTO_TITLE = 'RESULTADO FINAL'

/** La P6 se ofrece cuando el partido terminó. */
export function fotoFitsStatus(status: string): boolean {
  return status === 'finalizado'
}

/** La zona de la foto en px. */
export function fotoPhotoBox(format: ZoneFormat): ZoneBox {
  const { width, height } = SHARE_FORMATS[format]
  return zoneBox(FOTO_ZONES[format].foto, width, height)
}

/**
 * El recorte de la foto para su zona: la proporción exacta, el punto focal a la altura de la cara pedida en el
 * lienzo y el zoom de la tarjeta (1,0 a 1,6).
 */
export function fotoPhotoCrop(
  width: number,
  height: number,
  focal: FocalPoint,
  format: ZoneFormat,
): CropRect {
  const box = fotoPhotoBox(format)
  const zoom = clampCardZoom(focal.focalZoom ?? CARD_PHOTO_ZOOM.default)
  return focalCrop(
    width,
    height,
    box.width / box.height,
    { ...focal, focalZoom: zoom },
    fotoFocalAnchor(format),
  )
}

/**
 * Cuánto de la foto se ve a la altura `y` (fracción de su alto): sube de 0 a 1 hasta `fadeIn`, se mantiene y
 * baja a 0 desde `fadeOutFrom` hasta el pie. Sobre el lienzo negro, multiplicar por esto es fundir a negro.
 */
export function fotoFade(y: number, format: ZoneFormat): number {
  const { fadeIn, fadeOutFrom } = FOTO_BLEND[format]
  const top = fadeIn > 0 ? Math.min(1, Math.max(0, y / fadeIn)) : 1
  const bottom = y <= fadeOutFrom ? 1 : Math.max(0, (1 - y) / (1 - fadeOutFrom))
  return Math.min(top, bottom)
}

/** «2 – 1» (local – visita). */
export function scoreLine(match: Pick<CardMatch, 'homeScore' | 'awayScore'>): string {
  return `${match.homeScore} – ${match.awayScore}`
}

/** «martes 8 de diciembre» (sin el año). */
function longDay(kickoffAt: string): string {
  return formatLongDate(kickoffAt).replace(/ de \d{4}$/, '')
}

/** La línea de datos de la P6 (fecha y cancha), de la más completa a la más corta. */
export function fotoDataLines(kickoffAt: string, venueName: string | null): string[] {
  const venue = venueName ? clampText(venueName, 60) : ''
  const join = (...parts: string[]) => parts.filter(Boolean).join(' · ').toUpperCase()
  const short = formatDayMonth(kickoffAt)
  return [join(longDay(kickoffAt), venue), join(short, venue), join(short, venue ? clampText(venue, 30) : '')]
}

/** Las zonas de la P6 en px; sin foto, los escudos y el marcador van grandes al centro. */
export function fotoBoxes(format: ZoneFormat, hasPhoto: boolean) {
  const { width, height } = SHARE_FORMATS[format]
  const zones = FOTO_ZONES[format]
  const box = (zone: keyof typeof zones) => zoneBox(zones[zone], width, height)
  return {
    titulo: box('titulo'),
    serie: box('serie'),
    fase: box('fase'),
    escudos: hasPhoto ? box('escudos') : zoneBox(FOTO_NO_PHOTO_CRESTS[format], width, height),
    datos: box('datos'),
    auspiciadores: box('auspiciadores'),
  }
}

/** La columna del centro de los escudos: el marcador (70 %) y, si hubo, los penales (30 %). */
export function scoreColumn(box: ZoneBox, withPenalties: boolean) {
  const gap = box.height * 0.2
  const width = box.width - 2 * box.height - 2 * gap
  const scoreHeight = withPenalties ? box.height * 0.7 : box.height
  return { gap, width, scoreHeight, penaltiesHeight: box.height - scoreHeight }
}

/** Cómo se mide cada texto de la P6: lo usan el render y las pruebas de que cabe. */
export function fotoTextFits(match: CardMatch, format: ZoneFormat, fonts: AficheFonts, hasPhoto: boolean) {
  const boxes = fotoBoxes(format, hasPhoto)
  const penalties = penaltiesLine(match)
  const column = scoreColumn(boxes.escudos, penalties !== null)
  const round = aficheRound(match.roundLabel)
  const info = boxes.datos
  const dataOptions: FitOptions = {
    width: info.width,
    height: info.height,
    minSize: info.height * 0.6,
    letterSpacing: DATA_TRACKING,
  }
  const candidates = fotoDataLines(match.kickoffAt, match.venueName)
  const data =
    candidates.map((text) => fitText(text, fonts.data, dataOptions)).find((fit) => fit.fits) ??
    fitText(candidates.at(-1) ?? '', fonts.data, { ...dataOptions, minSize: info.height * 0.4 })
  return {
    title: fitText(FOTO_TITLE, fonts.title, {
      width: boxes.titulo.width,
      height: boxes.titulo.height,
      minSize: boxes.titulo.height * 0.5,
    }),
    series: fitText(match.seriesName.toUpperCase(), fonts.data, {
      width: boxes.serie.width * 0.8,
      height: boxes.serie.height * 0.8,
      minSize: boxes.serie.height * 0.4,
      letterSpacing: SERIES_TRACKING,
    }),
    round: round
      ? fitText(round, fonts.data, {
          width: boxes.fase.width,
          height: boxes.fase.height * 0.85,
          minSize: boxes.fase.height * 0.4,
          letterSpacing: SERIES_TRACKING,
        })
      : null,
    score: fitText(scoreLine(match), fonts.title, {
      width: column.width,
      height: column.scoreHeight,
      minSize: column.scoreHeight * 0.4,
    }),
    penalties: penalties
      ? fitText(penalties, fonts.data, {
          width: column.width,
          height: column.penaltiesHeight,
          maxSize: column.penaltiesHeight * 0.85,
          minSize: column.penaltiesHeight * 0.4,
          letterSpacing: DATA_TRACKING,
        })
      : null,
    data,
  }
}

export type FotoCaptionInput = {
  clubName: string
  rivalName: string
  seriesName: string
  roundLabel: string | null
  venueName: string | null
  clubSide: 'local' | 'visita'
  homeScore: number
  awayScore: number
  homePenalties: number | null
  awayPenalties: number | null
  /** Crédito de la foto; sin foto o sin crédito, no se agrega la línea. */
  credit: string | null
}

/** Texto sugerido para acompañar la P6: resultado (con penales) y «Foto: [crédito]». */
export function fotoCaption(input: FotoCaptionInput): string {
  const round = clampText(input.roundLabel ?? '', 40)
  const [home, away] =
    input.clubSide === 'local' ? [input.clubName, input.rivalName] : [input.rivalName, input.clubName]
  const penalties =
    input.homePenalties !== null && input.awayPenalties !== null
      ? ` (penales ${input.homePenalties} – ${input.awayPenalties})`
      : ''
  const credit = input.credit ? clampText(input.credit, 120) : ''
  return [
    `RESULTADO FINAL${round ? ` · ${round}` : ''}`,
    `${input.seriesName}: ${home} ${input.homeScore} – ${input.awayScore} ${away}${penalties}`,
    input.venueName ? `📍 ${clampText(input.venueName, 80)}` : null,
    credit ? `Foto: ${credit}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
}
