/**
 * Adónde lleva «Cargar resultado» / «Corregir resultado» en el panel (Inicio, lista de partidos y ficha):
 * a «Resultado rápido», salvo en un partido entre dos rivales, que no lo admite y va a la carga completa.
 */
export function matchResultHref(match: { id: string; clubSide: 'local' | 'visita' | 'ninguno' }): string {
  return match.clubSide === 'ninguno'
    ? `/admin/partidos/${match.id}/resultado`
    : `/admin/partidos/${match.id}/resultado-rapido`
}
