import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ActionButton } from '@/components/admin/action-button'
import { DeleteSection } from '@/components/admin/delete-section'
import { PageHeader } from '@/components/admin/resource-list'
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
import { matchAficheCard, matchFotoCard } from '@/features/share/admin-queries'
import { PosterSection } from '@/features/share/components/poster-section'
import { requirePanelUser } from '@/lib/auth/session'
import { isUuid } from '@/lib/form-schemas'
import { formatLongDateTime } from '@/lib/format'
import { matchStatusLabels } from '@/lib/labels'

export const metadata: Metadata = { title: 'Editar partido' }

/**
 * Ficha del partido: un solo botón principal («Resultado rápido»), la tarjeta que corresponde al momento
 * (el afiche antes del partido, el resultado final después) y, plegados, los datos y el estado. La consola en
 * vivo y la carga con nómina y eventos siguen existiendo en sus direcciones, pero no se ofrecen aquí.
 */
export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePanelUser('matches:write')
  const { id } = await params
  const match = isUuid(id) ? await getMatchAdmin(id) : null
  if (!match) notFound()
  const finished = match.status === 'finalizado'
  const [options, card] = await Promise.all([
    matchFormOptions(),
    finished ? matchFotoCard(match.id) : matchAficheCard(match.id),
  ])
  const { date, time } = toSantiagoWallTime(match.kickoffAt)
  const customLabel =
    match.roundLabel && match.roundLabel !== `Fecha ${match.roundNumber}` ? match.roundLabel : ''
  // Entre dos rivales no hay «Resultado rápido» (solo se carga el marcador final, en la carga completa).
  const resultHref =
    match.clubSide === 'ninguno'
      ? `/admin/partidos/${match.id}/resultado`
      : `/admin/partidos/${match.id}/resultado-rapido`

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
            <Link href={resultHref} className={buttonVariants({ variant: 'primary', size: 'lg' })}>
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
    </>
  )
}

/** Bloque plegado (cerrado al abrir la ficha): funciona sin JavaScript. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-md border border-neutral-200 px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center text-lg font-bold">{title}</summary>
      <div className="grid gap-8 pt-3 pb-5">{children}</div>
    </details>
  )
}
