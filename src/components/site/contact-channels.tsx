import { ArrowUpRight, Mail, MessageCircle } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import type { SiteDTO } from '@/features/settings/dto'
import { SOCIAL_ICONS } from '@/features/social/components/social-post-card'
import { formatPhone } from '@/lib/format'
import { socialPlatformLabels } from '@/lib/labels'
import { whatsappUrl } from '@/lib/links'
import { isContentMarker } from '@/lib/markers'

type Channel = {
  href: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
  label: string
  value: string
  external: boolean
}

/** «instagram.com/loscachorros»: la dirección sin el protocolo ni el `www.` ni la barra final. */
function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}

/**
 * «Otros canales» de Contacto (pulido, PR 9): cada canal es una fila con su nombre y su dato (WhatsApp,
 * correo, redes), no un ícono suelto. Así la columna se lee sola junto al formulario y cada fila es un
 * blanco de toque cómodo.
 */
export function ContactChannels({ site }: { site: Pick<SiteDTO, 'whatsapp' | 'email' | 'socialLinks'> }) {
  const email = site.email && !isContentMarker(site.email) ? site.email : null
  const channels: Channel[] = [
    ...(site.whatsapp
      ? [
          {
            href: whatsappUrl(site.whatsapp),
            icon: MessageCircle,
            label: 'WhatsApp',
            value: formatPhone(site.whatsapp),
            external: false,
          },
        ]
      : []),
    ...(email
      ? [{ href: `mailto:${email}`, icon: Mail, label: 'Correo', value: email, external: false }]
      : []),
    ...site.socialLinks.map((link) => ({
      href: link.url,
      icon: SOCIAL_ICONS[link.platform],
      label: socialPlatformLabels[link.platform],
      value: shortUrl(link.url),
      external: true,
    })),
  ]
  if (channels.length === 0) return null
  return (
    <ul className="grid border-t border-(--border)">
      {channels.map(({ href, icon: Icon, label, value, external }) => (
        <li key={href} className="border-b border-(--border)">
          <a
            href={href}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="group flex min-h-16 items-center gap-3 py-2"
          >
            <Icon aria-hidden="true" className="size-6 shrink-0" />
            <span className="grid min-w-0 flex-1">
              <span className="font-semibold">{label}</span>
              <span className="text-meta wrap-anywhere text-(--muted) group-hover:underline">{value}</span>
            </span>
            {external && (
              <>
                <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-(--muted)" />
                <span className="sr-only">(se abre en una pestaña nueva)</span>
              </>
            )}
          </a>
        </li>
      ))}
    </ul>
  )
}
