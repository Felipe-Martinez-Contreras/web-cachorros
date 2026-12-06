import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ActionButton } from '@/components/admin/action-button'
import { DeleteSection } from '@/components/admin/delete-section'
import { PageHeader, ResourceList } from '@/components/admin/resource-list'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import {
  actualizarPartido,
  anularResultado,
  cambiarEstadoPartido,
  eliminarPartido,
} from '@/features/matches/actions'
import { matchFormOptions } from '@/features/matches/admin-options'
import { getMatchAdmin } from '@/features/matches/admin-queries'
import { MatchForm, MatchStatusForm } from '@/features/matches/components/admin-forms'
import { toSantiagoWallTime } from '@/features/matches/lib/schedule'
import { matchAficheCard, matchFotoCard, matchShareCards } from '@/features/share/admin-queries'
import { PosterSection } from '@/features/share/components/poster-section'
import { ShareCards } from '@/features/share/components/share-cards'
import { matchFacebookState } from '@/features/social-publishing/admin-queries'
import { PublicationRow } from '@/features/social-publishing/components/publication-row'
import { requirePanelUser } from '@/lib/auth/session'
import { isUuid } from '@/lib/form-schemas'
import { formatLongDateTime } from '@/lib/format'
import { matchStatusLabels, publicationKindLabels } from '@/lib/labels'

export const metadata: Metadata = { title: 'Editar partido' }

export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePanelUser('matches:write')
  const { id } = await params
  const [match, options, cards, facebook, afiche, foto] = await Promise.all([
    isUuid(id) ? getMatchAdmin(id) : null,
    matchFormOptions(),
    isUuid(id) ? matchShareCards(id) : [],
    isUuid(id) ? matchFacebookState(id) : null,
    isUuid(id) ? matchAficheCard(id) : null,
    isUuid(id) ? matchFotoCard(id) : null,
  ])
  if (!match) notFound()
  const { date, time } = toSantiagoWallTime(match.kickoffAt)
  const finished = match.status === 'finalizado'
  const customLabel =
    match.roundLabel && match.roundLabel !== `Fecha ${match.roundNumber}` ? match.roundLabel : ''

  return (
    <>
      <PageHeader
        title={`${match.homeName} vs ${match.awayName}`}
        description={
          <>
            {match.seriesName} · {formatLongDateTime(match.kickoffAt)}{' '}
            <Badge className="ml-1 align-middle">{matchStatusLabels[match.status]}</Badge>
          </>
        }
        back={{ href: '/admin/partidos', label: 'Partidos' }}
        action={
          match.status !== 'cancelado' && (
            <div className="flex flex-wrap gap-2">
              {!finished && match.clubSide !== 'ninguno' && (
                <Link
                  href={`/admin/partidos/${match.id}/en-vivo`}
                  className={buttonVariants({ variant: 'primary', size: 'lg' })}
                >
                  {match.status === 'en_vivo' ? 'Volver a la consola' : 'Iniciar en vivo'}
                </Link>
              )}
              <Link
                href={`/admin/partidos/${match.id}/resultado-rapido`}
                className={buttonVariants({ variant: 'dark', size: 'lg' })}
              >
                Resultado rápido
              </Link>
              <Link
                href={`/admin/partidos/${match.id}/resultado`}
                className={buttonVariants({ variant: 'outline', size: 'lg' })}
              >
                {finished ? 'Corregir resultado' : 'Cargar resultado'}
              </Link>
            </div>
          )
        }
      />

      {foto && (
        <PosterSection
          card={foto}
          heading="Tarjeta resultado final"
          description="Para historias (9:16). Marcador, penales, serie, fase, cancha, foto y auspiciadores salen del partido. Sin foto (o con una marcada con menores), sale la versión sin foto."
        />
      )}
      {afiche && (
        <PosterSection
          card={afiche}
          heading="Afiche próximo partido"
          description="Fase, serie, rival, día, hora, cancha y auspiciadores salen del partido: si cambias algo, el afiche se actualiza solo."
        />
      )}

      {cards.length > 0 && (
        <section aria-labelledby="tarjetas" className="mb-10 grid gap-3">
          <h2 id="tarjetas" className="scroll-mt-20 text-lg font-bold">
            Tarjetas para redes
          </h2>
          <p className="text-neutral-600">
            Se actualizan solas con cada gol o cambio del partido. Descárgalas o compártelas directo desde el
            celular.
          </p>
          <ShareCards cards={cards} />
        </section>
      )}

      {facebook?.kind && (
        <section aria-labelledby="facebook" className="mb-10 grid gap-3">
          <h2 id="facebook" className="scroll-mt-20 text-lg font-bold">
            Facebook
          </h2>
          {facebook.publication && facebook.publication.status !== 'descartado' ? (
            <>
              <ResourceList label="Publicación en Facebook">
                <PublicationRow publication={facebook.publication} />
              </ResourceList>
              {facebook.publication.status === 'programada' && (
                <div>
                  <Link
                    href={`/admin/partidos/${match.id}/facebook`}
                    className={buttonVariants({ variant: 'outline', size: 'lg' })}
                  >
                    Cambiar o cancelar
                  </Link>
                </div>
              )}
            </>
          ) : facebook.blockedReason && !facebook.canSchedule ? (
            <p className="text-neutral-600">{facebook.blockedReason}</p>
          ) : (
            <>
              <p className="text-neutral-600">
                {facebook.publication?.status === 'descartado' &&
                  `${facebook.publication.lastError ?? 'La publicación anterior se descartó.'} `}
                Sube la tarjeta «{publicationKindLabels[facebook.kind]}» a la página del club, ahora o a la
                hora que elijas. Antes ves la imagen y puedes cambiar el texto.
              </p>
              <div>
                <Link
                  href={`/admin/partidos/${match.id}/facebook`}
                  className={buttonVariants({ variant: 'outline', size: 'lg' })}
                >
                  Publicar o programar en Facebook
                </Link>
              </div>
            </>
          )}
        </section>
      )}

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

      {!finished && (
        <section
          aria-labelledby="estado-titulo"
          className="mt-10 grid max-w-2xl gap-3 border-t border-neutral-200 pt-6"
        >
          <h2 id="estado-titulo" className="text-lg font-bold">
            Postergar, suspender o cancelar
          </h2>
          <p className="text-neutral-600">
            El partido no se borra: cambia de estado y el sitio lo avisa con el motivo. Cuando haya nueva
            fecha, vuelve a dejarlo «Programado» con su día y hora.
          </p>
          <MatchStatusForm
            action={cambiarEstadoPartido.bind(null, match.id)}
            defaults={{ status: 'postergado', date: '', time: '', notes: '' }}
          />
        </section>
      )}

      {finished && !match.hasEvents && (
        <section
          aria-labelledby="anular-titulo"
          className="mt-10 grid max-w-2xl gap-2 border-t border-neutral-200 pt-6"
        >
          <h2 id="anular-titulo" className="text-lg font-bold">
            Anular resultado
          </h2>
          <p className="text-neutral-600">
            Borra el marcador, los penales y la forma de definición, y el partido vuelve a «Programado» (por
            ejemplo, para corregirlo o eliminar uno de prueba). La foto se queda en el álbum. Queda registrado
            en la actividad.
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
        description="Solo se puede eliminar un partido sin resultado cargado (por ejemplo, uno creado por error); si tiene uno sin goles registrados, anúlalo primero. Si no se va a jugar, cancélalo. Su álbum no se borra: queda sin publicar."
        action={eliminarPartido.bind(null, match.id)}
        redirectTo="/admin/partidos"
        buttonLabel="Eliminar partido"
        successMessage="Partido eliminado."
      />
    </>
  )
}
