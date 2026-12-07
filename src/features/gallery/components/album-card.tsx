import { Images } from 'lucide-react'
import Link from 'next/link'
import { ClubImage } from '@/components/site/club-image'
import { formatShortDate, fromIsoDate } from '@/lib/format'
import type { AlbumCardDTO } from '../dto'

/**
 * Tarjeta de un álbum: portada, nombre, fecha y cantidad de fotos (6.5). Dentro de una sección con su propio
 * título (la página de un partido), el nombre va como `h3`.
 */
export function AlbumCard({ album, headingLevel = 2 }: { album: AlbumCardDTO; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <article className="press-card group relative grid content-start gap-2">
      <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-lg bg-(--surface)">
        {album.cover ? (
          <ClubImage
            image={album.cover}
            alt=""
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <Images aria-hidden="true" className="size-12 text-(--muted)" />
        )}
      </div>
      <Heading className="text-lg leading-snug font-bold">
        <Link
          href={`/galeria/${album.slug}`}
          className="after:absolute after:inset-0 hover:underline hover:underline-offset-4"
        >
          {album.title}
        </Link>
      </Heading>
      <p className="flex flex-wrap gap-x-3 text-meta text-(--muted)">
        {album.takenOn && <time dateTime={album.takenOn}>{formatShortDate(fromIsoDate(album.takenOn))}</time>}
        <span>{album.photoCount === 1 ? '1 foto' : `${album.photoCount} fotos`}</span>
      </p>
    </article>
  )
}
