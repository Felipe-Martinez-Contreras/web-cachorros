import { formatDayMonth, formatLongDate, formatTime } from '@/lib/format'
import type { AficheCardData, CardSponsor } from '../dto'
import { clampText, SHARE_FORMATS } from './cards'
import { type FitOptions, type FontMetrics, fitText } from './font-metrics'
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

/**
 * La línea de datos del afiche (fecha, hora y cancha), de la más completa a la más corta: el render usa la
 * primera que cabe con la letra mínima. La cancha se corta con «…» solo en la última.
 */
export function aficheDataLines(kickoffAt: string, venueName: string | null): string[] {
  const time = `${formatTime(kickoffAt)} H`
  const venue = venueName ? clampText(venueName, 60) : ''
  const join = (...parts: string[]) => parts.filter(Boolean).join(' · ').toUpperCase()
  const short = formatDayMonth(kickoffAt)
  return [
    join(longDay(kickoffAt), time, venue),
    join(short, time, venue),
    join(short, time, venue ? clampText(venue, 28) : ''),
  ]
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

  const dataOptions: FitOptions = {
    width: info.width,
    height: info.height,
    minSize: info.height * 0.62,
    letterSpacing: DATA_TRACKING,
  }
  const candidates = aficheDataLines(data.match.kickoffAt, data.match.venueName)
  const dataFit =
    candidates
      .map((text) => ({ text, fit: fitText(text, fonts.data, dataOptions) }))
      .find((candidate) => candidate.fit.fits) ??
    (() => {
      const text = candidates.at(-1) ?? ''
      return { text, fit: fitText(text, fonts.data, { ...dataOptions, minSize: info.height * 0.4 }) }
    })()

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
    data: dataFit.fit,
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

/** Medida de cada logo de la franja: el alto de la zona (80 %), sin pasar el ancho que le toca. */
export function sponsorSlots(box: ZoneBox, sponsors: readonly CardSponsor[]) {
  const count = sponsors.length
  const gap = count > 1 ? box.width * 0.035 : 0
  const slot = count > 0 ? (box.width - gap * (count - 1)) / count : 0
  const maxHeight = box.height * 0.8
  return {
    gap,
    slot,
    sizes: sponsors.map((sponsor) => {
      if (!sponsor.image) return null
      const ratio = sponsor.image.width / sponsor.image.height
      const logoHeight = Math.min(maxHeight, slot / ratio)
      return { width: Math.round(logoHeight * ratio), height: Math.round(logoHeight) }
    }),
  }
}
