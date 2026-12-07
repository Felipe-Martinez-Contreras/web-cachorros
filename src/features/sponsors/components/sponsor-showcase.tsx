import { ExternalLink } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { sponsorTierLabels } from '@/lib/labels'
import type { SponsorDTO } from '../dto'
import { sponsorHref, sponsorLinkLabels } from '../lib/links'
import { SponsorLogo } from './sponsor-logo'

const TIERS = ['principal', 'oficial', 'colaborador'] as const

const TIER_TITLES: Record<SponsorDTO['tier'], string> = {
  principal: 'Auspiciador principal',
  oficial: 'Auspiciadores oficiales',
  colaborador: 'Colaboradores',
}

/**
 * Tarjeta oscura: el logo en blanco arriba, en su caja, y el nombre abajo (nunca se superponen). Con enlace,
 * toda la tarjeta lleva a `/r/auspiciador/[slug]` (el nombre es el enlace y lo extiende sobre la tarjeta; los
 * botones de cada enlace quedan por encima) y sube apenas al pasar el mouse (`.sponsor-card`).
 */
function SponsorCard({ sponsor }: { sponsor: SponsorDTO }) {
  return (
    <li
      className={cn(
        'theme-dark grid content-start gap-4 rounded-lg border border-(--border) bg-(--surface) p-5',
        sponsor.hasLink && 'sponsor-card relative',
      )}
    >
      {/* El nombre va justo debajo: el logo es decorativo para quien usa un lector de pantalla. */}
      <div className="flex h-24 items-center justify-center md:h-28" aria-hidden="true">
        <SponsorLogo sponsor={sponsor} tone="blanco" />
      </div>
      <h3 className="text-h3 break-words">
        {sponsor.hasLink ? (
          <a
            href={sponsorHref(sponsor.slug)}
            target="_blank"
            rel="noopener sponsored"
            className="sponsor-card-link after:absolute after:inset-0 after:rounded-lg"
          >
            {sponsor.name}
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        ) : (
          sponsor.name
        )}
      </h3>
      <p className="sr-only">{sponsorTierLabels[sponsor.tier]}</p>
      {sponsor.description && <p className="text-(--muted)">{sponsor.description}</p>}
      {sponsor.links.length > 0 && (
        <ul className="relative z-10 flex flex-wrap gap-2">
          {sponsor.links.map((link) => (
            <li key={link}>
              {/* Pasa por /r/auspiciador, que cuenta el clic del día (sin datos personales). */}
              <a
                href={sponsorHref(sponsor.slug, link)}
                rel="noopener sponsored"
                target="_blank"
                aria-label={`${sponsorLinkLabels[link]} de ${sponsor.name} (se abre en una pestaña nueva)`}
                className={buttonVariants({ variant: 'outline' })}
              >
                {sponsorLinkLabels[link]} <ExternalLink aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/** Vitrina de la página Auspiciadores: tarjetas por nivel con descripción y enlaces. */
export function SponsorShowcase({ sponsors }: { sponsors: SponsorDTO[] }) {
  return (
    <div className="grid gap-10">
      {TIERS.map((tier) => {
        const group = sponsors.filter((sponsor) => sponsor.tier === tier)
        if (group.length === 0) return null
        return (
          <section key={tier} aria-labelledby={`nivel-${tier}`} className="grid gap-4">
            <h2 id={`nivel-${tier}`} className="text-h2 uppercase">
              {TIER_TITLES[tier]}
            </h2>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.map((sponsor) => (
                <SponsorCard key={sponsor.id} sponsor={sponsor} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
