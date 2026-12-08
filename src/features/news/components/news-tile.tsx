import Link from 'next/link'
import { ClubImage } from '@/components/site/club-image'
import { cn } from '@/lib/cn'
import { formatDottedDate, formatShortDate } from '@/lib/format'
import { newsTypeLabels } from '@/lib/labels'
import type { NewsCardDTO } from '../dto'

/**
 * Tarjeta de noticia de la portada al estilo bvb.de (docs/diseno/maqueta-portada): recuadro gris (#232323)
 * con margen interno, la foto, la categoría en naranjo a la izquierda y la fecha a la derecha, y el título
 * grueso. Toda la tarjeta es clicable, con un único enlace (el título) para el teclado.
 */
export function NewsTile({ news, className }: { news: NewsCardDTO; className?: string }) {
  const category = news.type === 'comunicado' ? newsTypeLabels.comunicado : news.categoryName
  return (
    <article className={cn('news-tile press-card group relative grid content-start', className)}>
      <div className="aspect-[4/3] overflow-hidden bg-neutral-800">
        {news.cover && (
          <ClubImage
            image={news.cover}
            alt=""
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 90vw, calc(100vw - 64px)"
            className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        )}
      </div>
      <p className="mt-4 mb-2 flex items-baseline justify-between gap-3 text-sm md:mt-5 md:text-[0.9375rem]">
        {/* Sin categoría queda la fecha sola, a la derecha. */}
        <span className="font-extrabold tracking-[0.04em] text-accent uppercase">{category}</span>
        <time dateTime={news.publishedAt} className="shrink-0 text-paper/85">
          <span aria-hidden="true">{formatDottedDate(news.publishedAt)}</span>
          <span className="sr-only">{formatShortDate(news.publishedAt)}</span>
        </time>
      </p>
      <h3 className="news-tile-title">
        <Link
          href={`/noticias/${news.slug}`}
          className="after:absolute after:inset-0 hover:underline hover:decoration-2 hover:underline-offset-4"
        >
          {news.title}
        </Link>
      </h3>
    </article>
  )
}
