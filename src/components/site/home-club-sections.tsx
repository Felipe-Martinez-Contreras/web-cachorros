import { ArrowRight, Play } from 'lucide-react'
import Link from 'next/link'
import { connection } from 'next/server'
import { buttonVariants } from '@/components/ui/button'
import { isSectionHidden } from '@/config/secciones'
import { getAlbums, getVideos } from '@/features/gallery/queries'
import { groupHonours } from '@/features/history/lib/palmares'
import { getHonours } from '@/features/history/queries'
import { getSeriesCards } from '@/features/matches/public-queries'
import { getMembershipPlans } from '@/features/members/queries'
import { getSite } from '@/features/settings/queries'
import { cn } from '@/lib/cn'
import { formatClp, formatShortDate, fromIsoDate } from '@/lib/format'
import type { ImageDTO } from '@/lib/images/dto'
import { feePeriodLabels, seriesKindLabels } from '@/lib/labels'
import { isContentMarker } from '@/lib/markers'
import { ClubImage } from './club-image'
import { Band, SectionHeader } from './home-band'
import { Plate } from './plate'
import { Rail } from './rail'
import { ClubCrest } from './site-header'

// Franjas del club en la portada (fase 3b): socios, series, galería y palmarés. Cada una se oculta si no
// tiene datos: nunca muestra «no hay…».

// ── Hazte socio ──────────────────────────────────────────────────────────────────────────────────

/** Botón naranjo de la franja: el mismo con o sin precio. */
function JoinButton() {
  return (
    <Link
      href="/socios"
      className={buttonVariants({ variant: 'accent', size: 'lg', className: 'justify-self-start' })}
    >
      Hazte socio
    </Link>
  )
}

const MEMBERSHIP_TITLE = 'Tu cuota sostiene a todas las series'
const membershipTitleClass =
  'max-w-3xl font-display text-h1 leading-[0.95] font-extrabold text-balance uppercase [font-stretch:75%]'

/**
 * Franja blanca de socios: la oferta concreta sale de los planes vigentes de /socios (la cuota más baja y
 * los planes con su valor). Sin planes activos con precio, queda solo el título, una línea y el botón.
 * Con la sección oculta (`src/config/secciones.ts`) no se muestra.
 */
export async function MembershipSection() {
  await connection()
  if (isSectionHidden('socios')) return null
  const plans = (await getMembershipPlans()).filter((plan) => plan.feeClp > 0)
  if (plans.length === 0) {
    return (
      <Band label="Hazte socio" tone="light">
        {/* En escritorio, el texto y el botón a la derecha del título: la franja no queda con media vacía. */}
        <div className="grid items-end gap-5 md:grid-cols-[1.3fr_1fr] md:gap-12">
          <h2 className={membershipTitleClass}>{MEMBERSHIP_TITLE}</h2>
          <div className="grid justify-items-start gap-5 md:border-l-4 md:border-(--fg) md:pl-8">
            <p className="text-lg">
              Con ella salen los balones, las camisetas y los traslados de cada fin de semana.
            </p>
            <JoinButton />
          </div>
        </div>
      </Band>
    )
  }
  const cheapest = plans.reduce((min, plan) => (plan.feeClp < min.feeClp ? plan : min))
  // Los beneficios con marcador (`[COMPLETAR]`) no son una oferta: no se muestran.
  const benefits = [...new Set(plans.flatMap((plan) => plan.benefits))]
    .filter((benefit) => !isContentMarker(benefit))
    .slice(0, 3)
  return (
    <Band label="Hazte socio" tone="light">
      {/* En escritorio el título va arriba, a la altura del precio. */}
      <div className="grid items-start gap-8 md:grid-cols-[1.3fr_1fr] md:gap-12">
        <div className="grid gap-5">
          <h2 className={membershipTitleClass}>{MEMBERSHIP_TITLE}</h2>
          {benefits.length > 0 && (
            <ul className="grid gap-1.5">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex gap-2">
                  <ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0" />
                  {benefit}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid gap-5 border-t-4 border-(--fg) pt-5 md:border-t-0 md:border-l-4 md:pt-0 md:pl-8">
          <p className="grid">
            <span className="font-semibold">Desde</span>
            <span className="font-tight text-7xl leading-none font-black [font-stretch:62.5%] md:text-8xl">
              {formatClp(cheapest.feeClp)}
            </span>
            <span className="text-(--muted)">
              {feePeriodLabels[cheapest.feePeriod]}, {cheapest.name.toLowerCase()}
            </span>
          </p>
          {plans.length > 1 && (
            <ul className="grid gap-1 text-meta">
              {plans.map((plan) => (
                <li key={plan.id} className="flex justify-between gap-4 border-b border-(--border) py-1.5">
                  <span>{plan.name}</span>
                  <span className="font-semibold whitespace-nowrap">
                    {formatClp(plan.feeClp)} {feePeriodLabels[plan.feePeriod]}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <JoinButton />
        </div>
      </div>
    </Band>
  )
}

// ── Nuestras series ──────────────────────────────────────────────────────────────────────────────

/**
 * Una ficha por serie activa, enlazada a su plantel. Las series no tienen foto propia: cada ficha es una
 * placa negra con el nombre, como las del marcador.
 * [DECIDIR: foto por serie en la portada. Default: placa negra con el nombre (las series no tienen campo de foto)]
 */
export async function SeriesSection() {
  await connection()
  const [series, site] = await Promise.all([getSeriesCards(), getSite()])
  if (series.length === 0) return null
  return (
    <Band label="Nuestras series" tone="dark">
      <SectionHeader title="Nuestras series" />
      <Rail
        label="Series del club"
        listClassName="md:grid md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] md:gap-4 md:overflow-visible md:pb-0"
      >
        {series.map((item) => (
          <li key={item.slug} className="w-[42%] shrink-0 snap-start sm:w-[30%] md:w-auto">
            <Link
              href={`/plantel/${item.slug}`}
              className="group relative grid aspect-[3/4] content-between bg-ink p-3 md:p-4 shadow-[inset_0_0_0_1px_var(--color-neutral-700)] transition-shadow duration-200 hover:shadow-[inset_0_0_0_2px_var(--color-paper)]"
            >
              {/* Sin foto de la serie: la categoría bien visible y el escudo del club, para que la ficha
                  no parezca una caja vacía. */}
              <span className="flex items-start justify-between gap-2">
                <span className="bg-paper px-2 py-0.5 text-meta font-bold text-ink">
                  {seriesKindLabels[item.kind]}
                </span>
                {site && (
                  <span aria-hidden="true">
                    <ClubCrest site={site} className="size-9 md:size-10" />
                  </span>
                )}
              </span>
              <span className="grid gap-2">
                <span className="font-tight text-3xl leading-[0.9] font-black text-balance text-paper uppercase [font-stretch:62.5%] sm:text-4xl xl:text-[2.5rem]">
                  {item.name}
                </span>
                <span className="flex items-center gap-1 text-meta font-semibold">
                  Plantel
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-1 motion-reduce:transition-none"
                  />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </Rail>
    </Band>
  )
}

// ── Galería ──────────────────────────────────────────────────────────────────────────────────────

type GalleryItem = {
  id: string
  kind: 'album' | 'video'
  title: string
  date: string | null
  image: ImageDTO
  href: string
}

const GALLERY_LIMIT = 10

/**
 * Carrusel de los últimos álbumes y videos (los que tienen foto), sin avance automático. En escritorio,
 * con flechas y barra de progreso; en el celular se desliza con el dedo.
 */
export async function GallerySection() {
  await connection()
  const [albums, videos] = await Promise.all([getAlbums(), getVideos()])
  const items: GalleryItem[] = [
    ...albums.flatMap((album) =>
      album.cover
        ? [
            {
              id: album.id,
              kind: 'album' as const,
              title: album.title,
              date: album.takenOn,
              image: album.cover,
              href: `/galeria/${album.slug}`,
            },
          ]
        : [],
    ),
    ...videos.flatMap((video) =>
      video.thumbnail
        ? [
            {
              id: video.id,
              kind: 'video' as const,
              title: video.title,
              date: video.publishedOn,
              image: video.thumbnail,
              href: `/galeria?vista=videos#video-${video.id}`,
            },
          ]
        : [],
    ),
  ]
    // Del más reciente al más antiguo; sin fecha, al final.
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, GALLERY_LIMIT)
  if (items.length === 0) return null
  return (
    <Band label="Galería" tone="light">
      <SectionHeader title="Galería" />
      <Rail label="Últimos álbumes y videos" controls>
        {items.map((item) => (
          <li key={item.id} className="w-[78%] shrink-0 snap-start sm:w-[45%] md:w-[31%] lg:w-[23.5%]">
            <Link href={item.href} className="group grid gap-3">
              <span className="relative block aspect-[4/3] overflow-hidden bg-(--surface)">
                <ClubImage
                  image={item.image}
                  alt=""
                  sizes="(min-width: 1024px) 24vw, (min-width: 768px) 31vw, 78vw"
                  className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                />
                {item.kind === 'video' && (
                  <span className="absolute bottom-0 left-0 flex items-center gap-1.5 bg-ink px-2.5 py-1 text-meta font-bold text-paper">
                    <Play aria-hidden="true" className="size-3.5 fill-current" />
                    Video
                  </span>
                )}
              </span>
              <span className="grid gap-1">
                <span className="leading-snug font-bold group-hover:underline group-hover:underline-offset-4">
                  {item.title}
                </span>
                {item.date && (
                  <time dateTime={item.date} className="text-meta text-(--muted)">
                    {formatShortDate(fromIsoDate(item.date))}
                  </time>
                )}
              </span>
            </Link>
          </li>
        ))}
      </Rail>
      <p className="mt-8">
        <Link href="/galeria" className={buttonVariants({ variant: 'primary' })}>
          Ver galería
        </Link>
      </p>
    </Band>
  )
}

// ── Palmarés ─────────────────────────────────────────────────────────────────────────────────────

/** Los títulos de /historia/titulos con el total de cada competición en placas. Sin títulos, no aparece. */
export async function HonoursSection() {
  await connection()
  const groups = groupHonours(await getHonours())
  if (groups.length === 0) return null
  return (
    <Band label="Palmarés" tone="dark">
      <SectionHeader title="Palmarés" />
      <ul className={cn('grid gap-x-8 gap-y-6', groups.length > 1 && 'md:grid-cols-2 lg:grid-cols-3')}>
        {groups.map((group) => (
          <li key={group.competition} className="flex items-center gap-4 border-t border-(--border) pt-6">
            {/* La placa sola («1») parecía un error: la línea de abajo dice qué cuenta. */}
            <span aria-hidden="true">
              <Plate value={String(group.count)} size="card" />
            </span>
            <span className="grid gap-1">
              <span className="font-display text-2xl leading-tight font-extrabold [font-stretch:75%]">
                {group.competition}
              </span>
              <span className="text-meta text-(--muted)">
                {group.count} {group.count === 1 ? 'título' : 'títulos'}
                {group.years.length > 0 && ` · ${group.years.join(', ')}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-10">
        <Link href="/historia" className={buttonVariants({ variant: 'primary' })}>
          Nuestra historia
        </Link>
      </p>
    </Band>
  )
}
