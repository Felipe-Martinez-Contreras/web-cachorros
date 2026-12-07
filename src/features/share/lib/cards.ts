import type { MatchEventDTO } from '@/features/matches/dto'
import { formatMinute } from '@/features/matches/lib/match-clock'
import { formatLongDate, fromIsoDate } from '@/lib/format'
import { parseJornadaKey } from './jornada'

// Tarjetas para redes (especificación 2.8): plantillas, formatos y piezas puras. El render y la caché en
// disco viven en `../render.tsx` y `../cache.ts`.

export const SHARE_FORMATS = {
  cuadrado: { width: 1080, height: 1080, label: '1:1', ext: 'png' },
  vertical: { width: 1080, height: 1350, label: '4:5', ext: 'png' },
  historia: { width: 1080, height: 1920, label: '9:16', ext: 'png' },
  // WhatsApp descarta las imágenes pesadas: la OG va en JPEG ≤ 300 KB (trampa 19).
  og: { width: 1200, height: 630, label: 'Open Graph', ext: 'jpg' },
} as const

export type ShareFormat = keyof typeof SHARE_FORMATS

/** Los tres formatos para redes que se descargan y comparten desde el panel. */
export const SOCIAL_FORMATS = ['cuadrado', 'vertical', 'historia'] as const satisfies readonly ShareFormat[]

/**
 * Plantillas y a qué se refiere su id: un partido, un fin de semana (su sábado), una jornada (su clave
 * `AAAA-MM-DD_<rivalId>`, `./jornada.ts`) o una noticia.
 */
export const SHARE_TEMPLATES = {
  resultado: 'match',
  proximo: 'match',
  gol: 'match',
  programacion: 'weekend',
  resultados: 'weekend',
  jornada: 'jornada',
  noticia: 'news',
  // P4 del plan de jornadas: afiche con fondo ilustrado, solo 4:5 y 9:16, en JPEG.
  afiche: 'match',
  // P6 del plan de jornadas: resultado con foto completa (o sin foto), en JPEG. Se publica solo en historias:
  // únicamente 9:16 (las zonas de 4:5 siguen en el código, pero no se ofrecen).
  foto: 'match',
} as const

export type ShareTemplate = keyof typeof SHARE_TEMPLATES

export const SHARE_TEMPLATE_LABELS: Record<ShareTemplate, string> = {
  resultado: 'Resultado final',
  proximo: 'Próximo partido',
  gol: '¡Gol!',
  programacion: 'Programación del fin de semana',
  resultados: 'Resultados del fin de semana',
  jornada: 'Jornada',
  noticia: 'Noticia',
  afiche: 'Afiche próximo partido',
  foto: 'Resultado final con foto',
}

/** Plantillas que solo existen en algunos formatos (las demás, en todos). */
const TEMPLATE_FORMATS: Partial<Record<ShareTemplate, readonly ShareFormat[]>> = {
  afiche: ['vertical', 'historia'],
  foto: ['historia'],
  // La noticia es solo la imagen Open Graph.
  noticia: ['og'],
}

/** Formatos en que se ofrece una plantilla. */
export function templateFormats(template: ShareTemplate): readonly ShareFormat[] {
  return TEMPLATE_FORMATS[template] ?? (Object.keys(SHARE_FORMATS) as ShareFormat[])
}

/**
 * Plantillas que se entregan en JPEG en todos sus formatos: las de fondo ilustrado o foto completa pesan
 * varias veces más en PNG (WhatsApp las comprime igual).
 */
const JPEG_TEMPLATES: ReadonlySet<ShareTemplate> = new Set(['afiche', 'foto'])

/** Extensión del archivo de una tarjeta: `jpg` para Open Graph y las plantillas en JPEG; si no, `png`. */
export function shareExt({ template, format }: Pick<ShareRequest, 'template' | 'format'>): 'png' | 'jpg' {
  return JPEG_TEMPLATES.has(template) ? 'jpg' : SHARE_FORMATS[format].ext
}

/** El afiche «Próximo partido» se ofrece solo para un partido programado (con día y hora vigentes). */
export function aficheFitsStatus(status: string): boolean {
  return status === 'programado'
}

export type MatchTemplate = 'resultado' | 'proximo' | 'gol'

/** Estados en los que tiene sentido cada plantilla de partido. */
const MATCH_TEMPLATE_STATUSES: Record<MatchTemplate, readonly string[]> = {
  resultado: ['finalizado', 'en_vivo', 'suspendido'],
  proximo: ['programado', 'postergado'],
  gol: ['en_vivo', 'finalizado'],
}

export function templateFitsStatus(template: MatchTemplate, status: string): boolean {
  return MATCH_TEMPLATE_STATUSES[template].includes(status)
}

/** Plantilla Open Graph de un partido: con marcador si ya se jugó, si no la previa; ninguna si se canceló. */
export function matchOgTemplate(status: string): 'resultado' | 'proximo' | null {
  if (templateFitsStatus('resultado', status)) return 'resultado'
  return templateFitsStatus('proximo', status) ? 'proximo' : null
}

/** Plantillas de partido que se pueden descargar hoy desde el panel. */
export function matchTemplatesFor(status: string, hasClubGoal: boolean): MatchTemplate[] {
  return (['resultado', 'proximo', 'gol'] as const).filter(
    (template) => templateFitsStatus(template, status) && (template !== 'gol' || hasClubGoal),
  )
}

export type ShareRequest = {
  template: ShareTemplate
  id: string
  format: ShareFormat
  /**
   * Solo «Próximo partido» y «Jornada» desde el panel: fotos elegidas para una publicación en lugar de las
   * de Configuración. Nunca llega desde la URL pública.
   */
  photos?: readonly (string | null)[]
  /** Solo «Jornada» desde el panel: las series marcadas (sin esto, todas). Nunca llega desde la URL pública. */
  series?: readonly string[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Valida los segmentos de `/api/share/[plantilla]/[id]/[formato]`; `null` si algo no corresponde. */
export function parseShareRequest(template: string, id: string, format: string): ShareRequest | null {
  if (!Object.hasOwn(SHARE_TEMPLATES, template) || !Object.hasOwn(SHARE_FORMATS, format)) return null
  const kind = SHARE_TEMPLATES[template as ShareTemplate]
  const valid =
    kind === 'weekend'
      ? isValidIsoDate(id)
      : kind === 'jornada'
        ? parseJornadaKey(id) !== null
        : UUID.test(id)
  if (!valid) return null
  if (!templateFormats(template as ShareTemplate).includes(format as ShareFormat)) return null
  return { template: template as ShareTemplate, id: id.toLowerCase(), format: format as ShareFormat }
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** Dirección versionada de una tarjeta: con la versión en la URL, se sirve como inmutable. */
export function shareUrl(template: ShareTemplate, id: string, format: ShareFormat, version: string | number) {
  return `/api/share/${template}/${id}/${format}?v=${encodeURIComponent(String(version))}`
}

/** Archivo de la caché en disco, relativo a `SHARE_CACHE_DIR`. */
export function shareCachePath({ template, id, format }: ShareRequest, version: string | number): string {
  return `${template}/${id}-v${version}-${format}.${shareExt({ template, format })}`
}

/** Nombre del archivo al descargar: «resultado-2026-10-24-cuadrado.png». */
export function shareFilename(
  { template, format }: Pick<ShareRequest, 'template' | 'format'>,
  slug: string,
): string {
  return `${template}-${slug}-${format}.${shareExt({ template, format })}`.slice(0, 120)
}

/**
 * Revisión del diseño de cada plantilla: se suma a su versión para que un rediseño cambie la URL (las
 * tarjetas se sirven como inmutables y Cloudflare las guarda) y la caché en disco se regenere sola.
 */
const DESIGN_REVISION: Partial<Record<ShareTemplate, string>> = {
  // e1: escudos recortados por el disco y con tamaño óptico parejo.
  resultado: 'e1',
  gol: 'e1',
  resultados: 'e1',
  noticia: 'e1',
  // p2: programación del matchday v2 (fotos en blanco y negro, escudos sin disco, fondo con profundidad).
  programacion: 'p2',
  // m3 / j3: barras más altas, recorte en la parte visible de la barra y banda de series más chica.
  proximo: 'm3',
  jornada: 'j3',
  // a3: auspiciadores en recuadros iguales (una o dos filas) con tamaño óptico; datos al 70 % y en gris claro.
  afiche: 'a3',
  // f4: lo mismo en la P6; la foto llega al 64 % y el bloque inferior va del 64 % al 87 %.
  foto: 'f4',
}

/**
 * Una barra del matchday: su proporción (ancho / alto) y la fracción de arriba que tapa «MATCHDAY». Cada
 * foto se recorta a la barra exacta de cada formato (`matchdayPanelGeometry`, en el render).
 */
export type PanelGeometry = { ratio: number; hiddenTop: number }

/**
 * Dónde queda el punto focal dentro de la parte visible de la barra, desde arriba: algo sobre la mitad, para
 * que una cabeza tenga aire y no quede pegada al borde (ni detrás del título).
 */
export const MATCHDAY_FOCAL_ANCHOR = 0.38

/** Altura del recorte (fracción) en que va el punto focal: en la parte visible, con aire por encima. */
export function panelFocalAnchor(panel: PanelGeometry): number {
  return panel.hiddenTop + (1 - panel.hiddenTop) * MATCHDAY_FOCAL_ANCHOR
}

/**
 * La barra del formato vertical (4:5) de «Próximo partido», la que muestra la vista previa del panel →
 * Medios. La calcula `node scripts/run.mjs share-preview` (línea «Panel vertical»): actualízala si cambia el
 * diseño.
 */
export const MATCHDAY_PREVIEW_PANEL: PanelGeometry = { ratio: 0.435, hiddenTop: 0.073 }

/** Versión pública de una tarjeta: la de sus datos más la revisión del diseño de la plantilla. */
export function withDesignRevision(template: ShareTemplate, version: string | number): string {
  return `${version}${DESIGN_REVISION[template] ?? ''}`
}

/**
 * Versión de la tarjeta de un partido: la del partido (`share_version`), lo que no viene del partido y la
 * revisión del diseño. `revision` es la del matchday en «Próximo partido» (fotos, línea superior y estilo de
 * los escudos) y la del escudo para fondo claro en las demás (`lightCrestRevision`), que llevan disco.
 */
export function matchCardVersion(
  template: MatchTemplate,
  shareVersion: number | string,
  revision: string,
): string {
  return withDesignRevision(template, `${shareVersion}${revision}`)
}

/**
 * Versión de la tarjeta de una jornada: los partidos que van en ella (id y `share_version`, en orden), la
 * revisión del matchday (fotos y auspiciador) y la del diseño. Cambia si cambia un partido, las series
 * marcadas o las fotos.
 */
export function jornadaCardVersion(
  matches: readonly { id: string; version: number }[],
  matchdayRevision: string,
): string {
  return withDesignRevision(
    'jornada',
    shortHash([...matches.map((match) => `${match.id}.${match.version}`), matchdayRevision]),
  )
}

/** Una versión es un entero (partido) o un hash corto (fin de semana, noticia), más la revisión del diseño. */
export function isValidVersion(value: string | null): value is string {
  return value !== null && /^[0-9a-z]{1,16}$/.test(value)
}

/**
 * Sábado del fin de semana de una fecha `YYYY-MM-DD`: de lunes a sábado, el sábado de esa semana; el
 * domingo, el día anterior. Así cada fin de semana tiene un solo id.
 */
export function weekendOf(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  const weekday = date.getUTCDay() // 0 = domingo
  const offset = weekday === 0 ? -1 : 6 - weekday
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

/** Fecha `YYYY-MM-DD` desplazada en días de calendario. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** «Sábado 24 y domingo 25 de octubre» (o con los dos meses si el fin de semana los cruza). */
export function weekendTitle(saturday: string): string {
  const withoutYear = (iso: string) => formatLongDate(fromIsoDate(iso)).replace(/ de \d{4}$/, '')
  const sat = withoutYear(saturday)
  const sun = withoutYear(addDays(saturday, 1))
  const satMonth = sat.split(' de ')[1]
  const sunMonth = sun.split(' de ')[1]
  const first = satMonth === sunMonth ? sat.split(' de ')[0] : sat
  return `${first} y ${sun}`.replace(/^./, (letter) => letter.toUpperCase())
}

/** Hash corto y estable (FNV-1a de 32 bits) para versionar una tarjeta hecha de varias piezas. */
export function shortHash(parts: readonly (string | number)[]): string {
  const key = parts.join('|')
  let hash = 0x811c9dc5
  for (let index = 0; index < key.length; index++) {
    hash ^= key.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

type GoalEvent = Pick<MatchEventDTO, 'type' | 'period' | 'minute' | 'stoppageMinute' | 'side' | 'playerName'>

const GOAL_TYPES = new Set(['gol', 'gol_penal', 'autogol'])
/** Goles sin autor registrado (típico del rival): «Gol 65'» o «Goles 65', 72'». */
const UNNAMED = 'Gol'

/** ¿Este evento suma un gol para `side`? (`autogol` suma al contrario; la definición por penales no cuenta). */
export function isGoalFor(event: GoalEvent, side: 'home' | 'away'): boolean {
  if (event.period === 'penales' || !GOAL_TYPES.has(event.type) || !event.side) return false
  return event.type === 'autogol' ? event.side !== side : event.side === side
}

/**
 * Goleadores de un equipo con sus minutos, agrupados por jugador en orden de aparición:
 * «J. Pérez 12', 45+2' (p)», «Autogol de M. Soto 30'». Sin nombre registrado, «Gol» a secas.
 */
export function scorerLines(events: readonly GoalEvent[], side: 'home' | 'away'): string[] {
  const lines = new Map<string, string[]>()
  for (const event of events) {
    if (!isGoalFor(event, side)) continue
    const name =
      event.type === 'autogol'
        ? event.playerName
          ? `Autogol de ${event.playerName}`
          : 'Autogol'
        : (event.playerName ?? UNNAMED)
    const minute = formatMinute(event.minute, event.stoppageMinute)
    const mark = [minute, event.type === 'gol_penal' ? '(p)' : ''].filter(Boolean).join(' ')
    const list = lines.get(name) ?? []
    if (mark) list.push(mark)
    lines.set(name, list)
  }
  return [...lines].map(([name, minutes]) => {
    const label = name === UNNAMED && minutes.length > 1 ? 'Goles' : name
    return minutes.length > 0 ? `${label} ${minutes.join(', ')}` : label
  })
}

/** El último gol del club (para la tarjeta «¡Gol!»), o `null` si el club no ha marcado. */
export function lastClubGoal<T extends GoalEvent>(events: readonly T[], clubSide: 'home' | 'away'): T | null {
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index]
    if (event && isGoalFor(event, clubSide)) return event
  }
  return null
}

const CONTENT_MARKER = /\s*\[(COMPLETAR|DECIDIR|VERIFICAR)[^\]]*\]/g

/**
 * Texto de una tarjeta ajustado a un máximo de caracteres, con «…» si se corta. Los marcadores de contenido
 * pendiente (`[COMPLETAR: …]`) no se dibujan: la imagen es pública y circula fuera del sitio.
 */
export function clampText(text: string, max: number): string {
  const clean = text.replace(CONTENT_MARKER, '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  // Si el corte cae justo al final de una palabra, se conserva entera.
  if (clean[max - 1] === ' ') return `${cut.trimEnd()}…`
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

/**
 * Ancho medio de una mayúscula, en em, de cada fuente display de las tarjetas (medido sobre nombres de
 * clubes): Archivo Condensed ExtraBold y Bebas Neue.
 */
export const CHAR_EM = { archivo: 0.56, bebas: 0.42 } as const

/**
 * Tamaño de letra (display, en mayúsculas) para que un nombre quepa entero en `maxLines` líneas de `width`
 * px, sin cortarlo con «…»: parte de `size` y achica hasta `min`. Satori parte las líneas en los espacios.
 */
export function fitDisplaySize(
  text: string,
  width: number,
  size: number,
  maxLines = 2,
  min = size * 0.5,
  charEm: number = CHAR_EM.archivo,
) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean)
  for (let current = size; current > min; current *= 0.94) {
    if (lineCount(words, width / (current * charEm)) <= maxLines) return Math.floor(current)
  }
  return Math.floor(min)
}

/** Líneas que ocupa un nombre en display (mayúsculas) con ese ancho y tamaño de letra. */
export function displayLines(text: string, width: number, size: number, charEm: number = CHAR_EM.archivo) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean)
  return Math.max(1, Math.min(lineCount(words, width / (size * charEm)), 3))
}

/** Separador entre las series de una jornada: «TERCERA · SEGUNDA». */
export const SERIES_SEPARATOR = ' · '

/**
 * Las series de una jornada en display (mayúsculas), sin cortar ningún nombre: la letra más grande (desde
 * `size` hasta `min`) con la que caben en `maxLines` líneas de `width` px, y cómo se reparten (líneas
 * parejas, en orden). Prefiere una sola línea mientras la letra no baje del 75 %.
 */
export function seriesBandLayout(
  names: readonly string[],
  width: number,
  size: number,
  min: number,
  maxLines = 2,
  charEm: number = CHAR_EM.bebas,
): { size: number; lines: string[][] } {
  const upper = names.map((name) => name.toUpperCase())
  if (upper.length === 0) return { size: Math.floor(size), lines: [] }
  // En una sola línea se acepta achicar un poco más antes de partirla en dos.
  const single = lineLength(upper)
  const singleSize = Math.min(size, width / (single * charEm))
  if (singleSize >= Math.max(min, size * 0.75)) return { size: Math.floor(singleSize), lines: [upper] }
  let current = size
  for (; current > min; current *= 0.94) {
    const perLine = width / (current * charEm)
    for (let count = 1; count <= Math.min(maxLines, upper.length); count++) {
      const lines = balancedSplit(upper, count)
      if (Math.max(...lines.map(lineLength)) <= perLine) return { size: Math.floor(current), lines }
    }
  }
  return { size: Math.floor(min), lines: balancedSplit(upper, Math.min(maxLines, upper.length)) }
}

const lineLength = (line: readonly string[]) =>
  line.reduce((total, name) => total + name.length, 0) + SERIES_SEPARATOR.length * (line.length - 1)

/** Reparte los nombres, en orden, en `count` líneas con la más larga lo más corta posible. */
function balancedSplit(names: readonly string[], count: number): string[][] {
  if (count <= 1) return [[...names]]
  let best: string[][] = [[...names]]
  let bestLength = Number.POSITIVE_INFINITY
  for (let cut = 1; cut <= names.length - count + 1; cut++) {
    const lines = [names.slice(0, cut), ...balancedSplit(names.slice(cut), count - 1)]
    const longest = Math.max(...lines.map(lineLength))
    if (longest < bestLength) {
      best = lines
      bestLength = longest
    }
  }
  return best
}

/** Líneas que ocupan las palabras con `perLine` caracteres por línea (`Infinity` si una no cabe). */
function lineCount(words: readonly string[], perLine: number): number {
  let lines = 0
  let used = 0
  for (const word of words) {
    if (word.length > perLine) return Number.POSITIVE_INFINITY
    if (lines === 0 || used + 1 + word.length > perLine) {
      lines++
      used = word.length
    } else {
      used += 1 + word.length
    }
  }
  return lines
}

type OgCard = { url: string; width: number; height: number; alt: string }

/** `og:image` de un partido: la tarjeta versionada (resultado o previa); `null` si no corresponde. */
export function matchOgImage(
  match: { id: string; status: string },
  version: number,
  alt: string,
  revision: string,
): OgCard | null {
  const template = matchOgTemplate(match.status)
  if (!template) return null
  const { width, height } = SHARE_FORMATS.og
  return {
    url: shareUrl(template, match.id, 'og', matchCardVersion(template, version, revision)),
    width,
    height,
    alt,
  }
}

/** Versión de la tarjeta de una noticia: su última edición y el escudo para fondo claro (`lightCrestRevision`). */
export function newsCardVersion(updatedAt: number, crestRevision: string): string {
  return shortHash(crestRevision ? [updatedAt, crestRevision] : [updatedAt])
}

/** `og:image` de una noticia. */
export function newsOgImage(
  news: { id: string; updatedAt: string },
  alt: string,
  crestRevision: string,
): OgCard {
  const version = newsCardVersion(Date.parse(news.updatedAt), crestRevision)
  const { width, height } = SHARE_FORMATS.og
  return { url: shareUrl('noticia', news.id, 'og', version), width, height, alt }
}
