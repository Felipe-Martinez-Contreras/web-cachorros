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

/**
 * P6 «Resultado final» (foto completa): lienzo negro, todo el texto claro. La foto ocupa su zona y los
 * fundidos se queman en ella (`images.ts`); el título lleva un degradado oscuro arriba. La foto termina
 * (ya en negro total) antes de los escudos: el marcador va siempre sobre negro liso. Se publica solo en
 * historias (9:16): ahí la foto es la protagonista, desde arriba hasta el 70 %, y debajo van escudos,
 * marcador, datos y auspiciadores hasta el 87 %. El 4:5 se conserva en el código, pero no se ofrece.
 */
export const FOTO_ZONES = {
  vertical: {
    foto: [0, 6, 100, 57],
    titulo: [6, 5, 88, 12],
    serie: [6, 18, 40, 3.5],
    fase: [48, 18, 46, 3.5],
    escudos: [6, 64, 88, 15],
    datos: [6, 80.5, 88, 4.5],
    auspiciadores: [6, 88, 88, 8],
  },
  historia: {
    foto: [0, 0, 100, 70],
    titulo: [6, 13.5, 88, 8],
    serie: [6, 22, 40, 2.8],
    fase: [48, 22, 46, 2.8],
    // Del 70 % al 87 % del área segura, sin huecos: escudos y marcador, datos y auspiciadores.
    escudos: [6, 70, 88, 8],
    datos: [6, 78.6, 88, 3.2],
    auspiciadores: [6, 82.4, 88, 4.6],
  },
} as const satisfies Record<ZoneFormat, Record<string, Zone>>

export type FotoZone = keyof (typeof FOTO_ZONES)['vertical']

/** Sin foto, los escudos y el marcador crecen al centro del lienzo. */
export const FOTO_NO_PHOTO_CRESTS: Record<ZoneFormat, Zone> = {
  vertical: [6, 38, 88, 22],
  historia: [6, 38, 88, 16],
}

/**
 * Cómo se funde la foto con el negro (en fracciones de su alto): entra desde arriba hasta `fadeIn` (0: sin
 * fundido de entrada) y sale desde `fadeOutFrom` hasta el pie, donde llega a negro total; `fadeOutPower` > 1
 * oscurece más rápido al principio. `titleShade`: hasta dónde llega el degradado oscuro del título (en % del
 * lienzo) y `titleShadeAlpha`, cuán oscuro parte. `faceY`: a qué altura del lienzo va el punto focal (la cara);
 * si el encuadre no alcanza, la foto baja dentro de su zona (`fotoPlacement`).
 * Historia: la foto desde arriba, fundido a negro del 58 % al 70 % del lienzo, solo un degradado suave
 * detrás del título y la serie, y la cara al 38 %, bajo la línea de serie y fase.
 */
export const FOTO_BLEND: Record<
  ZoneFormat,
  {
    fadeIn: number
    fadeOutFrom: number
    fadeOutPower: number
    titleShade: number
    titleShadeAlpha: number
    faceY: number
  }
> = {
  vertical: {
    fadeIn: 0.3,
    fadeOutFrom: 0.5,
    fadeOutPower: 2,
    titleShade: 30,
    titleShadeAlpha: 0.92,
    faceY: 0.32,
  },
  historia: {
    fadeIn: 0,
    fadeOutFrom: 58 / 70,
    fadeOutPower: 1,
    titleShade: 30,
    titleShadeAlpha: 0.62,
    faceY: 0.38,
  },
}

/** El punto focal dentro de la foto (fracción de su alto), desde la altura pedida en el lienzo. */
export function fotoFocalAnchor(format: ZoneFormat): number {
  const [, top, , height] = FOTO_ZONES[format].foto
  return (FOTO_BLEND[format].faceY * 100 - top) / height
}
