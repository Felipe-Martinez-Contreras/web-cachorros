// La lista de fases del formulario de partidos (sin dependencias: la usa un componente de cliente).

/**
 * Las fases que se eligen al programar un partido (además de «Fecha N», que es dejar la fase vacía: se guarda
 * «Fecha» con el número de fecha). Se guardan tal cual en `round_label`.
 */
export const ROUND_LABEL_OPTIONS = [
  'Octavos de final',
  'Cuartos de final',
  'Semifinal',
  'Final',
  'Final campeón general',
] as const

/**
 * Las opciones de la lista de fases para un partido: las fijas y, si el partido ya tenía un rótulo escrito a
 * mano que no está en la lista, ese también (así editarlo no lo pierde).
 */
export function roundLabelChoices(current: string | null | undefined): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = ROUND_LABEL_OPTIONS.map((label) => ({
    value: label,
    label,
  }))
  const custom = current?.trim()
  if (custom && !ROUND_LABEL_OPTIONS.some((label) => label === custom)) {
    options.push({ value: custom, label: `${custom} (actual)` })
  }
  return options
}
