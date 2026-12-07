import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { SponsorDTO } from '../dto'
import type { LogoTone } from '../lib/logo-mark'

/**
 * El logo de un auspiciador en su caja (la misma para todos: 2,5 veces más ancha que alta), en un solo color
 * según el fondo: `blanco` sobre oscuro, `negro` sobre claro. Se centra con su tamaño óptico
 * (`sponsorLogoFit`), así ninguno se sale ni pesa más que otro. Sin logo, el nombre. `overlay` se dibuja
 * encima, en la misma caja (el logo a color de `SponsorLogoLink`).
 */
export function SponsorLogo({
  sponsor,
  tone,
  className,
  overlay,
}: {
  sponsor: Pick<SponsorDTO, 'name' | 'mark'>
  tone: LogoTone
  className?: string
  overlay?: ReactNode
}) {
  return (
    <span className={cn('relative flex h-14 w-35 items-center justify-center md:h-20 md:w-50', className)}>
      {sponsor.mark ? (
        // biome-ignore lint/performance/noImgElement: PNG de un solo color ya generado a su medida (/api/logos)
        <img
          src={sponsor.mark[tone]}
          alt={sponsor.name}
          loading="lazy"
          decoding="async"
          className="sponsor-mark-mono object-contain"
          style={{ width: `${sponsor.mark.width}%`, height: `${sponsor.mark.height}%` }}
        />
      ) : (
        <span className="text-center leading-tight font-semibold text-balance">{sponsor.name}</span>
      )}
      {overlay}
    </span>
  )
}
