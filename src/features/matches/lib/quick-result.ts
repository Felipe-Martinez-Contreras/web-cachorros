// Reglas del «Resultado rápido» (vía rápida del plan de jornadas, §11): solo el marcador y, si terminó
// empatado, los penales. Las usan el esquema (servidor) y el formulario (qué mostrar) por igual.

/**
 * Crédito de la primera foto de una tarjeta, cuando todavía no hay uno usado (lo pidió el club: el fotógrafo
 * de los partidos). Después se rellena con el último usado.
 */
export const DEFAULT_PHOTO_CREDIT = 'BF click Fotos'

/** Zoom de la foto de la tarjeta «Resultado final»: de 1,0 a 1,6; por defecto 1,2. */
export const CARD_PHOTO_ZOOM = { min: 1, max: 1.6, step: 0.05, default: 1.2 } as const

export type QuickScore = {
  homeScore: number
  awayScore: number
  homePenalties: number | null
  awayPenalties: number | null
}

/** Los penales solo se cargan si el partido terminó empatado. */
export function penaltiesApply(homeScore: number | null, awayScore: number | null): boolean {
  return homeScore !== null && awayScore !== null && homeScore === awayScore
}

export type QuickResultIssue = { path: 'homePenalties' | 'awayPenalties'; message: string }

/**
 * Lo que no cuadra en un marcador con penales: penales sin empate, solo uno de los dos o una definición
 * empatada. Sin penales, un empate es un empate (fase regular).
 */
export function quickResultIssues(value: QuickScore): QuickResultIssue[] {
  const { homePenalties, awayPenalties } = value
  if (homePenalties === null && awayPenalties === null) return []
  if (!penaltiesApply(value.homeScore, value.awayScore)) {
    return [
      {
        path: homePenalties !== null ? 'homePenalties' : 'awayPenalties',
        message: 'Los penales solo se cargan si el partido terminó empatado.',
      },
    ]
  }
  if (homePenalties === null) return [{ path: 'homePenalties', message: 'Escribe los penales de los dos.' }]
  if (awayPenalties === null) return [{ path: 'awayPenalties', message: 'Escribe los penales de los dos.' }]
  if (homePenalties === awayPenalties) {
    return [{ path: 'awayPenalties', message: 'Una definición por penales no puede terminar empatada.' }]
  }
  return []
}

/** Cómo se definió: por penales si los hay (ya validados), si no en el tiempo reglamentario. */
export function quickResolution(value: QuickScore): 'normal' | 'penales' {
  return value.homePenalties !== null && value.awayPenalties !== null ? 'penales' : 'normal'
}

/** «PENALES 4 – 3» (local – visita), o `null` sin penales. */
export function penaltiesLine(value: Pick<QuickScore, 'homePenalties' | 'awayPenalties'>): string | null {
  return value.homePenalties !== null && value.awayPenalties !== null
    ? `PENALES ${value.homePenalties} – ${value.awayPenalties}`
    : null
}

/** El zoom dentro del rango de la tarjeta (un valor fuera de rango, o ilegible, vuelve al más cercano). */
export function clampCardZoom(value: number): number {
  if (!Number.isFinite(value)) return CARD_PHOTO_ZOOM.default
  return Math.min(CARD_PHOTO_ZOOM.max, Math.max(CARD_PHOTO_ZOOM.min, value))
}

/** Suma o resta uno al texto de un campo del marcador: vacío cuenta como 0; nunca baja de 0 ni pasa de 99. */
export function stepScore(value: string, delta: 1 | -1): string {
  const trimmed = value.trim()
  const current = /^\d+$/.test(trimmed) ? Number(trimmed) : 0
  return String(Math.min(99, Math.max(0, current + delta)))
}
