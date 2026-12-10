import 'server-only'
import type { CSSProperties } from 'react'
import type { CardSponsor, CardTeam } from '../dto'
import { SPONSOR_LOGO_MAX, sponsorGrid, sponsorLogoSize } from '../lib/afiche'
import { BRAND } from '../lib/brand'
import { type FontMetrics, fitText } from '../lib/font-metrics'
import type { ZoneBox } from '../lib/zones'

// Piezas de Satori que comparten las plantillas con zonas (afiche P4 y resultado P6): textos ya medidos,
// escudos sin disco y la franja de auspiciadores.

export const TITLE_FONT = 'Anton'
export const DATA_FONT = 'Barlow Condensed'

export const absolute = (box: ZoneBox): CSSProperties => ({
  position: 'absolute',
  left: box.left,
  top: box.top,
  width: box.width,
  height: box.height,
})

export type Fit = { size: number; lines: string[] }

/** Las líneas de un texto ya medido, centradas. */
export function Lines({
  fit,
  font,
  color,
  lineHeight = 1,
  letterSpacing = 0,
  shadow,
}: {
  fit: Fit
  font: string
  color: string
  lineHeight?: number
  letterSpacing?: number
  /** Sombra para un texto sobre una foto (`text-shadow` de CSS). */
  shadow?: string
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {fit.lines.map((line) => (
        <div
          key={line}
          style={{
            display: 'flex',
            fontFamily: font,
            fontWeight: font === DATA_FONT ? 700 : 400,
            fontSize: fit.size,
            lineHeight,
            letterSpacing: `${letterSpacing}em`,
            color,
            whiteSpace: 'nowrap',
            ...(shadow ? { textShadow: shadow } : {}),
          }}
        >
          {line}
        </div>
      ))}
    </div>
  )
}

/** Un texto medido en su zona, centrado en ella. */
export function TextLines({
  box,
  fit,
  font,
  color,
  letterSpacing,
  lineHeight,
}: {
  box: ZoneBox
  fit: Fit
  font: string
  color: string
  letterSpacing?: number
  lineHeight?: number
}) {
  return (
    <div style={{ ...absolute(box), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Lines fit={fit} font={font} color={color} letterSpacing={letterSpacing} lineHeight={lineHeight} />
    </div>
  )
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('')
}

/**
 * Escudo sin disco (`crest-card.ts`): el del club con su estilo y el del rival como calcomanía (a
 * color, con borde blanco); con su tamaño óptico.
 * Sin escudo, sus iniciales en un anillo blanco.
 */
export function Crest({ team, size }: { team: CardTeam; size: number }) {
  const frame: CSSProperties = {
    display: 'flex',
    width: size,
    height: size,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  }
  if (team.crest) {
    const image = team.crest.bare ?? { src: team.crest.src, scale: team.crest.scale }
    const inner = Math.round(size * Math.min(image.scale, 1.15))
    return (
      <div style={frame}>
        {/* biome-ignore lint/performance/noImgElement: Satori dibuja <img>; no es una página. */}
        <img src={image.src} width={inner} height={inner} alt="" style={{ objectFit: 'contain' }} />
      </div>
    )
  }
  return (
    <div
      style={{
        ...frame,
        borderRadius: size,
        border: `${Math.max(2, size * 0.025)}px solid ${BRAND.paper}`,
        fontFamily: TITLE_FONT,
        fontSize: size * 0.36,
        color: BRAND.paper,
      }}
    >
      {initials(team.name) || '?'}
    </div>
  )
}

/** Recuadro de cada auspiciador: gris casi negro con borde gris, recto. */
const SPONSOR_BOX = { fill: '#181818', border: '#464646', borderWidth: 2 } as const

/** La línea de datos (fecha, hora y cancha): gris claro, un paso por debajo del blanco de los nombres. */
export const DATA_COLOR = '#E6E6E6'

/**
 * Franja de auspiciadores: cada uno en un recuadro igual (`sponsorGrid`), en filas centradas desde arriba de su
 * zona, con el logo en blanco a su tamaño óptico (`sponsorLogoSize`); sin logo, su nombre.
 */
export function SponsorStrip({
  box,
  sponsors,
  metrics,
}: {
  box: ZoneBox
  sponsors: readonly CardSponsor[]
  metrics: FontMetrics
}) {
  if (sponsors.length === 0) return null
  const { rows, boxWidth, boxHeight, gap } = sponsorGrid(box, sponsors.length)
  return (
    <div style={{ ...absolute(box), display: 'flex', flexDirection: 'column', alignItems: 'center', gap }}>
      {rows.map((row) => (
        <div key={row.join('-')} style={{ display: 'flex', justifyContent: 'center', gap }}>
          {row.map((index) => {
            const sponsor = sponsors[index]
            if (!sponsor) return null
            const logo = sponsor.image ? sponsorLogoSize(sponsor.image, boxWidth, boxHeight) : null
            return (
              <div
                key={sponsor.id}
                style={{
                  display: 'flex',
                  boxSizing: 'border-box',
                  width: boxWidth,
                  height: boxHeight,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: SPONSOR_BOX.fill,
                  border: `${SPONSOR_BOX.borderWidth}px solid ${SPONSOR_BOX.border}`,
                }}
              >
                {sponsor.image && logo ? (
                  // biome-ignore lint/performance/noImgElement: Satori dibuja <img>; no es una página.
                  <img src={sponsor.image.src} width={logo.width} height={logo.height} alt="" />
                ) : (
                  <Lines
                    fit={fitText(sponsor.name.toUpperCase(), metrics, {
                      width: boxWidth * SPONSOR_LOGO_MAX.width,
                      height: boxHeight * SPONSOR_LOGO_MAX.height,
                      maxLines: 2,
                      maxSize: boxHeight * 0.3,
                      minSize: boxHeight * 0.14,
                    })}
                    font={DATA_FONT}
                    color={BRAND.paper}
                  />
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
