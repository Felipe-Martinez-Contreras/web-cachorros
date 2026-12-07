import { cn } from '@/lib/cn'
import type { SponsorDTO } from '../dto'
import type { LogoTone } from '../lib/logo-mark'

/**
 * El logo de un auspiciador en su caja (la misma para todos: 2,5 veces más ancha que alta), en un solo color
 * según el fondo: `blanco` sobre oscuro, `negro` sobre claro. Se centra con su tamaño óptico
 * (`sponsorLogoFit`), así ninguno se sale ni pesa más que otro. Sin logo, el nombre.
 */
export function SponsorLogo({
  sponsor,
  tone,
  className,
}: {
  sponsor: SponsorDTO
  tone: LogoTone
  className?: string
}) {
  return (
    <span className={cn('flex h-14 w-35 items-center justify-center md:h-20 md:w-50', className)}>
      {sponsor.mark ? (
        // biome-ignore lint/performance/noImgElement: PNG de un solo color ya generado a su medida (/api/logos)
        <img
          src={sponsor.mark[tone]}
          alt={sponsor.name}
          loading="lazy"
          decoding="async"
          className="object-contain"
          style={{ width: `${sponsor.mark.width}%`, height: `${sponsor.mark.height}%` }}
        />
      ) : (
        <span className="text-center leading-tight font-semibold text-balance">{sponsor.name}</span>
      )}
    </span>
  )
}
