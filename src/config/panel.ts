/**
 * Funciones del panel apagadas sin borrar su código ni sus tablas. Para volver a usar una, cámbiala a `true`
 * (los pasos completos están en `docs/integraciones/facebook.md` → «Reactivar la publicación»).
 *
 * Este módulo no importa nada (lo usa `proxy.ts`, que da el 404 real de sus pantallas antes del render; la
 * página llama a `notFound()` como segunda barrera).
 *
 * - `facebook`: publicar o programar en Facebook desde el panel (ADR 0009). Apagada: el club publica desde
 *   Meta Business Suite. Con `false`, sus pantallas (`/admin/facebook`, `/admin/partidos/[id]/facebook`)
 *   responden 404, no se ofrece en ninguna ficha ni en Inicio y la tarea `tick` no publica ni programa nada
 *   (tampoco la publicación automática semanal).
 * - `legacyShareCards`: las tarjetas para redes anteriores al afiche P4 y la P6 (próximo partido, resultado,
 *   gol, jornada…) en el panel. Apagada: la ficha del partido ofrece solo el afiche o el resultado final.
 *   Las tarjetas siguen existiendo en `/api/share` (Open Graph de partidos y noticias).
 */
export const PANEL_FEATURES = {
  facebook: false,
  legacyShareCards: false,
} as const satisfies Record<string, boolean>

export type PanelFeature = keyof typeof PANEL_FEATURES

export function isPanelFeatureOn(feature: PanelFeature): boolean {
  return PANEL_FEATURES[feature]
}

/** Pantallas del panel de cada función apagable. */
const FEATURE_PATHS: readonly [PanelFeature, RegExp][] = [
  ['facebook', /^\/admin\/facebook(?:\/|$)/],
  ['facebook', /^\/admin\/configuracion\/facebook\/?$/],
  ['facebook', /^\/admin\/partidos\/[^/]+\/facebook\/?$/],
  ['legacyShareCards', /^\/admin\/partidos\/jornadas(?:\/|$)/],
]

/** Si la dirección es una pantalla de una función apagada (responde 404 real desde `proxy.ts`). */
export function isDisabledPanelPath(pathname: string): boolean {
  return FEATURE_PATHS.some(([feature, pattern]) => !PANEL_FEATURES[feature] && pattern.test(pathname))
}
