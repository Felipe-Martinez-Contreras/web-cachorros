import 'server-only'
import { access, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { env } from '@/lib/env'
import { runHeavy } from '@/lib/heavy-queue'
import { type FocalPoint, focalCrop } from '@/lib/images/focal-crop'
import { logger } from '@/lib/logger'
import { cardCrestImage } from './crest-card'
import type { CardCrest, MatchdayPhotoSource, MatchdayTopLine, ShareCardData } from './dto'
import { BRAND } from './lib/brand'
import {
  type PanelGeometry,
  panelFocalAnchor,
  type ShareFormat,
  type ShareRequest,
  shareCachePath,
} from './lib/cards'
import { fotoFade, fotoPhotoBox, fotoPlacement, PHOTO_EDGE_BLEND } from './lib/foto'
import type { ZoneFormat } from './lib/zones'
import { loadShareCard, readMediaFile } from './queries'

// Tarjetas generadas una vez por versión (especificación 2.8): se guardan en `SHARE_CACHE_DIR` y se
// sirven con URL versionada. La generación pasa por la cola de 1 que comparte con sharp.

export function shareCacheDir(): string {
  // La carpeta se decide en runtime (variable de entorno): el comentario evita que el build la rastree.
  return path.resolve(/* turbopackIgnore: true */ env.SHARE_CACHE_DIR ?? './data/cache/share')
}

export type ShareImage = { bytes: Buffer; fromCache: boolean }

/**
 * ¿Ya está dibujada esta versión? Solo mira el disco (no lee la BD ni entra a la cola): el panel la usa para
 * mostrar una miniatura sin dibujar nada al abrir la página.
 */
export async function isShareImageCached(request: ShareRequest, version: string): Promise<boolean> {
  try {
    await access(path.join(/* turbopackIgnore: true */ shareCacheDir(), shareCachePath(request, version)))
    return true
  } catch {
    return false
  }
}

/**
 * Imagen de una tarjeta en su versión vigente: desde el disco si ya existe; si no, se dibuja y se guarda, y
 * se borran las versiones anteriores del mismo formato. `null` si sus datos ya no existen.
 *
 * Primero se leen los datos (BD y archivos) y recién después se entra a la cola de 1 para procesar (sharp y
 * Satori): ninguna consulta corre dentro de la cola ni retiene una conexión mientras espera su turno. Con
 * `signal`, si quien la pidió se fue antes de su turno, no se dibuja (`QueueAbortedError`).
 */
export async function getShareImage(
  request: ShareRequest,
  version: string,
  signal?: AbortSignal,
): Promise<ShareImage | null> {
  const file = path.join(/* turbopackIgnore: true */ shareCacheDir(), shareCachePath(request, version))
  const cached = await readIfExists(file)
  if (cached) return { bytes: cached, fromCache: true }

  const data = await loadShareCard(request)
  if (!data) return null

  return runHeavy(
    async () => {
      // Otra petición pudo generarla mientras esta esperaba su turno.
      const ready = await readIfExists(file)
      if (ready) return { bytes: ready, fromCache: true }

      const started = performance.now()
      await prepareCardImages(data, request.format)
      const { renderShareCard } = await import('./render')
      const bytes = await renderShareCard(data, request.format)
      const ms = Math.round(performance.now() - started)
      logger.info(
        { template: request.template, format: request.format, ms, bytes: bytes.byteLength },
        'tarjeta generada',
      )

      await mkdir(path.dirname(file), { recursive: true })
      // Se escribe aparte y se renombra: una lectura simultánea nunca ve un archivo a medias.
      const temporary = `${file}.${process.pid}.tmp`
      await writeFile(temporary, bytes)
      await rename(temporary, file)
      await removeOldVersions(request, file)
      return { bytes, fromCache: false }
    },
    { signal },
  )
}

/**
 * Lo que la tarjeta necesita procesar con sharp, ya con los datos leídos: las fotos del matchday, el logo de
 * la línea superior, los escudos sin disco y la foto de la noticia. Corre dentro de la cola.
 */
export async function prepareCardImages(data: ShareCardData, format: ShareFormat): Promise<void> {
  if ((data.kind === 'match' || data.kind === 'jornada') && data.matchday) {
    // Cada formato tiene su barra: la foto se recorta a esa medida exacta.
    const { matchdayPanelGeometry } = await import('./render')
    const panel = matchdayPanelGeometry(data, format)
    data.matchday.photos = await Promise.all(
      data.matchday.photoSources.map((source) => (panel ? matchdayPhoto(source, panel) : null)),
    )
    await fillTopLineLogo(data.matchday.topLine)
  }
  if (data.kind === 'weekend') await fillTopLineLogo(data.topLine)
  if (data.kind === 'news' && data.photoFile) data.photo = await newsPhoto(data.photoFile)
  if (data.kind === 'foto' && data.photoSource && (format === 'vertical' || format === 'historia')) {
    data.photo = await resultPhoto(data.photoSource, format).catch((error: unknown) => {
      logger.warn({ err: error }, 'no se pudo tratar la foto de la tarjeta de resultado')
      return null
    })
  }
  if (data.kind === 'afiche' || data.kind === 'foto') {
    if (data.kind === 'afiche') data.background = await aficheBackground(format)
    for (const sponsor of data.sponsors) {
      const bytes = sponsor.file ? await readMediaFile(sponsor.file) : null
      sponsor.image = bytes
        ? await whiteLogoImage(bytes, SPONSOR_LOGO_HEIGHT, { knockout: true }).catch((error: unknown) => {
            logger.warn({ err: error }, 'no se pudo pasar a blanco el logo de un auspiciador')
            return null
          })
        : null
    }
  }
  const crests = cardCrests(data)
  // El mismo escudo (el del club, un rival repetido) se trata una sola vez.
  const treated = new Map<string, CardCrest['bare']>()
  for (const crest of crests) {
    if (!crest.bareSource) continue
    const key = `${crest.bareSource.style}:${crest.src}`
    if (!treated.has(key)) {
      const { png, style } = crest.bareSource
      treated.set(
        key,
        await cardCrestImage(png, { style }).catch((error: unknown) => {
          logger.warn({ err: error }, 'no se pudo tratar un escudo para la tarjeta')
          return null
        }),
      )
    }
    crest.bare = treated.get(key) ?? null
    crest.bareSource = null
  }
}

/** Todos los escudos de una tarjeta. */
function cardCrests(data: ShareCardData): CardCrest[] {
  const teams: (CardCrest | null)[] = []
  if (data.kind === 'match' || data.kind === 'jornada' || data.kind === 'afiche' || data.kind === 'foto')
    teams.push(data.match.home.crest, data.match.away.crest)
  if (data.kind === 'weekend') {
    teams.push(data.clubCrest)
    for (const match of data.matches) teams.push(match.home.crest, match.away.crest)
  }
  if (data.kind === 'news') teams.push(data.clubCrest)
  return teams.filter((crest): crest is CardCrest => crest !== null)
}

/** Foto de la noticia reducida a JPEG de 1200 px (Satori no lee WebP y así pesa poco en memoria). */
async function newsPhoto(file: string): Promise<string | null> {
  const bytes = await readMediaFile(file)
  if (!bytes) return null
  const { default: sharp } = await import('sharp')
  const jpeg = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .resize({ width: 1200, height: 900, fit: 'cover', withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

async function readIfExists(file: string): Promise<Buffer | null> {
  try {
    return await readFile(file)
  } catch {
    return null
  }
}

/** Borra las versiones anteriores de la misma tarjeta y formato (el disco de la VM es chico). */
async function removeOldVersions(request: ShareRequest, current: string): Promise<void> {
  const dir = path.dirname(current)
  const prefix = `${request.id}-v`
  const suffix = `-${request.format}.`
  try {
    const names = await readdir(dir)
    await Promise.all(
      names
        .filter(
          (name) => name.startsWith(prefix) && name.includes(suffix) && path.join(dir, name) !== current,
        )
        .map((name) => rm(path.join(dir, name), { force: true })),
    )
  } catch (error) {
    logger.warn({ err: error }, 'no se pudieron borrar tarjetas antiguas')
  }
}

/** Alto de la foto recortada: alcanza para el panel más alto (9:16) sin pesar de más. */
const PANEL_HEIGHT = 1200
/** Contraste del blanco y negro (alrededor del gris medio): los grises bajos pasan a negro profundo. */
const PANEL_CONTRAST = 1.25

/**
 * Foto de un panel como *data URI* JPEG: recortada a la barra exacta del formato, con su punto focal (y su
 * zoom) en la parte que se ve (bajo «MATCHDAY») y algo de aire por encima, en blanco y negro con contraste
 * (Satori no aplica filtros). `null` si el archivo no está.
 */
export async function matchdayPhoto(
  source: MatchdayPhotoSource | null,
  panel: PanelGeometry,
): Promise<string | null> {
  if (!source) return null
  const bytes = await readMediaFile(source.file)
  return bytes ? treatMatchdayPhoto(bytes, source, panel) : null
}

/** El recorte y el tratamiento de un panel a partir de los bytes de la foto (también lo usa `share-preview`). */
export async function treatMatchdayPhoto(
  bytes: Buffer,
  focal: FocalPoint,
  panel: PanelGeometry,
): Promise<string | null> {
  const { default: sharp } = await import('sharp')
  // Primero se endereza según su EXIF, para que el recorte use las medidas reales.
  const { data, info } = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = info
  if (width === 0 || height === 0) return null
  const jpeg = await sharp(data)
    .extract(focalCrop(width, height, panel.ratio, focal, panelFocalAnchor(panel)))
    .resize({ height: PANEL_HEIGHT, withoutEnlargement: true })
    .grayscale()
    // Estira el rango (sin los extremos sueltos) y sube el contraste: negros profundos, blancos limpios.
    .normalise({ lower: 1, upper: 99 })
    .linear(PANEL_CONTRAST, -128 * (PANEL_CONTRAST - 1))
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

/** El color del lienzo de las tarjetas (`BRAND.ink`) en RGB. */
const INK_RGB = [11, 11, 12] as const

/** Contraste y brillo (sobre 255) del blanco y negro de la foto completa: que no se vea apagada. */
const RESULT_PHOTO_CONTRAST = 1.2
const RESULT_PHOTO_LIFT = 14

/** La foto de la P6: ver `treatResultPhoto`. `null` si el archivo no está. */
async function resultPhoto(source: MatchdayPhotoSource, format: ZoneFormat): Promise<string | null> {
  const bytes = await readMediaFile(source.file)
  return bytes ? treatResultPhoto(bytes, source, format) : null
}

/**
 * La foto de la P6 como *data URI* JPEG del tamaño exacto de su zona: recortada con su punto focal a la altura
 * de la cara (y su zoom de 1,0 a 1,6; si no alcanza, la foto baja dentro de la zona), en blanco y negro con
 * autocontraste, un poco más de brillo y contraste, y con los fundidos a negro ya quemados (Satori no tiene
 * filtros ni máscaras). También la usa `share-preview`.
 */
export async function treatResultPhoto(
  bytes: Buffer,
  focal: FocalPoint,
  format: ZoneFormat,
): Promise<string | null> {
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .toBuffer({ resolveWithObject: true })
  if (info.width === 0 || info.height === 0) return null
  const box = fotoPhotoBox(format)
  const { crop, offset } = fotoPlacement(info.width, info.height, focal, format)
  const top = Math.round(box.height * offset)
  // La rampa de los fundidos en una columna de 1 px de ancho, estirada a la zona: el fondo con la opacidad que
  // le falta a la foto en cada altura. Del color del lienzo (no negro puro): así no se nota el borde.
  const ramp = Buffer.alloc(box.height * 4)
  for (let y = 0; y < box.height; y++) {
    ramp.set([INK_RGB[0], INK_RGB[1], INK_RGB[2]], y * 4)
    ramp[y * 4 + 3] = Math.round((1 - fotoFade((y + 0.5) / box.height, format)) * 255)
  }
  const shade = await sharp(ramp, { raw: { width: 1, height: box.height, channels: 4 } })
    .resize({ width: box.width, height: box.height, fit: 'fill', kernel: 'nearest' })
    .png()
    .toBuffer()
  const photo = await sharp(data)
    .extract(crop)
    .resize({ width: box.width, height: box.height - top, fit: 'fill' })
    .grayscale()
    .normalise({ lower: 1, upper: 99 })
    .linear(RESULT_PHOTO_CONTRAST, -128 * (RESULT_PHOTO_CONTRAST - 1) + RESULT_PHOTO_LIFT)
    .png()
    .toBuffer()
  const layers =
    top > 0
      ? await raisedPhotoLayers(photo, box.width, top, Math.round(box.height * PHOTO_EDGE_BLEND))
      : [{ input: photo, top: 0, left: 0 }]
  const jpeg = await sharp({
    create: { width: box.width, height: box.height, channels: 3, background: BRAND.ink },
  })
    .composite([...layers, { input: shade, top: 0, left: 0 }])
    .flatten({ background: BRAND.ink })
    .toColourspace('srgb')
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

/**
 * Si la foto bajó `top` px para que la cara quede bajo el título, lo de arriba se rellena con su propio borde
 * superior estirado, desenfocado y más oscuro (no queda un bloque negro), y la foto entra fundida sobre él en
 * `blend` px.
 */
async function raisedPhotoLayers(photo: Buffer, width: number, top: number, blend: number) {
  const { default: sharp } = await import('sharp')
  const { height = 0 } = await sharp(photo).metadata()
  const fill = await sharp(photo)
    .extract({ left: 0, top: 0, width, height: Math.min(24, height) })
    .resize({ width, height: top + blend, fit: 'fill' })
    .blur(18)
    .linear(0.8, 0)
    .png()
    .toBuffer()
  // La foto entra con su borde de arriba transparente: se funde con el relleno.
  const ramp = Buffer.alloc(height * 4, 255)
  for (let y = 0; y < Math.min(blend, height); y++) ramp[y * 4 + 3] = Math.round(((y + 0.5) / blend) * 255)
  const alpha = await sharp(ramp, { raw: { width: 1, height, channels: 4 } })
    .resize({ width, height, fit: 'fill', kernel: 'nearest' })
    .png()
    .toBuffer()
  const faded = await sharp(photo)
    .ensureAlpha()
    .composite([{ input: alpha, blend: 'dest-in' }])
    .png()
    .toBuffer()
  return [
    { input: fill, top: 0, left: 0 },
    { input: faded, top, left: 0 },
  ]
}

async function fillTopLineLogo(line: MatchdayTopLine | null): Promise<void> {
  if (line?.kind !== 'logo') return
  const bytes = await readMediaFile(line.file)
  line.src = bytes ? await whiteLogo(bytes) : null
}

/** Alto del logo de la línea superior: el doble de lo que ocupa en la historia (la más alta). */
const LOGO_HEIGHT = 160
/** Alto de los logos de la franja de auspiciadores: el doble de lo que ocupan en la zona más alta. */
const SPONSOR_LOGO_HEIGHT = 120

/** Fondos fijos del afiche, ya escalados a su formato (`node scripts/run.mjs afiche-fondos`). */
const CARD_ASSETS_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'src', 'assets', 'cards')
const backgrounds = new Map<ShareFormat, Promise<string | null>>()

/** El fondo del afiche en el formato pedido, como *data URI* JPEG (se lee una vez por proceso). */
function aficheBackground(format: ShareFormat): Promise<string | null> {
  let background = backgrounds.get(format)
  if (!background) {
    background = readFile(path.join(/* turbopackIgnore: true */ CARD_ASSETS_DIR, `p4-afiche-${format}.jpg`))
      .then((bytes) => `data:image/jpeg;base64,${bytes.toString('base64')}`)
      .catch((error: unknown) => {
        logger.error({ err: error, format }, 'no se encontró el fondo del afiche')
        backgrounds.delete(format)
        return null
      })
    backgrounds.set(format, background)
  }
  return background
}

/** Logo de la línea superior en blanco, como *data URI* PNG (ver `whiteLogoImage`). */
export async function whiteLogo(bytes: Buffer): Promise<string | null> {
  return (await whiteLogoImage(bytes, LOGO_HEIGHT))?.src ?? null
}

/**
 * Un logo en blanco, como *data URI* PNG de `height` px de alto (o menos, si es más chico), con sus medidas:
 * su silueta (lo opaco). Si no tiene transparencia (un logo sobre fondo blanco), lo oscuro pasa a blanco y
 * lo claro desaparece. Con `knockout`, un logo transparente de color también vacía lo claro de adentro (las
 * letras blancas sobre un círculo rojo quedan caladas), salvo que ya sea casi todo claro (un logo blanco).
 */
export async function whiteLogoImage(
  bytes: Buffer,
  height: number,
  { knockout = false }: { knockout?: boolean } = {},
): Promise<{ src: string; width: number; height: number } | null> {
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .trim()
    .resize({ height, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height: logoHeight } = info
  if (width === 0 || logoHeight === 0) return null
  const alphaAt = (x: number, y: number) => data[(y * width + x) * 4 + 3] ?? 0
  const opaque = [
    alphaAt(0, 0),
    alphaAt(width - 1, 0),
    alphaAt(0, logoHeight - 1),
    alphaAt(width - 1, logoHeight - 1),
  ].every((alpha) => alpha >= 240)
  const lightness = (i: number) =>
    (0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0)) / 255
  let solid = 0
  let light = 0
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue
    solid++
    if (lightness(i) > 0.8) light++
  }
  const cutLight = opaque || (knockout && solid > 0 && light / solid < 0.6)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] ?? 0
    // Lo que no es casi blanco pasa a blanco pleno (con el borde suavizado); lo casi blanco desaparece.
    data[i + 3] = cutLight
      ? Math.round(alpha * Math.min(1, Math.max(0, (0.92 - lightness(i)) / 0.25)))
      : alpha
    data[i] = 255
    data[i + 1] = 255
    data[i + 2] = 255
  }
  const png = await sharp(data, { raw: { width, height: logoHeight, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer()
  return { src: `data:image/png;base64,${png.toString('base64')}`, width, height: logoHeight }
}
