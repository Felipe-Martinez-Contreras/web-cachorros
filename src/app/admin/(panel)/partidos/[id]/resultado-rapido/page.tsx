import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/admin/resource-list'
import { Alert } from '@/components/ui/feedback'
import { guardarResultadoRapido } from '@/features/matches/actions'
import { getQuickResult } from '@/features/matches/admin-queries'
import { QuickResultForm } from '@/features/matches/components/quick-result-form'
import { matchFotoCard } from '@/features/share/admin-queries'
import { PosterSection } from '@/features/share/components/poster-section'
import { requirePanelUser } from '@/lib/auth/session'
import { isUuid } from '@/lib/form-schemas'
import { formatLongDateTime } from '@/lib/format'

export const metadata: Metadata = { title: 'Resultado rápido' }

const asText = (value: number | null) => (value === null ? '' : String(value))

/**
 * «Resultado rápido» (vía rápida del plan de jornadas, §11): el marcador, los penales y la foto de la tarjeta
 * en una sola pantalla, sin nómina ni goles. La nómina y los eventos siguen en «Cargar resultado».
 */
export default async function QuickResultPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePanelUser('matches:write')
  const { id } = await params
  const [data, card] = isUuid(id) ? await Promise.all([getQuickResult(id), matchFotoCard(id)]) : [null, null]
  if (!data) notFound()
  const { match, photo, lastCredit } = data
  const started = match.status === 'finalizado'

  return (
    <>
      <PageHeader
        title="Resultado rápido"
        description={
          <>
            {match.homeShortName} vs {match.awayShortName} · {match.seriesName}
            {match.roundLabel && ` · ${match.roundLabel}`} · {formatLongDateTime(match.kickoffAt)}
          </>
        }
        back={{ href: `/admin/partidos/${match.id}`, label: 'Datos del partido' }}
      />
      {match.status === 'cancelado' ? (
        <Alert title="Este partido está cancelado">
          Para cargarle un resultado, primero vuelve a programarlo desde los datos del partido.
        </Alert>
      ) : (
        <QuickResultForm
          action={guardarResultadoRapido.bind(null, match.id)}
          doneHref={`/admin/partidos/${match.id}#tarjeta-foto`}
          homeName={match.homeShortName}
          awayName={match.awayShortName}
          photoAlt={`Foto del partido ${match.seriesName}: ${match.homeShortName} vs ${match.awayShortName}`}
          defaults={{
            homeScore: started || match.scoreLocked ? String(match.homeScore) : '',
            awayScore: started || match.scoreLocked ? String(match.awayScore) : '',
            homePenalties: asText(match.homePenalties),
            awayPenalties: asText(match.awayPenalties),
            credit: lastCredit,
            focalX: photo?.focalX ?? 0.5,
            focalY: photo?.focalY ?? 0.3,
            focalZoom: photo?.focalZoom ?? 1.2,
          }}
          photo={photo}
        />
      )}
      {card && (
        <div className="mt-10">
          <PosterSection
            card={card}
            heading="Tarjeta resultado final"
            description="Para historias (9:16). Si cambias el resultado o la foto, se actualiza sola."
          />
        </div>
      )}
    </>
  )
}
