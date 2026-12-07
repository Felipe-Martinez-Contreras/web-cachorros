'use client' // Cliente: pide el logo a color recién al primer paso del mouse o foco (no pesa en la portada).

import { useState } from 'react'
import type { SponsorDTO } from '../dto'
import { sponsorHref } from '../lib/links'
import type { LogoTone } from '../lib/logo-mark'
import { SponsorLogo } from './sponsor-logo'

/**
 * Logo de la portada con enlace (`/r/auspiciador/[slug]`, que cuenta el clic), en una pestaña nueva. Al pasar
 * el mouse o con el foco, el logo de un solo color se funde con el original a color, superpuesto en la misma
 * caja, y sube apenas (`.sponsor-link` en `globals.css`: sin movimiento con `prefers-reduced-motion` y sin
 * hover en el celular). El de color se pide solo la primera vez y se muestra cuando ya cargó; sin JavaScript,
 * el enlace funciona igual.
 */
export function SponsorLogoLink({
  sponsor,
  tone,
}: {
  sponsor: Pick<SponsorDTO, 'slug' | 'name' | 'mark'>
  tone: LogoTone
}) {
  const [wanted, setWanted] = useState(false)
  const [ready, setReady] = useState(false)
  const want = () => setWanted(true)
  return (
    <a
      href={sponsorHref(sponsor.slug)}
      target="_blank"
      rel="noopener sponsored"
      className="sponsor-link"
      data-color={ready ? 'listo' : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') want()
      }}
      onFocus={want}
    >
      <SponsorLogo
        sponsor={sponsor}
        tone={tone}
        className="sponsor-mark"
        overlay={
          sponsor.mark && wanted ? (
            // biome-ignore lint/performance/noImgElement: PNG a color ya generado a la medida del de un solo color
            <img
              src={sponsor.mark.color}
              alt=""
              decoding="async"
              onLoad={() => setReady(true)}
              className="sponsor-mark-color absolute inset-0 m-auto object-contain"
              style={{ width: `${sponsor.mark.width}%`, height: `${sponsor.mark.height}%` }}
            />
          ) : null
        }
      />
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  )
}
