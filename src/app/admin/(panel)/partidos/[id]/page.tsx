import { ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ActionButton } from '@/components/admin/action-button'
import { DeleteSection } from '@/components/admin/delete-section'
import { PageHeader } from '@/components/admin/resource-list'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { publicarAlbum } from '@/features/gallery/actions'
import { getMatchAlbumAdmin } from '@/features/gallery/admin-queries'
import {
  abrirAlbumDelPartido,
  actualizarPartido,
  anularResultado,
  cambiarEstadoPartido,
  eliminarPartido,
} from '@/features/matches/actions'
import { matchFormOptions } from '@/features/matches/admin-options'
import { getMatchAdmin } from '@/features/matches/admin-queries'
import { MatchForm, MatchStatusForm } from '@/features/matches/components/admin-forms'
import { matchResultHref } from '@/features/matches/lib/result-href'
import { toSantiagoWallTime } from '@/features/matches/lib/schedule'
import { matchAficheCard, matchFotoCard } from '@/features/share/admin-queries'
import { PosterSection } from '@/features/share/components/poster-section'
import { requirePanelUser } from '@/lib/auth/session'
import { isUuid } from '@/lib/form-schemas'
import { formatLongDateTime } from '@/lib/format'
import { matchStatusLabels } from '@/lib/labels'
import { can } from '@/lib/permissions'

export const metadata: Metadata = { title: 'Editar partido' }

/**
 * Ficha del partido: un solo botón principal («Resultado rápido»), la tarjeta que corresponde al momento
 * (el afiche antes del partido, el resultado final después) y, plegados, los datos y el estado. La consola en
 * vivo y la carga con nómina y eventos siguen existiendo en sus direcciones, pero no se ofrecen aquí.
 */
export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePanelUser('matches:write')
  const { id } = await params
  const match = isUuid(id) ? await getMatchAdmin(id) : null
  if (!match) notFound()
  const finished = match.status === 'finalizado'
  const photos = finished && can(user, 'gallery:write')
  const [options, card, album] = await Promise.all([
    matchFormOptions(),
    finished ? matchFotoCard(match.id) : matchAficheCard(match.id),
    photos ? getMatchAlbumAdmin(match.id) : null,
  ])
  const { date, time } = toSantiagoWallTime(match.kickoffAt)
  const customLabel =
    match.roundLabel && match.roundLabel !== `Fecha ${match.roundNumber}` ? match.roundLabel : ''

  return (
    // Un solo ancho para el encabezado y el contenido: el botón principal queda junto al título (pulido, PR 8).
    <div className="max-w-3xl">
      <PageHeader
        title={`${match.homeName} vs ${match.awayName}`}
        description={
          <>
            {match.seriesName} ·{' '}
            {/* La hora no se parte («11:00» / «h») y, en el celular, el estado va en su propia línea. */}
            <span className="whitespace-nowrap">{formatLongDateTime(match.kickoffAt)}</span>{' '}
            <span className="mt-1 block sm:mt-0 sm:ml-1 sm:inline">
              <Badge className="align-middle">{matchStatusLabels[match.status]}</Badge>
            </span>
          </>
        }
        back={{ href: '/admin/partidos', label: 'Partidos' }}
        action={
          match.status !== 'cancelado' && (
            <Link
              href={matchResultHref(match)}
              className={buttonVariants({ variant: 'primary', size: 'lg' })}
            >
              {finished ? 'Corregir resultado' : 'Resultado rápido'}
            </Link>
          )
        }
      />

      {card && (
        <PosterSection
          card={card}
          heading={finished ? 'Tarjeta resultado final' : 'Afiche próximo partido'}
        />
      )}

      {photos && <MatchAlbumSection matchId={match.id} album={album} />}

      <div className="grid max-w-2xl gap-3">
        <Fold title="Editar datos del partido">
          <MatchForm
            action={actualizarPartido.bind(null, match.id)}
            options={options}
            defaults={{
              seriesId: match.seriesId,
              competitionId: match.competitionId,
              homeTeamId: match.homeTeamId,
              awayTeamId: match.awayTeamId,
              date,
              time,
              venueId: match.venueId ?? '',
              roundNumber: match.roundNumber ?? '',
              roundLabel: customLabel,
              notes: match.notes ?? '',
            }}
          />
        </Fold>

        <Fold title="Estado, anular y eliminar">
          {!finished && (
            <section aria-labelledby="estado-titulo" className="grid gap-3">
              <h2 id="estado-titulo" className="text-lg font-bold">
                Postergar, suspender o cancelar
              </h2>
              <p className="text-neutral-600">
                El sitio lo avisa con el motivo. Cuando haya nueva fecha, vuelve a dejarlo «Programado».
              </p>
              <MatchStatusForm
                action={cambiarEstadoPartido.bind(null, match.id)}
                defaults={{ status: 'postergado', date: '', time: '', notes: '' }}
              />
            </section>
          )}

          {finished && !match.hasEvents && (
            <section aria-labelledby="anular-titulo" className="grid gap-2">
              <h2 id="anular-titulo" className="text-lg font-bold">
                Anular resultado
              </h2>
              <p className="text-neutral-600">
                El partido vuelve a «Programado», sin marcador. La foto se queda en el álbum.
              </p>
              <div>
                <ActionButton
                  action={anularResultado.bind(null, match.id)}
                  variant="danger"
                  successMessage="Resultado anulado. El partido quedó programado."
                  confirm={{
                    title: '¿Anular el resultado de este partido?',
                    description: `Se borra el ${match.homeScore}–${match.awayScore} y el partido deja de salir como finalizado en el sitio.`,
                    confirmLabel: 'Sí, anular',
                  }}
                >
                  Anular resultado
                </ActionButton>
              </div>
            </section>
          )}

          <DeleteSection
            what="este partido"
            description="Solo un partido sin resultado (por ejemplo, uno creado por error). Si no se va a jugar, cancélalo. Su álbum no se borra."
            action={eliminarPartido.bind(null, match.id)}
            redirectTo="/admin/partidos"
            buttonLabel="Eliminar partido"
            successMessage="Partido eliminado."
            className="mt-0"
          />
        </Fold>
      </div>
    </div>
  )
}

type MatchAlbum = Awaited<ReturnType<typeof getMatchAlbumAdmin>>

/**
 * Después del partido: «Subir fotos al álbum» abre el álbum del partido (o lo crea en borrador) con la subida
 * a la vista, y «Publicar álbum» lo publica con un toque. Las fotos con menores no cuentan para publicar.
 */
function MatchAlbumSection({ matchId, album }: { matchId: string; album: MatchAlbum }) {
  const upload = 'Subir fotos al álbum'
  const photoText = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`)
  return (
    <section aria-labelledby="album-titulo" className="mb-8 grid max-w-2xl gap-3">
      <h2 id="album-titulo" className="text-lg font-bold">
        Fotos del partido
      </h2>
      <p className="text-neutral-600">
        {!album && 'Todavía no tiene álbum: se crea en borrador al subir las primeras fotos.'}
        {album &&
          !album.isPublished &&
          `Álbum en borrador, con ${photoText(album.photos)}. Todavía no sale en el sitio.`}
        {album?.isPublished && (
          <>
            Álbum publicado, con {photoText(album.publicPhotos)} en el sitio:{' '}
            <Link href={`/galeria/${album.slug}`} className="underline">
              /galeria/{album.slug}
            </Link>
          </>
        )}
        {album && album.photos > album.publicPhotos && (
          <> {photoText(album.photos - album.publicPhotos)} con menores no se publica.</>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {album ? (
          <Link
            href={`/admin/galeria/${album.id}?subir=1#subir`}
            className={buttonVariants({ variant: 'dark', size: 'lg' })}
          >
            {upload}
          </Link>
        ) : (
          <ActionButton
            action={abrirAlbumDelPartido.bind(null, matchId)}
            variant="dark"
            redirectTo="/admin/galeria/{id}?subir=1#subir"
          >
            {upload}
          </ActionButton>
        )}
        {album && !album.isPublished && album.publicPhotos > 0 && (
          <ActionButton action={publicarAlbum.bind(null, album.id, true)} successMessage="Álbum publicado.">
            Publicar álbum
          </ActionButton>
        )}
      </div>
    </section>
  )
}

/** Bloque plegado (cerrado al abrir la ficha): funciona sin JavaScript. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-md border border-neutral-200 px-4 py-1">
      {/* Chevron propio que gira al abrir (150 ms); el contenido aparece sin animar el alto. */}
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-lg font-bold [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
        />
        {title}
      </summary>
      <div className="grid gap-8 pt-3 pb-5">{children}</div>
    </details>
  )
}
