import { cn } from '@/lib/cn'
import type { SponsorDTO } from '../dto'
import type { LogoTone } from '../lib/logo-mark'
import { SponsorLogo } from './sponsor-logo'
import { SponsorLogoLink } from './sponsor-logo-link'

/**
 * Fila pareja de logos (portada): todos en la misma caja y en un solo color según el fondo, en el orden de la
 * vitrina (nivel y orden). Cada logo con enlace pasa por /r/auspiciador, que cuenta el clic del día, y al
 * pasar el mouse se ve a color (`SponsorLogoLink`); sin enlace, el logo no es clicable ni se mueve.
 */
export function SponsorStrip({
  sponsors,
  tone,
  className,
}: {
  sponsors: SponsorDTO[]
  /** `negro` en una franja clara, `blanco` en una oscura. */
  tone: LogoTone
  className?: string
}) {
  if (sponsors.length === 0) return null
  return (
    <ul
      aria-label="Auspiciadores"
      className={cn('flex flex-wrap items-center justify-center gap-x-6 gap-y-5 md:gap-x-10', className)}
    >
      {sponsors.map((sponsor) => (
        <li key={sponsor.id}>
          {sponsor.hasLink ? (
            <SponsorLogoLink
              sponsor={{ slug: sponsor.slug, name: sponsor.name, mark: sponsor.mark }}
              tone={tone}
            />
          ) : (
            <SponsorLogo sponsor={sponsor} tone={tone} />
          )}
        </li>
      ))}
    </ul>
  )
}
