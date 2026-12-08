'use client' // Cliente: el marcador en vivo llega por polling.

import { scoreText } from '../dto'
import { useLiveMatch } from './live-match'
import { LiveMinute } from './live-minute'

/**
 * Marcador de una tarjeta en vivo del centro de partidos (dentro de `LiveMatchProvider`): la itálica gruesa
 * de la maqueta, al día con el polling, y el minuto debajo. El lector de pantalla oye el marcador como texto.
 */
export function MatchCenterScore() {
  const { match, offset } = useLiveMatch()
  return (
    <span className="grid justify-items-center gap-1">
      <span className="sr-only">{scoreText(match)}.</span>
      <span aria-hidden="true" className="match-tile-score">
        {match.homeScore}–{match.awayScore}
      </span>
      {match.status === 'en_vivo' && <LiveMinute match={match} serverOffsetMs={offset} />}
    </span>
  )
}
