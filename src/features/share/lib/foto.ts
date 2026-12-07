import { CARD_PHOTO_ZOOM, clampCardZoom, penaltiesLine } from '@/features/matches/lib/quick-result'
import { formatDayMonth, formatLongDate } from '@/lib/format'
import { type CropRect, type FocalPoint, focalCrop } from '@/lib/images/focal-crop'
import type { CardMatch } from '../dto'
import { type AficheFonts, aficheRound, DATA_TRACKING, fitScaledDataText, SERIES_TRACKING } from './afiche'
import { clampText, SHARE_FORMATS } from './cards'
import { fitText } from './font-metrics'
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

export type FotoPlacement = {
  /** Lo que se toma de la foto original, en px. */
  crop: CropRect
  /**
   * Cuánto baja la foto dentro de su zona (fracción del alto de la zona) para que la cara quede a la altura
   * pedida: 0 si el encuadre alcanza. Lo de arriba queda en negro limpio y el borde de la foto entra con un degradado corto.
   */
  offset: number
}

/**
 * El encuadre de la foto en su zona: el recorte a su proporción con el zoom de la tarjeta (1,0 a 1,6) y el
 * punto focal a la altura de la cara pedida en el lienzo. Si la cara está tan arriba en la foto que el recorte
 * no alcanza, la foto baja dentro de su zona: la cara nunca queda bajo el título.
 */
export function fotoPlacement(
  width: number,
  height: number,
  focal: FocalPoint,
  format: ZoneFormat,
): FotoPlacement {
  const box = fotoPhotoBox(format)
  const zoom = clampCardZoom(focal.focalZoom ?? CARD_PHOTO_ZOOM.default)
  const anchor = fotoFocalAnchor(format)
  const crop = focalCrop(width, height, box.width / box.height, { ...focal, focalZoom: zoom }, anchor)
  const faceInCrop = (focal.focalY * height - crop.top) / crop.height
  const offset = Math.min(anchor, Math.max(0, anchor - faceInCrop))
  // Menos de medio punto es redondeo del recorte: no se baja.
  if (offset < 0.005) return { crop, offset: 0 }
  // Bajar la foto es usar solo la parte de arriba del recorte: el resto queda bajo el pie de la zona.
  const visible = Math.max(1, Math.round(crop.height * (1 - offset)))
  return { crop: { ...crop, height: visible }, offset }
}

/** El recorte de la foto para su zona (ver `fotoPlacement`). */
export function fotoPhotoCrop(
  width: number,
  height: number,
  focal: FocalPoint,
  format: ZoneFormat,
): CropRect {
  return fotoPlacement(width, height, focal, format).crop
}

/**
 * Largo (fracción del alto de la zona) del degradado a negro del borde de arriba cuando la foto bajó: el mismo
 * del fundido inferior, pero sin llegar a la cara (termina a medio camino entre el borde y ella).
 */
export function fotoTopFade(format: ZoneFormat, offset: number): number {
  const bottom = 1 - FOTO_BLEND[format].fadeOutFrom
  return Math.min(bottom, Math.max(0.03, (fotoFocalAnchor(format) - offset) / 2))
}

/**
 * Cuánto de la foto se ve a la altura `y` (fracción del alto de su zona): sube de 0 a 1 hasta `fadeIn` (0:
 * sin fundido de entrada), se mantiene y baja a 0 desde `fadeOutFrom` hasta el pie. Si la foto bajó
 * `offset`, arriba de eso es negro y el borde de la foto entra con `fotoTopFade()`. Sobre el lienzo negro,
 * multiplicar por esto es fundir a negro.
 */
export function fotoFade(y: number, format: ZoneFormat, offset = 0): number {
  const { fadeIn, fadeOutFrom, fadeOutPower } = FOTO_BLEND[format]
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  const top =
    offset > 0 ? clamp((y - offset) / fotoTopFade(format, offset)) : fadeIn > 0 ? clamp(y / fadeIn) : 1
  const bottom = y <= fadeOutFrom ? 1 : Math.max(0, (1 - y) / (1 - fadeOutFrom)) ** fadeOutPower
  return Math.min(top, bottom)
}

/** «2 – 1» (local – visita). */
export function scoreLine(match: Pick<CardMatch, 'homeScore' | 'awayScore'>): string {
  return `${match.homeScore} – ${match.awayScore}`
}

/** Las partes de la línea de datos de la P6: fecha (larga y corta) y cancha, sin hora. */
export function fotoDataParts(kickoffAt: string, venueName: string | null) {
  return {
    longDay: formatLongDate(kickoffAt).replace(/ de \d{4}$/, ''),
    shortDay: formatDayMonth(kickoffAt),
    time: null,
    venueName,
  }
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
  // La cancha nunca se corta: achica la letra y, si no basta, pasa a dos líneas.
  const data = fitScaledDataText(
    fotoDataParts(match.kickoffAt, match.venueName),
    fonts.data,
    boxes.datos,
    0.6,
  )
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
