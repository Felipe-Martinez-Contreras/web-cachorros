'use client' // Cliente: la cuenta regresiva depende de la hora y el marcador en vivo llega por polling.

import { Plate } from '@/components/site/plate'
import { formatLongDateTime } from '@/lib/format'
import { hasScore, scoreText } from '../dto'
import { Countdown } from './countdown'
import { useLiveMatch } from './live-match'
import { LiveMinute } from './live-minute'

/**
 * Placas de la tarjeta central del centro de partidos (dentro de `LiveMatchProvider`): la cuenta regresiva
 * (días, horas y minutos) mientras el partido no empieza y el marcador cuando está en vivo. El lector de
 * pantalla oye la fecha o el marcador como texto, nunca los números sueltos de las placas.
 */
export function MatchCenterBoard({
  initialHome,
  initialAway,
}: {
  initialHome: number | null
  initialAway: number | null
}) {
  const { match, offset } = useLiveMatch()

  if (!hasScore(match)) {
    return <Countdown target={match.kickoffAt} label={formatLongDateTime(match.kickoffAt)} size="card" />
  }

  const home = String(match.homeScore)
  const away = String(match.awayScore)
  return (
    <div className="grid justify-items-center gap-2">
      <p className="sr-only">{scoreText(match)}.</p>
      <div aria-hidden="true" className="flex gap-1.5">
        {/* Gira solo el número que cambió con el polling, no el que llegó del servidor. */}
        <Plate value={home} size="card" flip={home !== String(initialHome)} />
        <Plate value={away} size="card" flip={away !== String(initialAway)} />
      </div>
      {match.status === 'en_vivo' && <LiveMinute match={match} serverOffsetMs={offset} />}
    </div>
  )
}
