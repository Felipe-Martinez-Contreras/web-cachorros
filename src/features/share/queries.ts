import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { and, asc, eq, gte, inArray, lt, ne, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { db } from '@/db/client'
import { matches, mediaAssets, news, newsCategories, series, siteSettings, teams } from '@/db/schema'
import type { MediaVariants } from '@/db/schema/media'
import { formatMinute } from '@/features/matches/lib/match-clock'
import { santiagoWallTime } from '@/features/matches/lib/schedule'
import { namedPlayerIds, selectEventRows, toEventDTOs } from '@/features/matches/public-events'
import { isClubMatch, type MatchRow, selectMatches } from '@/features/matches/queries'
import { uploadsDir } from '@/features/media/files'
import { isNewsVisible } from '@/features/news/queries'
import { loadMinorIds } from '@/features/players/public'
import { crestScale } from '@/lib/images/crest'
import { logger } from '@/lib/logger'
import type { CardCrestTreatment } from './crest-card'
import type { CardCrest, CardMatch, ShareCardData } from './dto'
import {
  addDays,
  aficheFitsStatus,
  jornadaCardVersion,
  lastClubGoal,
  matchCardVersion,
  newsCardVersion,
  type ShareRequest,
  scorerLines,
  shortHash,
  templateFitsStatus,
  weekendOf,
  withDesignRevision,
} from './lib/cards'
import { fotoFitsStatus } from './lib/foto'
import { jornadaStart, parseJornadaKey, selectJornadaMatches, weekendCardFor } from './lib/jornada'
import { lightCrestRevision, loadLightCrest } from './light-crest'
import { loadMatchday, loadTopLine, matchdayRevision, topLineRevision } from './matchday'
import { cardSponsorsRevision, loadCardSponsors } from './sponsors'

export type ShareVersion = { version: string; slug: string }

/**
 * Versión vigente de una tarjeta (una consulta indexada) y el slug para nombrar la descarga; `null` si no
 * existe o no es pública. Con esto se decide si la caché en disco sirve, sin cargar los datos completos.
 */
export async function shareVersionOf(request: ShareRequest): Promise<ShareVersion | null> {
  switch (request.template) {
    case 'resultado':
    case 'proximo':
    case 'gol': {
      const [row] = await db
        .select({ version: matches.shareVersion, status: matches.status, slug: matches.slug })
        .from(matches)
        .where(and(eq(matches.id, request.id), isClubMatch))
        .limit(1)
      if (!row || !templateFitsStatus(request.template, row.status)) return null
      const revision =
        request.template === 'proximo'
          ? shortHash([await matchdayRevision(request.photos), await crestStylesOf([request.id])])
          : await lightCrestRevision()
      return { version: matchCardVersion(request.template, row.version, revision), slug: row.slug }
    }
    case 'programacion':
    case 'resultados': {
      const rows = await weekendRows(request.id, request.template)
      if (rows.length === 0) return null
      // La programación lleva la línea superior y los escudos del matchday; los resultados, el escudo para
      // fondo claro en el disco: si cambian, cambia la versión.
      const extra =
        request.template === 'programacion'
          ? [await topLineRevision(), await crestStylesOf(rows.map((row) => row.id))]
          : [await lightCrestRevision()].filter(Boolean)
      const hash = shortHash([...rows.map((row) => `${row.id}.${row.version}`), ...extra])
      return { version: withDesignRevision(request.template, hash), slug: request.id }
    }
    case 'jornada': {
      const rows = await jornadaMatches(request.id, request.series)
      if (rows.length === 0) return null
      const matchday = shortHash([
        await matchdayRevision(request.photos),
        await crestStylesOf(rows.map((row) => row.id)),
      ])
      return { version: jornadaCardVersion(rows, matchday), slug: request.id.slice(0, 10) }
    }
    case 'afiche': {
      const [row] = await db
        .select({ version: matches.shareVersion, status: matches.status, slug: matches.slug })
        .from(matches)
        .where(and(eq(matches.id, request.id), isClubMatch))
        .limit(1)
      if (!row || !aficheFitsStatus(row.status)) return null
      const version = withDesignRevision('afiche', `${row.version}${await cardSponsorsRevision()}`)
      return { version, slug: row.slug }
    }
    case 'foto': {
      const [row] = await db
        .select({ version: matches.shareVersion, status: matches.status, slug: matches.slug })
        .from(matches)
        .where(and(eq(matches.id, request.id), isClubMatch))
        .limit(1)
      if (!row || !fotoFitsStatus(row.status)) return null
      const photo = await cardPhotoOf(request.id)
      const extra = shortHash([await cardSponsorsRevision(), photo?.key ?? ''])
      return { version: withDesignRevision('foto', `${row.version}${extra}`), slug: row.slug }
    }
    case 'noticia': {
      const [row] = await db
        .select({ updatedAt: news.updatedAt, slug: news.slug })
        .from(news)
        .where(and(eq(news.id, request.id), isNewsVisible))
        .limit(1)
      return row
        ? { version: newsCardVersion(row.updatedAt.getTime(), await lightCrestRevision()), slug: row.slug }
        : null
    }
  }
}

const homeTeams = alias(teams, 'home_team')
const awayTeams = alias(teams, 'away_team')

/**
 * Estilo del escudo en las tarjetas (Panel → Rivales) de los equipos de esos partidos: entra en la versión
 * de las plantillas matchday, que no cambia con `share_version` al editar un equipo.
 */
async function crestStylesOf(matchIds: readonly string[]): Promise<string> {
  if (matchIds.length === 0) return ''
  const rows = await db
    .select({ id: matches.id, home: homeTeams.cardCrestStyle, away: awayTeams.cardCrestStyle })
    .from(matches)
    .innerJoin(homeTeams, eq(homeTeams.id, matches.homeTeamId))
    .innerJoin(awayTeams, eq(awayTeams.id, matches.awayTeamId))
    .where(inArray(matches.id, [...matchIds]))
    .orderBy(asc(matches.id))
  return rows.map((row) => `${row.home}.${row.away}`).join(',')
}

/** Partidos del club de un fin de semana (sábado y domingo en Santiago), con su versión. */
async function weekendRows(saturday: string, template: 'programacion' | 'resultados') {
  const from = santiagoWallTime(saturday, '00:00')
  // Hasta el lunes a las 00:00: sábado y domingo completos.
  const to = santiagoWallTime(addDays(saturday, 2), '00:00')
  return db
    .select({ id: matches.id, version: matches.shareVersion })
    .from(matches)
    .where(
      and(
        isClubMatch,
        gte(matches.kickoffAt, from),
        lt(matches.kickoffAt, to),
        template === 'resultados' ? eq(matches.status, 'finalizado') : ne(matches.status, 'cancelado'),
      ),
    )
    .orderBy(asc(matches.kickoffAt))
    .limit(MAX_WEEKEND_MATCHES)
}

/**
 * Partidos programados del club de una jornada en la tarjeta, en orden de juego y con su versión: con
 * `seriesIds`, solo los de esas series; sin ellas, los que caben.
 */
export async function jornadaMatches(key: string, seriesIds?: readonly string[] | null) {
  return selectJornadaMatches(await jornadaAllMatches(key), seriesIds)
}

/** Todos los partidos programados del club de una jornada (día en Santiago y rival), en orden de juego. */
export async function jornadaAllMatches(key: string) {
  const parsed = parseJornadaKey(key)
  if (!parsed) return []
  const rows = await db
    .select({
      id: matches.id,
      version: matches.shareVersion,
      kickoffAt: matches.kickoffAt,
      seriesId: matches.seriesId,
      seriesName: series.name,
      seriesOrder: series.sortOrder,
    })
    .from(matches)
    .innerJoin(series, eq(series.id, matches.seriesId))
    .where(
      and(
        isClubMatch,
        eq(matches.status, 'programado'),
        gte(matches.kickoffAt, santiagoWallTime(parsed.date, '00:00')),
        lt(matches.kickoffAt, santiagoWallTime(addDays(parsed.date, 1), '00:00')),
        or(
          and(eq(matches.clubSide, 'local'), eq(matches.awayTeamId, parsed.rivalId)),
          and(eq(matches.clubSide, 'visita'), eq(matches.homeTeamId, parsed.rivalId)),
        ),
      ),
    )
    .orderBy(asc(matches.kickoffAt), asc(series.sortOrder))
    .limit(30)
  return rows.map((row) => ({ ...row, rivalId: parsed.rivalId }))
}

/**
 * Qué tarjeta lleva la publicación automática de un fin de semana (`weekendCardFor`): «Próximo partido» si
 * hay uno solo, «Jornada» si todos son una sola jornada o la grilla «Programación». `null` sin partidos.
 */
export async function weekendCardOf(saturday: string) {
  const rows = await db
    .select({
      id: matches.id,
      kickoffAt: matches.kickoffAt,
      status: matches.status,
      clubSide: matches.clubSide,
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
      seriesId: matches.seriesId,
      seriesOrder: series.sortOrder,
    })
    .from(matches)
    .innerJoin(series, eq(series.id, matches.seriesId))
    .where(
      and(
        isClubMatch,
        ne(matches.status, 'cancelado'),
        gte(matches.kickoffAt, santiagoWallTime(saturday, '00:00')),
        lt(matches.kickoffAt, santiagoWallTime(addDays(saturday, 2), '00:00')),
      ),
    )
    .orderBy(asc(matches.kickoffAt))
    .limit(MAX_WEEKEND_MATCHES)
  const decision = weekendCardFor(
    rows.map((row) => ({ ...row, rivalId: row.clubSide === 'local' ? row.awayTeamId : row.homeTeamId })),
  )
  return decision ? { ...decision, matchIds: rows.map((row) => row.id) } : null
}

/** Lo que cabe en una tarjeta de fin de semana. */
export const MAX_WEEKEND_MATCHES = 8

/** Datos completos de una tarjeta, ya públicos y con los escudos como *data URI*. */
export async function loadShareCard(request: ShareRequest): Promise<ShareCardData | null> {
  // Las plantillas matchday dibujan los escudos sin disco: se tratan aparte (`crest-card.ts`).
  const bare = MATCHDAY_TEMPLATES.has(request.template)
  // Las demás llevan un disco blanco: ahí el club usa su escudo para fondo claro, si lo tiene.
  const lightCrest = bare ? null : await cardCrest(await loadLightCrest(), null)
  const club = await clubIdentity(bare, lightCrest)
  const toCard = (row: MatchRow) => toCardMatch(row, bare, lightCrest)
  switch (request.template) {
    case 'resultado':
    case 'proximo':
    case 'gol': {
      const [row] = await selectMatches()
        .where(and(eq(matches.id, request.id), isClubMatch))
        .limit(1)
      if (!row) return null
      const [sides] = await db
        .select({ homeTeamId: matches.homeTeamId, awayTeamId: matches.awayTeamId })
        .from(matches)
        .where(eq(matches.id, row.id))
      if (!sides) return null
      const eventRows = await selectEventRows(row.id)
      const events = toEventDTOs(eventRows, sides, await loadMinorIds(namedPlayerIds(eventRows)))
      const clubSide = row.clubSide === 'visita' ? 'away' : 'home'
      const goal = request.template === 'gol' ? lastClubGoal(events, clubSide) : null
      if (request.template === 'gol' && !goal) return null
      return {
        kind: 'match',
        template: request.template,
        clubName: club.name,
        match: await toCard(row),
        scorers: { home: scorerLines(events, 'home'), away: scorerLines(events, 'away') },
        matchday: request.template === 'proximo' ? await loadMatchday(request.photos) : null,
        goal: goal
          ? {
              scorer: goal.type === 'autogol' ? 'Autogol' : (goal.playerName ?? ''),
              minute: formatMinute(goal.minute, goal.stoppageMinute),
            }
          : null,
      }
    }
    case 'programacion':
    case 'resultados': {
      const ids = (await weekendRows(request.id, request.template)).map((row) => row.id)
      if (ids.length === 0) return null
      const rows = await selectMatches().where(inArray(matches.id, ids)).orderBy(asc(matches.kickoffAt))
      return {
        kind: 'weekend',
        template: request.template,
        clubName: club.name,
        clubCrest: club.crest,
        saturday: weekendOf(request.id),
        matches: await Promise.all(rows.map(toCard)),
        topLine: request.template === 'programacion' ? ((await loadTopLine())?.line ?? null) : null,
      }
    }
    case 'jornada': {
      const ids = (await jornadaMatches(request.id, request.series)).map((row) => row.id)
      if (ids.length === 0) return null
      const rows = await selectMatches().where(inArray(matches.id, ids))
      // En el orden de juego de la jornada.
      const ordered = ids.flatMap((id) => rows.filter((row) => row.id === id))
      const [first] = ordered
      const start = jornadaStart(ordered)
      if (!first || !start) return null
      const competitions = new Set(ordered.map((row) => row.competitionName))
      const [matchday, card] = await Promise.all([loadMatchday(request.photos), toCard(first)])
      return {
        kind: 'jornada',
        template: 'jornada',
        clubName: club.name,
        match: {
          ...card,
          kickoffAt: start,
          competitionName: competitions.size === 1 ? first.competitionName : '',
        },
        series: ordered.map((row) => row.seriesName),
        matchday,
      }
    }
    case 'afiche': {
      const [row] = await selectMatches()
        .where(and(eq(matches.id, request.id), isClubMatch))
        .limit(1)
      if (!row || !aficheFitsStatus(row.status)) return null
      // El escudo del club, con su estilo (Rivales → Escudos en las tarjetas); el del rival, a todo color con
      // un borde blanco que sigue su silueta (calcomanía), sin importar su estilo.
      const crestOf = (team: MatchRow['home'], crest: MatchRow['homeCrest']) =>
        cardCrest(crest, team.isOwnClub ? team.cardCrestStyle : 'calcomania')
      const [card, homeCrest, awayCrest, sponsorList] = await Promise.all([
        toCard(row),
        crestOf(row.home, row.homeCrest),
        crestOf(row.away, row.awayCrest),
        loadCardSponsors(),
      ])
      return {
        kind: 'afiche',
        template: 'afiche',
        clubName: club.name,
        match: {
          ...card,
          home: { ...card.home, crest: homeCrest },
          away: { ...card.away, crest: awayCrest },
        },
        sponsors: sponsorList,
        background: null,
      }
    }
    case 'foto': {
      const [row] = await selectMatches()
        .where(and(eq(matches.id, request.id), isClubMatch))
        .limit(1)
      if (!row || !fotoFitsStatus(row.status)) return null
      const crestOf = (team: MatchRow['home'], crest: MatchRow['homeCrest']) =>
        cardCrest(crest, team.isOwnClub ? team.cardCrestStyle : 'calcomania')
      const [card, homeCrest, awayCrest, sponsorList, photo] = await Promise.all([
        toCard(row),
        crestOf(row.home, row.homeCrest),
        crestOf(row.away, row.awayCrest),
        loadCardSponsors(),
        cardPhotoOf(request.id),
      ])
      return {
        kind: 'foto',
        template: 'foto',
        clubName: club.name,
        match: {
          ...card,
          home: { ...card.home, crest: homeCrest },
          away: { ...card.away, crest: awayCrest },
        },
        sponsors: sponsorList,
        photoSource: photo?.source ?? null,
        photo: null,
      }
    }
    case 'noticia': {
      const [row] = await db
        .select({
          title: news.title,
          publishedAt: news.publishedAt,
          categoryName: newsCategories.name,
          ogMediaId: news.ogMediaId,
          coverMediaId: news.coverMediaId,
        })
        .from(news)
        .leftJoin(newsCategories, eq(newsCategories.id, news.categoryId))
        .where(and(eq(news.id, request.id), isNewsVisible))
        .limit(1)
      if (!row?.publishedAt) return null
      const mediaId = row.ogMediaId ?? row.coverMediaId
      const [media] = mediaId
        ? await db
            .select({ variants: mediaAssets.variants, containsMinors: mediaAssets.containsMinors })
            .from(mediaAssets)
            .where(eq(mediaAssets.id, mediaId))
        : []
      return {
        kind: 'news',
        template: 'noticia',
        clubName: club.name,
        clubCrest: club.crest,
        title: row.title,
        categoryName: row.categoryName,
        publishedAt: row.publishedAt.toISOString(),
        // Una foto con menores nunca sale del sitio (6.3).
        photo: null,
        photoFile: media && !media.containsMinors ? (media.variants?.master ?? null) : null,
      }
    }
  }
}

const MATCHDAY_TEMPLATES = new Set<ShareRequest['template']>([
  'proximo',
  'jornada',
  'programacion',
  'afiche',
  'foto',
])

/**
 * La foto de la tarjeta «Resultado final» de un partido, con su encuadre y lo que la identifica para la
 * versión; `null` si no tiene o si está marcada «contiene menores» (6.3: la tarjeta sale sin foto).
 */
async function cardPhotoOf(matchId: string) {
  const [row] = await db
    .select({
      id: mediaAssets.id,
      variants: mediaAssets.variants,
      focalX: mediaAssets.focalX,
      focalY: mediaAssets.focalY,
      focalZoom: mediaAssets.focalZoom,
      containsMinors: mediaAssets.containsMinors,
      updatedAt: mediaAssets.updatedAt,
    })
    .from(matches)
    .innerJoin(mediaAssets, eq(mediaAssets.id, matches.cardPhotoMediaId))
    .where(eq(matches.id, matchId))
    .limit(1)
  const file = row?.variants?.master
  if (!row || !file || row.containsMinors) return null
  return {
    source: { file, focalX: row.focalX, focalY: row.focalY, focalZoom: row.focalZoom },
    key: `${row.id}.${row.updatedAt.getTime()}.${row.focalX}.${row.focalY}.${row.focalZoom}`,
  }
}

async function toCardMatch(row: MatchRow, bare: boolean, lightCrest: CardCrest | null): Promise<CardMatch> {
  const crestOf = (team: MatchRow['home'], crest: MatchRow['homeCrest']) =>
    team.isOwnClub && lightCrest ? lightCrest : cardCrest(crest, bare ? team.cardCrestStyle : null)
  const [homeCrest, awayCrest] = await Promise.all([
    crestOf(row.home, row.homeCrest),
    crestOf(row.away, row.awayCrest),
  ])
  return {
    clubSide: row.clubSide === 'visita' ? 'visita' : 'local',
    home: { name: row.home.shortName, crest: homeCrest },
    away: { name: row.away.shortName, crest: awayCrest },
    seriesName: row.seriesName,
    competitionName: row.competitionName,
    roundLabel: row.roundLabel,
    kickoffAt: row.kickoffAt.toISOString(),
    venueName: row.venueName,
    status: row.status,
    resolution: row.resolution,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    homePenalties: row.homePenalties,
    awayPenalties: row.awayPenalties,
  }
}

async function clubIdentity(
  bare: boolean,
  lightCrest: CardCrest | null,
): Promise<{ name: string; crest: CardCrest | null }> {
  const [[settings], [crest]] = await Promise.all([
    db
      .select({ name: siteSettings.shortName, clubName: siteSettings.clubName })
      .from(siteSettings)
      .where(eq(siteSettings.id, 1))
      .limit(1),
    db
      .select({
        variants: mediaAssets.variants,
        width: mediaAssets.width,
        height: mediaAssets.height,
        style: teams.cardCrestStyle,
      })
      .from(teams)
      .innerJoin(mediaAssets, eq(mediaAssets.id, teams.crestMediaId))
      .where(eq(teams.isOwnClub, true))
      .limit(1),
  ])
  return {
    name: settings?.clubName ?? 'Club Deportivo Los Cachorros',
    crest: lightCrest ?? (await cardCrest(crest, bare ? (crest?.style ?? 'color') : null)),
  }
}

type CrestMedia = { variants: MediaVariants | null; width: number | null; height: number | null }

/**
 * Escudo como *data URI* PNG desde su variante de 512 px (2.7), con su escala óptica en el disco. Con
 * `bareStyle` (plantillas matchday) deja lo necesario para la versión sin disco, que se trata en la cola
 * (`prepareCardImages`). Sin archivo, la tarjeta usa un disco con la inicial.
 */
async function cardCrest(
  media: CrestMedia | null | undefined,
  bareStyle: CardCrestTreatment | null,
): Promise<CardCrest | null> {
  const variants = media?.variants
  const file = variants?.png512 ?? (variants?.master.endsWith('.png') ? variants.master : null)
  if (!media || !file) return null
  const bytes = await readMediaFile(file)
  if (!bytes) return null
  return {
    src: `data:image/png;base64,${bytes.toString('base64')}`,
    scale: crestScale(media.width, media.height, variants?.logo).disc,
    // El tratamiento (sharp) se hace después, en la cola: aquí solo se leen los datos.
    bareSource: bareStyle ? { png: bytes, style: bareStyle } : null,
  }
}

export async function readMediaFile(relativePath: string): Promise<Buffer | null> {
  const root = uploadsDir()
  const file = path.resolve(/* turbopackIgnore: true */ root, relativePath)
  // Las rutas vienen de la BD, pero igual se verifica que no salgan de la carpeta de subidas.
  if (!file.startsWith(root + path.sep)) return null
  try {
    return await readFile(file)
  } catch (error) {
    logger.warn({ err: error, file: relativePath }, 'no se encontró una imagen para una tarjeta')
    return null
  }
}
