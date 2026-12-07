import type { sponsorTier } from '@/db/schema/enums'
import type { ImageDTO } from '@/lib/images/dto'
import type { SponsorLink } from './lib/links'

export type SponsorDTO = {
  id: string
  slug: string
  name: string
  tier: (typeof sponsorTier.enumValues)[number]
  logo: ImageDTO | null
  /**
   * El logo de un solo color para el sitio (`/api/logos`): blanco sobre fondo oscuro, negro sobre claro, y su
   * tamaño dentro de la caja común (`sponsorLogoFit`, en %). `null` sin logo: se muestra el nombre.
   */
  mark: { blanco: string; negro: string; width: number; height: number } | null
  description: string | null
  /** Enlaces propios: se llega por `/r/auspiciador/[slug]?a=…`, que cuenta los clics del día. */
  links: SponsorLink[]
  hasLink: boolean
}
