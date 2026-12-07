// Logos de auspiciadores en el sitio (6.10): un solo color —blanco sobre fondo oscuro, negro sobre fondo
// claro—, generado en el servidor desde el logo a color que se sube en el panel (`/api/logos`), y todos en
// una caja igual, con el mismo peso visual sean anchos, cuadrados o redondos.
import type { MediaVariants } from '@/db/schema/media'
import { shortHash } from '@/features/share/lib/cards'

export const LOGO_TONES = ['blanco', 'negro'] as const
export type LogoTone = (typeof LOGO_TONES)[number]

/** Lo que sirve `/api/logos`: los dos colores únicos y el logo a color (al pasar el mouse, en la portada). */
export const LOGO_VARIANTS = [...LOGO_TONES, 'color'] as const
export type LogoVariant = (typeof LOGO_VARIANTS)[number]

export function isLogoTone(value: string): value is LogoTone {
  return (LOGO_TONES as readonly string[]).includes(value)
}

export function isLogoVariant(value: string): value is LogoVariant {
  return (LOGO_VARIANTS as readonly string[]).includes(value)
}

/** Revisión de la conversión: si cambia, cambian las direcciones y se regeneran los archivos. */
export const LOGO_TONE_REVISION = 1

/** Alto y ancho máximos del PNG generado: el doble de la caja más grande (pantallas de alta densidad). */
export const LOGO_TONE_HEIGHT = 200
export const LOGO_TONE_MAX_WIDTH = 500

/** La caja de cada logo: 2,5 veces más ancha que alta (4 × 10 rem en el celular, 5 × 12,5 rem desde `md`). */
export const SPONSOR_BOX_ASPECT = 2.5

/** El archivo del que se genera: el PNG de 512 px (logos con transparencia) o el original re-codificado. */
export function logoSourceFile(variants: MediaVariants | null | undefined): string | null {
  return variants?.png512 ?? variants?.master ?? null
}

/** Versión del logo de un solo color: cambia si cambia el archivo, su proceso o la conversión. */
export function logoToneVersion(mediaId: string, variants: MediaVariants): string {
  return shortHash([mediaId, logoSourceFile(variants) ?? '', variants.logo?.v ?? 0, LOGO_TONE_REVISION])
}

export function logoToneUrl(sponsorId: string, tone: LogoVariant, version: string): string {
  return `/api/logos/${sponsorId}/${tone}?v=${version}`
}

/** Un logo con su silueta que ocupa casi nada (trazos finos) no se agranda más que esto. */
const MIN_AREA = 0.2
/** Un logo que llena la caja ocupa el 70 % de ella; los demás se agrandan según su área visible. */
const BASE = 0.7
/** Como en `crestScale`: 0,5 igualaría el área exacta y agranda de más a los angostos. */
const AREA_EXPONENT = 0.4

const round = (value: number) => Math.round(value * 10) / 10

/**
 * Tamaño del logo dentro de su caja, en % de su ancho y de su alto: todos se perciben del mismo tamaño y
 * ninguno se sale. Sin medidas, supone un logo que llena la caja.
 */
export function sponsorLogoFit(
  width: number | null | undefined,
  height: number | null | undefined,
  coverage?: number | null,
): { width: number; height: number } {
  const aspect = width && height ? width / height : SPONSOR_BOX_ASPECT
  // El logo «contenido» en la caja, en unidades del alto de la caja (la caja mide ASPECT × 1).
  const containedWidth = aspect >= SPONSOR_BOX_ASPECT ? SPONSOR_BOX_ASPECT : aspect
  const containedHeight = aspect >= SPONSOR_BOX_ASPECT ? SPONSOR_BOX_ASPECT / aspect : 1
  const fill = Math.min(1, Math.max(0, coverage ?? 1))
  const area = Math.max(MIN_AREA, ((containedWidth * containedHeight) / SPONSOR_BOX_ASPECT) * fill)
  const scale = Math.min(BASE * area ** -AREA_EXPONENT, 1)
  return {
    width: round((containedWidth / SPONSOR_BOX_ASPECT) * scale * 100),
    height: round(containedHeight * scale * 100),
  }
}
