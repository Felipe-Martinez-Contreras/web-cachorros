import Link from 'next/link'
import type { ReactNode } from 'react'
import { ClubImage } from '@/components/site/club-image'
import { RichText } from '@/components/site/rich-text'
import { ScoreText } from '@/components/site/score-text'
import { Badge } from '@/components/ui/badge'
import { Scoreboard } from '@/features/matches/components/scoreboard'
import { formatLongDate } from '@/lib/format'
import { newsTypeLabels } from '@/lib/labels'
import type { NewsDetailDTO } from '../dto'

export type NewsArticleData = Pick<
  NewsDetailDTO,
  'title' | 'type' | 'categoryName' | 'cover' | 'body' | 'bodyImages' | 'match'
> & {
  /** `null` en la vista previa de una noticia que todavía no se publica. */
  publishedAt: string | null
}

/**
 * Cuerpo de una noticia: encabezado oscuro (con el marcador si es una crónica), foto principal y texto.
 * Lo usan la página pública y la vista previa del panel, para que se vean igual.
 */
export function NewsArticle({
  news,
  breadcrumbs,
  children,
}: {
  news: NewsArticleData
  breadcrumbs?: ReactNode
  /** Lo que va después del texto: series, compartir y noticias relacionadas. */
  children?: ReactNode
}) {
  const showScore = news.type === 'cronica' && news.match !== null
  return (
    <article>
      <header className="theme-dark">
        {/* Misma columna que el cuerpo: el titular y el texto comparten el borde izquierdo. Los titulares de
            noticia son largos (100 letras): van en el tamaño h2, no en el del h1 de una sección. */}
        <div className="container-site grid max-w-2xl grid-cols-1 gap-3 pt-4 pb-6 md:pb-8">
          {breadcrumbs}
          <h1 className="text-h2">
            <ScoreText text={news.title} />
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-meta text-(--muted)">
            {news.type === 'comunicado' ? (
              <Badge variant="accent">{newsTypeLabels.comunicado}</Badge>
            ) : (
              <span className="font-semibold text-(--fg)">
                {news.categoryName ?? newsTypeLabels[news.type]}
              </span>
            )}
            {news.publishedAt ? (
              <time dateTime={news.publishedAt}>{formatLongDate(news.publishedAt)}</time>
            ) : (
              <span>Sin publicar</span>
            )}
          </p>
          {showScore && news.match && (
            <div className="mt-4 grid max-w-xl gap-2 justify-self-center">
              <Scoreboard match={news.match} size="lg" />
              <p className="text-center text-meta">
                <Link href={`/partidos/${news.match.slug}`} className="underline underline-offset-4">
                  Ver el detalle del partido
                </Link>
              </p>
            </div>
          )}
        </div>
      </header>

      {/* La foto, más ancha que el texto (hasta 896 px): bajo un titular grande ya no se ve chica. El texto
          sigue en su columna de lectura. */}
      {news.cover && (
        <figure className="container-site grid max-w-4xl gap-2 pb-8">
          <ClubImage
            image={news.cover}
            sizes="(min-width: 960px) 896px, 100vw"
            priority
            className="aspect-[16/9] w-full rounded-lg object-cover"
          />
          {news.cover.credit && (
            <figcaption className="text-meta text-(--muted)">Foto: {news.cover.credit}</figcaption>
          )}
        </figure>
      )}

      <div className="container-site grid max-w-2xl grid-cols-1 gap-8 pb-8 md:pb-12">
        <RichText doc={news.body} images={news.bodyImages} />
        {!showScore && news.match && (
          <p>
            <Link href={`/partidos/${news.match.slug}`} className="font-semibold text-(--link) underline">
              Partido relacionado: {news.match.home.shortName} vs {news.match.away.shortName},{' '}
              {news.match.seriesName}
            </Link>
          </p>
        )}
        {children}
      </div>
    </article>
  )
}
