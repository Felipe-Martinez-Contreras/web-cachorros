import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { santiagoWallTime } from '@/features/matches/lib/schedule'
import { type CardCrestTreatment, cardCrestImage, type DarkTreatment } from '@/features/share/crest-card'
import type {
  AficheCardData,
  CardCrest,
  CardMatch,
  CardSponsor,
  CardTeam,
  FotoCardData,
  JornadaCardData,
  MatchCardData,
  MatchdayData,
  MatchdayTopLine,
  ShareCardData,
  WeekendCardData,
} from '@/features/share/dto'
import { treatMatchdayPhoto, treatResultPhoto, whiteLogo, whiteLogoImage } from '@/features/share/images'
import { type ShareFormat, shareExt } from '@/features/share/lib/cards'
import { matchdayFrameBox, matchdayPanelGeometry, renderShareCard } from '@/features/share/render'
import { crestScale } from '@/lib/images/crest'
import type { FocalPoint } from '@/lib/images/focal-crop'
import { processImage } from '@/lib/images/process'

// Dibuja las plantillas «Próximo partido», «Jornada», «Programación» y el afiche P4 con datos de ejemplo (rivales, canchas,
// auspiciador y asociación ficticios, nunca datos del club) en `tmp/tarjetas/`, para revisar un diseño sin la
// base de datos. Incluye escudos de prueba (transparentes, fondo blanco, fondo de color, monocromos) procesados
// como una subida, las 3 líneas superiores y el zoom de las fotos. Deja los bytes de cada archivo en
// `tmp/tarjetas/pesos.txt`. Solo desarrollo: `node scripts/run.mjs share-preview [filtro]` (con un filtro,
// solo los casos cuyo nombre lo contiene, p. ej. `auspiciadores`). Con escudos reales en
// `tmp/escudos-reales/<nombre>.(png|webp|jpg)` (no se commitean), agrega el afiche y el resultado contra cada uno
// (`escudo-real-<nombre>-…`), con el rival como calcomanía, igual que en producción.

const root = process.cwd()
const OUT = path.join(root, 'tmp', 'tarjetas')

/**
 * Escudo de prueba procesado igual que una subida desde el panel (`processImage`, recorte y medidas), en
 * `tmp/tarjetas/escudos/`: la tarjeta lo dibuja con su escala óptica y, en el matchday, con el tratamiento
 * sin disco (`cardCrestImage`) del estilo pedido, como en producción.
 */
async function crest(
  key: string,
  input: Buffer,
  style: CardCrestTreatment = 'color',
  dark?: DarkTreatment,
): Promise<CardCrest> {
  const uploadsDir = path.join(OUT, 'escudos')
  const processed = await processImage(input, { uploadsDir, kind: 'logo', storageKey: key })
  const png = await readFile(path.join(uploadsDir, processed.variants.png512 ?? processed.variants.master))
  return {
    src: `data:image/png;base64,${png.toString('base64')}`,
    scale: crestScale(processed.width, processed.height, processed.variants.logo).disc,
    bare: await cardCrestImage(png, { style, dark }),
  }
}

/** Escudos reales en `tmp/escudos-reales/` (fuera del repositorio): el nombre del archivo es el del rival. */
async function realCrests(): Promise<{ key: string; name: string; bytes: Buffer }[]> {
  const dir = path.join(root, 'tmp', 'escudos-reales')
  const files = await readdir(dir).catch(() => [] as string[])
  return Promise.all(
    files
      .filter((file) => /\.(png|webp|jpe?g)$/i.test(file))
      .sort()
      .map(async (file) => {
        const key = file.replace(/\.[^.]+$/, '')
        const name = key
          .split('-')
          .map((word) => (word.length > 2 ? word[0]?.toUpperCase() + word.slice(1) : word))
          .join(' ')
        return {
          key,
          name: name[0]?.toUpperCase() + name.slice(1),
          bytes: await readFile(path.join(dir, file)),
        }
      }),
  )
}

const placeholder = (file: string) => readFile(path.join(root, 'public', 'placeholder', file))
const svg = (width: number, height: number, body: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`)

/** Logos ficticios de auspiciadores (anchos, cuadrados y con fondo blanco), para la franja del afiche. */
const TEST_SPONSOR_LOGOS = [
  svg(
    900,
    220,
    '<rect width="900" height="220" fill="#fff"/><circle cx="110" cy="110" r="80" fill="#1f4fa3"/><text x="220" y="145" font-family="Arial" font-weight="700" font-size="110" fill="#1f4fa3">EJEMPLO</text>',
  ),
  svg(
    400,
    400,
    '<circle cx="200" cy="200" r="180" fill="#c62828"/><text x="200" y="250" font-family="Arial" font-weight="700" font-size="150" text-anchor="middle" fill="#fff">FM</text>',
  ),
  svg(
    700,
    300,
    '<rect x="10" y="10" width="680" height="280" rx="40" fill="#2e7d32"/><text x="350" y="190" font-family="Arial" font-weight="700" font-size="120" text-anchor="middle" fill="#fff">MUESTRA</text>',
  ),
  svg(
    600,
    200,
    '<text x="300" y="140" font-family="Georgia" font-style="italic" font-size="120" text-anchor="middle" fill="#0b0b0c">Prueba</text>',
  ),
  svg(
    300,
    300,
    '<rect width="300" height="300" fill="#f2c230"/><text x="150" y="190" font-family="Arial" font-weight="700" font-size="120" text-anchor="middle" fill="#0b0b0c">AB</text>',
  ),
  svg(
    1000,
    200,
    '<text x="500" y="140" font-family="Arial" font-weight="700" font-size="120" text-anchor="middle" fill="#333">FERRETERÍA</text>',
  ),
  svg(
    500,
    260,
    '<ellipse cx="250" cy="130" rx="240" ry="120" fill="#6a1b9a"/><text x="250" y="170" font-family="Arial" font-weight="700" font-size="110" text-anchor="middle" fill="#fff">OVAL</text>',
  ),
]

/** Escudos ficticios que cubren los casos difíciles: fondo de color, fondo blanco, alto y ancho. */
const TEST_CRESTS = {
  // Cuadrado con fondo de color hasta el borde: no se recorta; en el matchday va en un círculo discreto.
  cuadrado: svg(
    600,
    600,
    `<rect width="600" height="600" fill="#1f4fa3"/><rect x="30" y="30" width="540" height="540" fill="none" stroke="#f2c230" stroke-width="18"/>
     <circle cx="300" cy="300" r="170" fill="#fff"/><text x="300" y="360" font-family="Arial" font-weight="700" font-size="170" text-anchor="middle" fill="#1f4fa3">DE</text>`,
  ),
  // Escudo pequeño en una imagen blanca enorme: el recorte debe dejarlo del mismo tamaño que los demás.
  margen: svg(
    1200,
    1200,
    `<rect width="1200" height="1200" fill="#fff"/><path d="M600 420 760 470v130c0 92-64 152-160 186-96-34-160-94-160-186V470Z" fill="#2e7d32" stroke="#0b0b0c" stroke-width="10"/>
     <text x="600" y="640" font-family="Arial" font-weight="700" font-size="110" text-anchor="middle" fill="#fff">M</text>`,
  ),
  // Redondo sobre un cuadrado blanco (como un JPEG): el blanco de afuera se quita y el de adentro queda.
  blanco: svg(
    800,
    800,
    `<rect width="800" height="800" fill="#fff"/><circle cx="400" cy="400" r="330" fill="#c62828" stroke="#0b0b0c" stroke-width="14"/>
     <circle cx="400" cy="400" r="230" fill="#fff"/><text x="400" y="460" font-family="Arial" font-weight="700" font-size="170" text-anchor="middle" fill="#0b0b0c">RB</text>`,
  ),
  // Alto y angosto, con fondo transparente.
  alto: svg(
    260,
    620,
    `<path d="M10 10h240v420c0 90-60 150-120 180C70 580 10 520 10 430Z" fill="#8e1b1b" stroke="#0b0b0c" stroke-width="12"/>
     <rect x="60" y="80" width="140" height="300" fill="#fff"/><text x="130" y="290" font-family="Arial" font-weight="700" font-size="150" text-anchor="middle" fill="#8e1b1b">A</text>`,
  ),
  // Ancho (óvalo apaisado), con fondo transparente.
  ancho: svg(
    760,
    360,
    `<ellipse cx="380" cy="180" rx="370" ry="170" fill="#f2c230" stroke="#0b0b0c" stroke-width="14"/>
     <text x="380" y="235" font-family="Arial" font-weight="700" font-size="150" text-anchor="middle" fill="#0b0b0c">ANCHO</text>`,
  ),
}

/** Logo ficticio para la línea superior en modo «logo» (sobre fondo blanco, sin transparencia). */
const TEST_LOGO = svg(
  900,
  220,
  `<rect width="900" height="220" fill="#fff"/><circle cx="110" cy="110" r="80" fill="#1f4fa3"/>
   <text x="220" y="145" font-family="Arial" font-weight="700" font-size="110" fill="#1f4fa3">EJEMPLO</text>`,
)

/** Una foto sin tratar y su punto focal (se recorta por formato al dibujar). */
type PhotoInput = { bytes: Buffer; focal: FocalPoint } | null
/** Las fotos sin tratar de cada `MatchdayData` de prueba. */
const rawPhotos = new WeakMap<MatchdayData, PhotoInput[]>()

/**
 * Jugador de prueba (una silueta, no una persona): cabeza en (`x`, `y`) con radio `r`, en una foto de `w × h`.
 * `back`: de espalda, con número.
 */
function player(w: number, h: number, x: number, y: number, r: number, back = false): string {
  const cx = w * x
  const cy = h * y
  const skin = '#c99f7f'
  const limb = (x1: number, y1: number, x2: number, y2: number, width: number, color: string) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`
  const torso = [
    `M${cx - r * 1.6} ${cy + r * 1.4}`,
    `L${cx + r * 1.6} ${cy + r * 1.4}`,
    `L${cx + r * 1.4} ${cy + r * 5.2}`,
    `L${cx - r * 1.4} ${cy + r * 5.2} Z`,
  ].join(' ')
  const hair = `M${cx - r} ${cy - r * 0.1} A${r} ${r} 0 0 1 ${cx + r} ${cy - r * 0.1} Q${cx} ${cy - r * 0.55} ${cx - r} ${cy - r * 0.1} Z`
  const number = back
    ? `<text x="${cx}" y="${cy + r * 4.1}" font-family="Arial" font-weight="700" font-size="${r * 2.2}" text-anchor="middle" fill="#fff">10</text>`
    : ''
  const eyes = back
    ? ''
    : `<circle cx="${cx - r * 0.35}" cy="${cy + r * 0.05}" r="${r * 0.1}" fill="#222"/><circle cx="${cx + r * 0.35}" cy="${cy + r * 0.05}" r="${r * 0.1}" fill="#222"/>`
  return [
    limb(cx - r * 1.5, cy + r * 1.8, cx - r * 3.2, cy + r * 4.2, r * 0.7, skin),
    limb(cx + r * 1.5, cy + r * 1.8, cx + r * 3.0, cy + r * 0.6, r * 0.7, skin),
    limb(cx - r * 0.7, cy + r * 6.0, cx - r * 2.2, cy + r * 9.6, r * 0.9, skin),
    limb(cx + r * 0.7, cy + r * 6.0, cx + r * 1.6, cy + r * 9.8, r * 0.9, skin),
    limb(cx - r * 2.2, cy + r * 9.6, cx - r * 2.9, cy + r * 9.9, r * 0.8, '#111'),
    limb(cx + r * 1.6, cy + r * 9.8, cx + r * 2.4, cy + r * 10.0, r * 0.8, '#111'),
    `<path d="${torso}" fill="#b81d24"/>`,
    `<rect x="${cx - r * 1.45}" y="${cy + r * 5.1}" width="${r * 2.9}" height="${r * 1.4}" fill="#111"/>`,
    number,
    `<rect x="${cx - r * 0.35}" y="${cy + r * 0.8}" width="${r * 0.7}" height="${r * 0.8}" fill="#b88d6e"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${skin}"/>`,
    `<path d="${hair}" fill="#2a1a12"/>`,
    eyes,
  ].join('')
}

/** Cancha con galería al fondo (el fondo de las fotos de prueba). */
function pitch(w: number, h: number): string {
  const crowd = Array.from(
    { length: 60 },
    (_, i) =>
      `<circle cx="${(i * 97) % w}" cy="${h * 0.12 + ((i * 53) % (h * 0.3))}" r="${w * 0.012}" fill="#8a949c" opacity="0.5"/>`,
  ).join('')
  return [
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0" stop-color="#3d4650"/><stop offset="0.45" stop-color="#59636b"/>',
    '<stop offset="0.5" stop-color="#3f7a3a"/><stop offset="1" stop-color="#2f6a2c"/></linearGradient></defs>',
    `<rect width="${w}" height="${h}" fill="url(#g)"/>`,
    crowd,
  ].join('')
}

const photoSvg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${pitch(w, h)}${body}</svg>`

/**
 * Fotos de prueba de cuerpo entero, como las del club: jugador en acción (horizontal), de espalda con número y
 * un primer plano. El punto focal va en la cara, como lo marcaría el club.
 */
const PERSON_PHOTOS = [
  {
    svg: photoSvg(
      2400,
      1800,
      `${player(2400, 1800, 0.56, 0.17, 105)}<circle cx="1700" cy="1660" r="70" fill="#fff" stroke="#111" stroke-width="8"/>`,
    ),
    focal: { focalX: 0.56, focalY: 0.17 },
  },
  {
    svg: photoSvg(1500, 2000, player(1500, 2000, 0.5, 0.14, 120, true)),
    focal: { focalX: 0.5, focalY: 0.14 },
  },
  { svg: photoSvg(1600, 2000, player(1600, 2000, 0.5, 0.24, 260)), focal: { focalX: 0.5, focalY: 0.24 } },
] as const

async function main() {
  await mkdir(OUT, { recursive: true })
  const clubSvg = await placeholder('escudo.svg')
  const clubCrest = await crest('club', clubSvg)
  const clubGlow = await crest('club', clubSvg, 'color', 'resplandor')
  const rivalCrest = await crest('generico', await placeholder('escudo-generico.svg'))
  const test = {
    cuadrado: await crest('cuadrado', TEST_CRESTS.cuadrado),
    margen: await crest('margen', TEST_CRESTS.margen),
    blanco: await crest('blanco', TEST_CRESTS.blanco),
    alto: await crest('alto', TEST_CRESTS.alto),
    ancho: await crest('ancho', TEST_CRESTS.ancho),
    anchoBlanco: await crest('ancho', TEST_CRESTS.ancho, 'blanco'),
    anchoGrises: await crest('ancho', TEST_CRESTS.ancho, 'grises'),
    cuadradoBlanco: await crest('cuadrado', TEST_CRESTS.cuadrado, 'blanco'),
  }
  const clubName = 'Club Deportivo Los Cachorros'
  const club: CardTeam = { name: 'Cachorros', crest: clubCrest }
  const clubWithGlow: CardTeam = { name: 'Cachorros', crest: clubGlow }
  const rival: CardTeam = { name: 'Deportivo Ejemplo', crest: rivalCrest }
  const squareRival: CardTeam = { name: 'Deportivo Cuadrado', crest: test.cuadrado }
  const marginRival: CardTeam = { name: 'Margen Blanco', crest: test.margen }
  const whiteRival: CardTeam = { name: 'Rojo Blanco', crest: test.blanco }
  const tallRival: CardTeam = { name: 'Atlético Alto', crest: test.alto }
  const wideRival: CardTeam = { name: 'Unión Ancha', crest: test.ancho }
  const longRival: CardTeam = { name: 'Unión Villa Los Aromos', crest: null }
  const longestRival: CardTeam = { name: 'Social y Deportivo Población Ejemplo del Sur', crest: null }
  const at = (day: string, time: string) => santiagoWallTime(day, time).toISOString()

  const match = (overrides: Partial<CardMatch>): CardMatch => ({
    clubSide: 'local',
    home: club,
    away: rival,
    seriesName: 'Honor',
    competitionName: 'Campeonato de ejemplo',
    roundLabel: 'Fecha 7',
    kickoffAt: at('2026-10-31', '15:30'),
    venueName: 'Cancha de ejemplo',
    status: 'programado',
    resolution: 'normal',
    homeScore: 0,
    awayScore: 0,
    homePenalties: null,
    awayPenalties: null,
    ...overrides,
  })
  const away = (team: CardTeam, overrides: Partial<CardMatch> = {}) =>
    match({ clubSide: 'visita', home: team, away: club, venueName: 'Estadio de ejemplo', ...overrides })

  // Fotos: se recortan por formato (cada uno tiene su barra), así que aquí van los bytes y el punto focal, y se
  // tratan justo antes de dibujar cada formato. Por defecto, jugadores de cuerpo entero de prueba (la cabeza en
  // el tercio superior); con las fotos del club en `tmp/fotos-muestra/personas/1.jpg`, `2.jpg` y `3.jpg` (o
  // `.jpeg`) se usan esas, con el punto focal de `personas/focal.json` (`{ "1": { "focalX": …, "focalY": … } }`,
  // en la cara de cada jugador; sin él, 50 % y 25 %). Nunca van al repositorio.
  const { default: sharp } = await import('sharp')
  const peopleDir = path.join(root, 'tmp', 'fotos-muestra', 'personas')
  const readPhoto = async (n: number) =>
    (await readFile(path.join(peopleDir, `${n}.jpg`)).catch(() => null)) ??
    (await readFile(path.join(peopleDir, `${n}.jpeg`)).catch(() => null))
  const own = await Promise.all([1, 2, 3].map(readPhoto))
  const ownFocal: Record<string, FocalPoint> = await readFile(path.join(peopleDir, 'focal.json'), 'utf8')
    .then((text) => JSON.parse(text) as Record<string, FocalPoint>)
    .catch(() => ({}))
  const synthetic = await Promise.all(
    PERSON_PHOTOS.map((photo) => sharp(Buffer.from(photo.svg)).jpeg({ quality: 88 }).toBuffer()),
  )
  const people: PhotoInput[] = PERSON_PHOTOS.map((photo, index) => {
    const bytes = own[index]
    if (bytes) return { bytes, focal: ownFocal[String(index + 1)] ?? { focalX: 0.5, focalY: 0.25 } }
    return { bytes: synthetic[index] as Buffer, focal: photo.focal }
  })
  const zoomedPeople = people.map((photo) =>
    photo ? { ...photo, focal: { ...photo.focal, focalZoom: 2 } } : null,
  )
  // El encuadre de la captura de Medios: la zapatilla (a 1920 × 1080), punto focal y zoom, para compararla con
  // la vista previa del panel (`encuadre-medios.json` trae la caja del panel en la tarjeta).
  const shoe = await readFile(path.join(root, 'tmp', 'fotos-muestra', 'zapatos.jpg')).catch(() => null)
  const framing = { focalX: 0.62, focalY: 0.4, focalZoom: 1.8 }
  const framed: PhotoInput = shoe
    ? {
        bytes: await sharp(shoe).resize(1920, 1080, { fit: 'cover' }).jpeg({ quality: 92 }).toBuffer(),
        focal: framing,
      }
    : null

  const sponsorLine: MatchdayTopLine = { kind: 'texto', text: 'Powered by Ferretería de Ejemplo' }
  const textLine: MatchdayTopLine = { kind: 'texto', text: 'ANFA · Asociación de fútbol de ejemplo' }
  const logoLine: MatchdayTopLine = { kind: 'logo', file: '', src: await whiteLogo(TEST_LOGO) }
  const matchdayWith = (topLine: MatchdayTopLine | null, photos: PhotoInput[] = people): MatchdayData => {
    const data: MatchdayData = { topLine, photoSources: [null, null, null], photos: [null, null, null] }
    rawPhotos.set(data, photos)
    return data
  }
  const withPhotos = matchdayWith(sponsorLine)
  const noPhotos = matchdayWith(sponsorLine, [null, null, null])

  const next = (data: CardMatch, matchday: MatchdayData = withPhotos): MatchCardData => ({
    kind: 'match',
    template: 'proximo',
    clubName,
    match: data,
    scorers: { home: [], away: [] },
    goal: null,
    matchday,
  })
  const weekend = (matches: CardMatch[], topLine: MatchdayTopLine | null = sponsorLine): WeekendCardData => ({
    kind: 'weekend',
    template: 'programacion',
    clubName,
    clubCrest,
    saturday: '2026-10-31',
    matches,
    topLine,
  })
  const jornada = (
    data: CardMatch,
    series: string[],
    at0 = '10:00',
    matchday: MatchdayData = withPhotos,
  ): JornadaCardData => ({
    kind: 'jornada',
    template: 'jornada',
    clubName,
    match: { ...data, kickoffAt: at('2026-10-31', at0) },
    series,
    matchday,
  })
  const result = (data: CardMatch): MatchCardData => ({
    kind: 'match',
    template: 'resultado',
    clubName,
    match: { ...data, status: 'finalizado', homeScore: 2, awayScore: 1 },
    scorers: { home: ["J. Ejemplo 12'", "P. Muestra 67'"], away: ["R. Prueba 80'"] },
    goal: null,
    matchday: null,
  })

  const sameRival = [
    match({ seriesName: 'Infantil', kickoffAt: at('2026-10-31', '10:00') }),
    match({ seriesName: 'Juvenil', kickoffAt: at('2026-10-31', '11:45') }),
    match({ seriesName: 'Senior', kickoffAt: at('2026-10-31', '13:30') }),
    match({ seriesName: 'Honor', kickoffAt: at('2026-10-31', '15:30') }),
  ]
  const mixed = [
    match({ seriesName: 'Infantil', kickoffAt: at('2026-10-31', '10:00') }),
    match({ seriesName: 'Juvenil', away: whiteRival, kickoffAt: at('2026-10-31', '11:45') }),
    away(squareRival, { seriesName: 'Senior', kickoffAt: at('2026-10-31', '13:30') }),
    match({ seriesName: 'Honor', away: tallRival, kickoffAt: at('2026-10-31', '15:30') }),
    away(rival, { seriesName: 'Súper Senior', kickoffAt: at('2026-11-01', '10:00') }),
    away(longestRival, { seriesName: 'Segunda adulta', kickoffAt: at('2026-11-01', '12:00') }),
  ]
  const fiveSeries = ['Tercera', 'Segunda', 'Juvenil', 'Senior', 'Honor']
  const all: ShareFormat[] = ['vertical', 'cuadrado', 'historia', 'og']
  const cases: { name: string; formats: ShareFormat[]; data: ShareCardData }[] = [
    // Próximo partido y jornada, con y sin fotos.
    { name: 'matchday-con-fotos', formats: all, data: next(match({})) },
    { name: 'matchday-sin-fotos', formats: ['vertical', 'historia'], data: next(match({}), noPhotos) },
    { name: 'matchday-visita-nombre-largo', formats: ['vertical', 'og'], data: next(away(longestRival)) },
    { name: 'jornada-con-fotos', formats: all, data: jornada(match({}), fiveSeries) },
    {
      name: 'jornada-sin-fotos',
      formats: ['vertical', 'historia'],
      data: jornada(away(rival), ['Juvenil', 'Senior', 'Honor'], '12:00', noPhotos),
    },
    // Escudos: transparente, fondo blanco, fondo de color, monocromo y el del club (contorno o resplandor).
    { name: 'escudo-transparente-alto', formats: ['vertical'], data: next(away(tallRival)) },
    { name: 'escudo-transparente-ancho', formats: ['vertical'], data: next(match({ away: wideRival })) },
    { name: 'escudo-fondo-blanco', formats: ['vertical', 'og'], data: next(match({ away: whiteRival })) },
    { name: 'escudo-fondo-blanco-margen', formats: ['vertical'], data: next(match({ away: marginRival })) },
    { name: 'escudo-fondo-color', formats: ['vertical'], data: next(match({ away: squareRival })) },
    {
      name: 'escudo-monocromo-blanco',
      formats: ['vertical'],
      data: next(match({ away: { ...wideRival, crest: test.anchoBlanco } })),
    },
    {
      name: 'escudo-monocromo-grises',
      formats: ['vertical'],
      data: next(match({ away: { ...wideRival, crest: test.anchoGrises } })),
    },
    {
      name: 'escudo-monocromo-blanco-fondo-color',
      formats: ['vertical'],
      data: next(match({ away: { ...squareRival, crest: test.cuadradoBlanco } })),
    },
    { name: 'escudo-club-contorno', formats: ['vertical', 'cuadrado'], data: next(match({})) },
    {
      name: 'escudo-club-resplandor',
      formats: ['vertical', 'cuadrado'],
      data: next(match({ home: clubWithGlow })),
    },
    { name: 'escudo-rival-sin-escudo', formats: ['vertical'], data: next(away(longRival)) },
    // Línea superior: auspiciador, texto, logo y sin línea.
    {
      name: 'linea-auspiciador',
      formats: ['vertical', 'og'],
      data: next(match({}), matchdayWith(sponsorLine)),
    },
    { name: 'linea-texto', formats: ['vertical', 'og'], data: next(match({}), matchdayWith(textLine)) },
    {
      name: 'linea-logo',
      formats: ['vertical', 'historia', 'og'],
      data: next(match({}), matchdayWith(logoLine)),
    },
    { name: 'linea-ninguna', formats: ['vertical'], data: next(match({}), matchdayWith(null)) },
    // Zoom de las fotos: 100 % y 200 % sobre el mismo punto focal.
    { name: 'foto-zoom-100', formats: ['vertical'], data: next(match({})) },
    {
      name: 'foto-zoom-200',
      formats: ['vertical'],
      data: next(match({}), matchdayWith(sponsorLine, zoomedPeople)),
    },
    {
      name: 'encuadre-medios',
      formats: ['vertical'],
      data: next(match({}), matchdayWith(sponsorLine, [framed, framed, framed])),
    },
    // Programación con la v2: varios rivales (uno con escudo de fondo blanco) y mismo rival.
    { name: 'programacion-varios-rivales', formats: all, data: weekend(mixed) },
    { name: 'programacion-mismo-rival', formats: ['vertical', 'historia'], data: weekend(sameRival) },
    { name: 'programacion-linea-texto', formats: ['vertical'], data: weekend(mixed, textLine) },
    // Las demás plantillas no cambian (escudos con disco).
    { name: 'resultado-sin-cambios', formats: ['cuadrado'], data: result(match({ away: squareRival })) },
  ]

  // Afiche P4 «Próximo partido»: el escudo del rival como calcomanía (a color, con borde blanco) y los
  // auspiciadores en blanco (hasta 8).
  const rivalSticker = await crest('generico', await placeholder('escudo-generico.svg'), 'calcomania')
  const wideSticker = await crest('ancho', TEST_CRESTS.ancho, 'calcomania')
  const sponsorsOf = async (count: number): Promise<CardSponsor[]> =>
    Promise.all(
      Array.from({ length: count }, async (_, index) => {
        const logo = TEST_SPONSOR_LOGOS[index % TEST_SPONSOR_LOGOS.length] as Buffer
        const id = `auspiciador-${index + 1}`
        // El último sin logo: se dibuja su nombre.
        if (index === 7) return { id, name: 'Almacén de Ejemplo', file: null, image: null }
        return {
          id,
          name: `Auspiciador ${index + 1}`,
          file: null,
          image: await whiteLogoImage(logo, 160, { knockout: true, measure: true }),
        }
      }),
    )
  const afiche = (data: CardMatch, sponsors: CardSponsor[]): AficheCardData => ({
    kind: 'afiche',
    template: 'afiche',
    clubName,
    match: data,
    sponsors,
    background: null,
  })
  const quarterFinal = match({
    seriesName: 'Segunda',
    roundLabel: 'Cuartos de final',
    away: { name: 'Deportivo Ejemplo', crest: rivalSticker },
    kickoffAt: at('2026-12-08', '15:30'),
    venueName: 'Estadio Municipal de Ejemplo',
  })
  const aficheFormats: ShareFormat[] = ['vertical', 'historia']
  cases.push(
    {
      name: 'afiche-cuartos-segunda',
      formats: aficheFormats,
      data: afiche(quarterFinal, await sponsorsOf(4)),
    },
    {
      name: 'afiche-visita-nombre-largo-8-auspiciadores',
      formats: aficheFormats,
      data: afiche(
        away(
          { ...longestRival, crest: wideSticker },
          {
            seriesName: 'Senior 35',
            roundLabel: 'Semifinal',
            kickoffAt: at('2026-12-13', '11:00'),
            venueName: 'Complejo Deportivo Municipal Población Ejemplo del Sur, cancha 2',
          },
        ),
        await sponsorsOf(8),
      ),
    },
    {
      name: 'afiche-sin-fase-sin-auspiciadores',
      formats: ['vertical'],
      data: afiche({ ...quarterFinal, roundLabel: null, away: longRival }, []),
    },
  )
  // P6 «Resultado final» (solo historias, 9:16): Cuartos de final de la Segunda, 1–1 con penales 4–3, con y
  // sin foto. Las fotos son las de `tmp/fotos-muestra/personas/` (o los jugadores de prueba), con zoom 1,2.
  const fotoFormats: ShareFormat[] = ['historia']
  const faceAtTop = async (photo: PhotoInput | undefined): Promise<PhotoInput> => {
    if (!photo) return null
    const { width = 0, height = 0 } = await sharp(photo.bytes).metadata()
    const cut = Math.round(height * 0.2)
    const bytes = await sharp(photo.bytes)
      .extract({ left: 0, top: cut, width, height: height - cut })
      .toBuffer()
    return {
      bytes,
      focal: { ...photo.focal, focalY: Math.max(0, (photo.focal.focalY * height - cut) / (height - cut)) },
    }
  }
  const resultPhotos = new WeakMap<FotoCardData, PhotoInput>()
  const foto = (data: CardMatch, photo: PhotoInput, sponsors: CardSponsor[]): FotoCardData => {
    const card: FotoCardData = {
      kind: 'foto',
      template: 'foto',
      clubName,
      match: { ...data, status: 'finalizado' },
      sponsors,
      photoSource: null,
      photo: null,
    }
    if (photo) resultPhotos.set(card, { ...photo, focal: { ...photo.focal, focalZoom: 1.2 } })
    return card
  }
  const penaltiesMatch = {
    ...quarterFinal,
    homeScore: 1,
    awayScore: 1,
    homePenalties: 4,
    awayPenalties: 3,
    resolution: 'penales' as const,
  }
  cases.push(
    {
      name: 'foto-cuartos-segunda-penales',
      formats: fotoFormats,
      data: foto(penaltiesMatch, people[0] ?? null, await sponsorsOf(4)),
    },
    // Fotos horizontales de partido (pasto y jugadores de cuerpo entero).
    {
      name: 'foto-cuartos-segunda-penales-partido-2',
      formats: fotoFormats,
      data: foto(penaltiesMatch, people[1] ?? null, await sponsorsOf(4)),
    },
    {
      name: 'foto-cuartos-segunda-penales-partido-3',
      formats: fotoFormats,
      data: foto(penaltiesMatch, people[2] ?? null, await sponsorsOf(4)),
    },
    // Con 2 auspiciadores, los logos crecen.
    {
      name: 'foto-cuartos-segunda-penales-2-auspiciadores',
      formats: fotoFormats,
      data: foto(penaltiesMatch, people[2] ?? null, await sponsorsOf(2)),
    },
    // La cara casi en el borde de arriba de la foto (la misma foto, sin su quinto de arriba): el encuadre no
    // alcanza: la foto baja dentro de su zona y su borde se funde a negro.
    {
      name: 'foto-cuartos-segunda-penales-cara-arriba',
      formats: fotoFormats,
      data: foto(penaltiesMatch, await faceAtTop(people[2]), await sponsorsOf(4)),
    },
    {
      name: 'foto-cuartos-segunda-penales-sin-foto',
      formats: fotoFormats,
      data: foto(penaltiesMatch, null, await sponsorsOf(4)),
    },
    {
      name: 'foto-visita-sin-penales-8-auspiciadores',
      formats: fotoFormats,
      data: foto(
        away(
          { ...longestRival, crest: wideSticker },
          { seriesName: 'Honor', roundLabel: 'Fecha 7', homeScore: 0, awayScore: 3 },
        ),
        people[1] ?? null,
        await sponsorsOf(8),
      ),
    },
  )
  // Franja de auspiciadores en recuadros: con 5 (una fila) y con 8 (dos filas de 4), en 4:5 y 9:16.
  for (const count of [5, 8]) {
    cases.push(
      {
        name: `auspiciadores-${count}-afiche`,
        formats: aficheFormats,
        data: afiche(quarterFinal, await sponsorsOf(count)),
      },
      {
        name: `auspiciadores-${count}-resultado`,
        formats: ['vertical', 'historia'],
        data: foto(penaltiesMatch, people[0] ?? null, await sponsorsOf(count)),
      },
    )
  }
  // Escudos reales (de la base, bajados a `tmp/escudos-reales/`): afiche y resultado contra cada rival.
  for (const real of await realCrests()) {
    const team: CardTeam = {
      name: real.name,
      crest: await crest(`real-${real.key}`, real.bytes, 'calcomania'),
    }
    const aficheMatch = { ...quarterFinal, away: team }
    cases.push(
      {
        name: `escudo-real-${real.key}-afiche`,
        formats: aficheFormats,
        data: afiche(aficheMatch, await sponsorsOf(4)),
      },
      {
        name: `escudo-real-${real.key}-resultado`,
        formats: fotoFormats,
        data: foto({ ...penaltiesMatch, away: team }, people[0] ?? null, await sponsorsOf(4)),
      },
    )
  }
  const backgrounds = {
    vertical: `data:image/jpeg;base64,${(await readFile(path.join(root, 'src', 'assets', 'cards', 'p4-afiche-vertical.jpg'))).toString('base64')}`,
    historia: `data:image/jpeg;base64,${(await readFile(path.join(root, 'src', 'assets', 'cards', 'p4-afiche-historia.jpg'))).toString('base64')}`,
  }

  const sizes: string[] = []
  const only = process.argv[2]
  for (const item of only ? cases.filter((entry) => entry.name.includes(only)) : cases) {
    for (const format of item.formats) {
      // Como en `prepareCardImages`: cada foto se recorta a la barra de este formato.
      const matchday = item.data.kind === 'match' || item.data.kind === 'jornada' ? item.data.matchday : null
      const raw = matchday ? rawPhotos.get(matchday) : undefined
      const panel = matchdayPanelGeometry(item.data, format)
      if (matchday && raw && panel) {
        matchday.photos = await Promise.all(
          raw.map((photo) => (photo ? treatMatchdayPhoto(photo.bytes, photo.focal, panel) : null)),
        )
      }
      if (item.data.kind === 'afiche' && (format === 'vertical' || format === 'historia'))
        item.data.background = backgrounds[format]
      const resultPhoto = item.data.kind === 'foto' ? resultPhotos.get(item.data) : undefined
      if (item.data.kind === 'foto' && resultPhoto && (format === 'vertical' || format === 'historia'))
        item.data.photo = await treatResultPhoto(resultPhoto.bytes, resultPhoto.focal, format)
      const bytes = await renderShareCard(item.data, format)
      const file = `${item.name}-${format}.${shareExt({ template: item.data.template, format })}`
      await writeFile(path.join(OUT, file), bytes)
      sizes.push(`${String(bytes.byteLength).padStart(9)}  ${file}`)
    }
  }
  await writeFile(path.join(OUT, 'pesos.txt'), `${sizes.join('\n')}\n`)
  const box = matchdayFrameBox(match({}), 'vertical', sponsorLine)
  const panel = { left: box.panelLeft, top: box.panelTop, width: box.panelWidth, height: box.panelHeight }
  await writeFile(path.join(OUT, 'encuadre-medios.json'), JSON.stringify({ ...framing, ...panel }))
  for (const format of ['vertical', 'cuadrado', 'historia', 'og'] as const) {
    const describePanel = (panel: ReturnType<typeof matchdayPanelGeometry>) =>
      panel ? `${panel.ratio.toFixed(3)} (tapa ${(panel.hiddenTop * 100).toFixed(1)} %)` : '-'
    const proximo = describePanel(matchdayPanelGeometry(next(match({})), format))
    const fecha = describePanel(matchdayPanelGeometry(jornada(match({}), fiveSeries), format))
    console.log(`Panel ${format}: próximo ${proximo} · jornada ${fecha}`)
  }
  console.log(`Listo: ${OUT}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
