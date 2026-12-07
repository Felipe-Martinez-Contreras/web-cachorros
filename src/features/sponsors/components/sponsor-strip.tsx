import { cn } from '@/lib/cn'
import type { SponsorDTO } from '../dto'
import type { LogoTone } from '../lib/logo-mark'
import { SponsorLogo } from './sponsor-logo'

/**
 * Fila pareja de logos (portada): todos en la misma caja y en un solo color según el fondo, en el orden de la
 * vitrina (nivel y orden). Cada logo con enlace pasa por /r/auspiciador, que cuenta el clic del día.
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
            <a
              href={`/r/auspiciador/${sponsor.slug}`}
              rel="noopener sponsored"
              className="block rounded-md opacity-85 transition-opacity duration-200 ease-out hover:opacity-100 focus-visible:opacity-100"
            >
              <SponsorLogo sponsor={sponsor} tone={tone} />
            </a>
          ) : (
            <SponsorLogo sponsor={sponsor} tone={tone} />
          )}
        </li>
      ))}
    </ul>
  )
}
