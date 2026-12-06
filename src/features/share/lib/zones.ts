// Zonas de las plantillas con fondo (plan de jornadas, §5.3): cada una en % del lienzo `[x, y, ancho, alto]`.
// Son parte del diseño: se cambian en un PR y las revisa `tests/unit/share-zones.test.ts` (dentro del
// lienzo, sin solaparse, área segura de la historia y lo oscuro sobre el papel del fondo).

export type Zone = readonly [x: number, y: number, width: number, height: number]

export type ZoneFormat = 'vertical' | 'historia'

export type ZoneBox = { left: number; top: number; width: number; height: number }

/** La zona en px de un lienzo de `canvasWidth × canvasHeight`. */
export function zoneBox(zone: Zone, canvasWidth: number, canvasHeight: number): ZoneBox {
  const [x, y, width, height] = zone
  return {
    left: Math.round((x / 100) * canvasWidth),
    top: Math.round((y / 100) * canvasHeight),
    width: Math.round((width / 100) * canvasWidth),
    height: Math.round((height / 100) * canvasHeight),
  }
}

/**
 * En la historia (9:16), Instagram y WhatsApp tapan arriba (nombre, barra de progreso) y abajo (responder):
 * nada importante sobre el 13 % ni bajo el 87 % (13 % arriba y 13 % abajo).
 */
export const STORY_SAFE_AREA = { top: 13, bottom: 87 } as const

/** P4 «Próximo partido» (afiche): título y fase oscuros sobre el papel; lo demás claro sobre el negro. */
export const AFICHE_ZONES = {
  vertical: {
    titulo: [8, 2.5, 84, 8.5],
    fase: [8, 11.5, 84, 5],
    escudos: [6, 70, 88, 12],
    serie: [30, 83, 40, 3.5],
    datos: [6, 87.5, 88, 4.5],
    auspiciadores: [6, 92.5, 88, 4.5],
  },
  historia: {
    titulo: [6, 14, 88, 8],
    fase: [6, 22.3, 88, 3.5],
    // Del negro liso (62,4 % con el acercamiento del fondo) al 87 % del área segura.
    escudos: [6, 63, 88, 10.5],
    serie: [30, 74.5, 40, 3],
    datos: [6, 78.3, 88, 4.2],
    auspiciadores: [6, 83, 88, 4],
  },
} as const satisfies Record<ZoneFormat, Record<string, Zone>>

export type AficheZone = keyof (typeof AFICHE_ZONES)['vertical']

/** Zonas del afiche que van sobre el papel (texto oscuro); las demás van sobre el negro (texto claro). */
export const AFICHE_PAPER_ZONES: readonly AficheZone[] = ['titulo', 'fase']

/**
 * Medido sobre los fondos `docs/diseno/plantillas/p4-afiche_*_v1.png` (en % del alto): hasta dónde llega
 * el papel liso (empiezan los rayos naranjos) y desde dónde el negro es liso.
 */
export const AFICHE_BACKGROUND_REGIONS: Record<ZoneFormat, { paperEnd: number; blackStart: number }> = {
  vertical: { paperEnd: 18.4, blackStart: 64.5 },
  historia: { paperEnd: 26.3, blackStart: 62.2 },
}
