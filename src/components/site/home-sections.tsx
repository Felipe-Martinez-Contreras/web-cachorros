import Link from 'next/link'
import { connection } from 'next/server'
import type { ReactNode } from 'react'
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
import { SlantTag } from './slant-tag'

// Capas de la portada (especificación 5.3). Cada una resuelve sus datos en runtime (`connection()`), dentro
// de su propio <Suspense>, y consume consultas cacheadas por tags. Una capa sin contenido no se renderiza.

// ── 1. Portada: la foto del club y las últimas noticias ─────────────────────────────────────────────

/** Noticias del carrusel de la portada, después de la diapositiva del club. */
const HERO_NEWS = 2

/**
 * `sizes` de una foto de la portada. La foto va en un marco con margen lateral (`.hero-frame`); en el
 * celular el marco es casi vertical y `object-cover` recorta los lados de una foto horizontal, así que el
 * ancho que se necesita sale del alto (62 % de la pantalla). Con `100vw` el navegador elegía una variante
 * 2,6 veces más chica de lo necesario y la foto se veía borrosa. En escritorio llega a 2560 px.
 */
function coverSizes(image: ImageDTO): string {
  const ratio = image.width / image.height
  const mobile = ratio > 0.6 ? `${Math.round(ratio * 62)}vh` : 'calc(100vw - 24px)'
  return `(max-width: 767px) ${mobile}, (max-width: 1023px) calc(100vw - 48px), calc(100vw - 88px)`
}

/**
 * Pie de la diapositiva al estilo bvb.de: abajo a la izquierda, la etiqueta inclinada naranja y, debajo, el
 * título en una caja negra.
 */
function HeroCaption({ tag, children }: { tag: string; children: ReactNode }) {
  return (
    <div className="hero-caption">
      <SlantTag>{tag}</SlantTag>
      <div className="hero-caption-box">{children}</div>
    </div>
  )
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
          <source media="(max-width: 767px)" srcSet={mobile.srcSet} sizes="calc(100vw - 24px)" />
          <ClubImage
            image={image}
            sizes={coverSizes(image)}
            priority
            className="absolute inset-0 -z-20 size-full object-cover"
          />
        </picture>
      )}
      <HeroCaption tag={site ? `Desde ${site.foundedYear}` : 'El club'}>
        <h1 className="hero-title">{hero?.title ?? site?.shortName}</h1>
        {hero?.subtitle && <p className="mt-2 max-w-xl text-paper/90 md:text-lg">{hero.subtitle}</p>}
        {/* «Conoce al club» y no el botón de Configuración: el encabezado ya tiene «Hazte socio». */}
        <Link href="/historia" className={buttonVariants({ variant: 'primary', className: 'mt-4' })}>
          Conoce al club
        </Link>
      </HeroCaption>
    </>
  )
}

/** Noticia en la portada: su foto, la etiqueta inclinada con la categoría y el titular, todo enlazado. */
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
      <HeroCaption tag={item.categoryName ?? 'Noticia'}>
        <h2 className="hero-title">
          {/* El enlace cubre toda la diapositiva (`after:`), pero se lee solo con el titular. */}
          <Link
            href={`/noticias/${item.slug}`}
            className="after:absolute after:inset-0 after:content-[''] hover:underline hover:decoration-2 hover:underline-offset-4"
          >
            {item.title}
          </Link>
        </h2>
      </HeroCaption>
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
  return <HeroCarousel slides={slides} />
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
        <h2 className="text-section">En redes</h2>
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
