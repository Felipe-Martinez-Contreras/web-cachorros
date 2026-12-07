import Link from 'next/link'
import { connection } from 'next/server'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/feedback'
import { MatchCenter } from '@/features/matches/components/match-center'
import { StandingsTable } from '@/features/matches/components/standings-table'
import { getFeaturedStandings, getMatchCenter } from '@/features/matches/queries'
import { NewsCard } from '@/features/news/components/news-card'
import type { NewsCardDTO } from '@/features/news/dto'
import { getHomeNews, getLatestNewsWithCover } from '@/features/news/queries'
import type { SiteDTO } from '@/features/settings/dto'
import { getSite } from '@/features/settings/queries'
import { SocialFollowLinks, SocialPostCard } from '@/features/social/components/social-post-card'
import { socialFeed } from '@/features/social/provider'
import { SponsorStrip } from '@/features/sponsors/components/sponsor-strip'
import { getActiveSponsors } from '@/features/sponsors/queries'
import { cn } from '@/lib/cn'
import type { ImageDTO } from '@/lib/images/dto'
import { ClubImage } from './club-image'
import { HeroCarousel, type HeroSlide } from './hero-carousel'
import { Band, SectionHeader } from './home-band'
import { ScoreText } from './score-text'

// Capas de la portada (especificación 5.3). Cada una resuelve sus datos en runtime (`connection()`), dentro
// de su propio <Suspense>, y consume consultas cacheadas por tags. Una capa sin contenido no se renderiza.

// ── 1. Portada: la foto del club y las últimas noticias ─────────────────────────────────────────────

/** Noticias del carrusel de la portada, después de la diapositiva del club. */
const HERO_NEWS = 2

// En el celular la portada ocupa cerca del 60 % de la pantalla: el centro de partidos asoma debajo.
const HERO_HEIGHT = 'min-h-[60svh] md:min-h-[68svh] lg:min-h-[78svh]'

/**
 * `sizes` de una foto que cubre la portada: en el celular la caja es vertical (cerca del 85 % del alto) y
 * `object-cover` recorta los lados de una foto horizontal, así que el ancho que se necesita sale del alto.
 * Con `100vw` el navegador elegía una variante 2,6 veces más chica de lo necesario y la foto se veía borrosa.
 */
function coverSizes(image: ImageDTO): string {
  const ratio = image.width / image.height
  return ratio > 0.6 ? `(max-width: 767px) ${Math.round(ratio * 85)}vh, 100vw` : '100vw'
}

/** Degradado que asegura el contraste del texto sobre cualquier foto. */
function HeroShade() {
  return <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink via-ink/70 to-ink/10" />
}

function ClubSlide({ site }: { site: SiteDTO | null }) {
  const hero = site?.hero
  const image = hero?.image
  const mobile = hero?.mobileImage
  return (
    <>
      {/* Es el LCP de la página: `priority` la precarga con prioridad alta desde el <head>. */}
      {image && !mobile && (
        <ClubImage
          image={image}
          sizes={coverSizes(image)}
          priority
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      {image && mobile && (
        // Con foto alternativa para celular se usa <picture>: el navegador descarga solo la que corresponde.
        <picture>
          <source media="(max-width: 767px)" srcSet={mobile.srcSet} sizes="100vw" />
          <ClubImage
            image={image}
            sizes="100vw"
            priority
            className="absolute inset-0 -z-20 size-full object-cover"
          />
        </picture>
      )}
      <HeroShade />
      <div className="container-site grid gap-4 pt-12 pb-8 md:gap-5 md:pt-24 md:pb-12">
        {/* Sin el escudo grande: el de la barra de navegación ya identifica al club. */}
        <h1 className="text-hero max-w-5xl text-balance">{hero?.title ?? site?.shortName}</h1>
        {hero?.subtitle && <p className="max-w-xl text-lg text-paper/90 md:text-xl">{hero.subtitle}</p>}
        {/* «Conoce al club» y no el botón de Configuración: el encabezado ya tiene «Hazte socio». */}
        <div className="mt-2">
          <Link href="/historia" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
            Conoce al club
          </Link>
        </div>
      </div>
    </>
  )
}

/** Noticia en la portada: su foto, la etiqueta blanca con la categoría y el titular, todo enlazado. */
function NewsSlide({ item }: { item: NewsCardDTO }) {
  return (
    <>
      {item.cover && (
        <ClubImage
          image={item.cover}
          alt=""
          sizes={coverSizes(item.cover)}
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      <HeroShade />
      <div className="container-site grid justify-items-start gap-4 pt-12 pb-8 md:gap-5 md:pt-24 md:pb-12">
        <p className="bg-paper px-2.5 py-1 text-meta font-bold text-ink">{item.categoryName ?? 'Noticia'}</p>
        {/* Los titulares de noticia son largos: en el celular van en h2 y hasta 4 líneas, así la foto se ve. */}
        <h2 className="line-clamp-4 max-w-4xl font-display text-h2 leading-[0.95] font-extrabold text-balance uppercase [font-stretch:75%] md:line-clamp-3 md:text-h1">
          {/* El enlace cubre toda la diapositiva (`after:`), pero se lee solo con el titular. */}
          <Link
            href={`/noticias/${item.slug}`}
            className="after:absolute after:inset-0 after:content-[''] hover:underline hover:decoration-2 hover:underline-offset-4"
          >
            <ScoreText text={item.title} />
          </Link>
        </h2>
        {/* Indicación visible de que la diapositiva se abre; el enlace ya es el titular. */}
        <span
          aria-hidden="true"
          className={buttonVariants({ variant: 'primary', className: 'pointer-events-none' })}
        >
          Leer noticia
        </span>
      </div>
    </>
  )
}

export async function HeroSection() {
  await connection()
  const [site, latest] = await Promise.all([getSite(), getLatestNewsWithCover(HERO_NEWS)])
  const slides: HeroSlide[] = [
    { label: site?.shortName ?? 'Club', content: <ClubSlide site={site} /> },
    ...latest.map((item) => ({ label: item.title, content: <NewsSlide item={item} /> })),
  ]
  return <HeroCarousel slides={slides} className={HERO_HEIGHT} />
}

// ── 2. Centro de partidos ────────────────────────────────────────────────────────────────────────

/**
 * Reemplaza la tarjeta «Próximo partido» y «Últimos resultados»: pestañas por serie (`?serie=`) y tres
 * tarjetas sobre la foto de la cancha.
 */
export async function MatchCenterSection({ serie }: { serie: Promise<string | null> }) {
  await connection()
  const [site, center] = await Promise.all([getSite(), serie.then((slug) => getMatchCenter(slug))])
  if (!center) return null
  return <MatchCenter center={center} image={site?.hero.image ?? null} />
}

// ── 4. Noticias ──────────────────────────────────────────────────────────────────────────────────

const HOME_NEWS = 7

export async function NewsSection() {
  await connection()
  // Sin repetir las noticias que ya están en el carrusel de la portada (misma consulta, en caché).
  const [all, inHero] = await Promise.all([
    getHomeNews(HOME_NEWS + HERO_NEWS),
    getLatestNewsWithCover(HERO_NEWS),
  ])
  const shown = new Set(inHero.map((item) => item.id))
  const [featured, ...rest] = all.filter((item) => !shown.has(item.id)).slice(0, HOME_NEWS)
  if (!featured) return null
  return (
    <Band label="Noticias" tone="dark">
      <SectionHeader title="Noticias" href="/noticias" linkLabel="Todas las noticias" />
      {/* Con una sola noticia más, la columna de filas compactas quedaba casi vacía: van dos destacadas. */}
      {rest.length === 1 && rest[0] ? (
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <NewsCard news={featured} variant="featured" headingLevel="h3" />
          <NewsCard news={rest[0]} variant="featured" headingLevel="h3" />
        </div>
      ) : (
        <NewsRows featured={featured} rest={rest} />
      )}
    </Band>
  )
}

/** La destacada y, al lado, las demás en filas compactas. */
function NewsRows({ featured, rest }: { featured: NewsCardDTO; rest: NewsCardDTO[] }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-12">
      <NewsCard news={featured} variant="featured" headingLevel="h3" />
      {rest.length > 0 && (
        <ul className="grid content-start gap-6">
          {rest.map((item) => (
            <li key={item.id}>
              <NewsCard news={item} variant="compact" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── 6. Mini-tabla de la serie destacada ──────────────────────────────────────────────────────────

export async function StandingsSection() {
  await connection()
  const standings = await getFeaturedStandings()
  if (!standings) return null
  return (
    <Band label="Tabla de posiciones" tone="light">
      <div className="mx-auto max-w-3xl">
        <SectionHeader
          title={`Tabla de la serie ${standings.seriesName}`}
          href={`/partidos/posiciones?serie=${standings.seriesSlug}`}
          linkLabel="Tabla completa"
        />
        <StandingsTable standings={standings} compact />
      </div>
    </Band>
  )
}

// ── 7. Redes sociales ────────────────────────────────────────────────────────────────────────────

export async function SocialSection() {
  await connection()
  const [posts, site] = await Promise.all([socialFeed().latest(6), getSite()])
  if (posts.length === 0) return null
  return (
    <Band label="Redes sociales" tone="light">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
        <h2 className="text-h2 uppercase">En redes</h2>
        {site && <SocialFollowLinks links={site.socialLinks} />}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {posts.map((post) => (
          <li key={post.id}>
            <SocialPostCard post={post} />
          </li>
        ))}
      </ul>
    </Band>
  )
}

// ── 8. Auspiciadores ─────────────────────────────────────────────────────────────────────────────

export async function SponsorsSection() {
  await connection()
  const sponsors = await getActiveSponsors()
  if (sponsors.length === 0) return null
  return (
    <Band label="Auspiciadores" className="theme-light bg-neutral-100 py-10 md:py-14">
      <h2 className="mb-6 text-center font-display text-h3 font-extrabold uppercase [font-stretch:75%]">
        Nos apoyan
      </h2>
      <SponsorStrip sponsors={sponsors} tone="negro" />
      <p className="mt-10 text-center md:mt-12">
        <Link href="/auspiciadores" className={buttonVariants({ variant: 'outline' })}>
          ¿Quieres auspiciar al club?
        </Link>
      </p>
    </Band>
  )
}

/** Respaldo de una capa mientras llegan sus datos: reserva una altura parecida a la final. */
export function SectionSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('py-12 md:py-20', className)}>
      <div className="container-site grid gap-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-64" />
      </div>
    </div>
  )
}
