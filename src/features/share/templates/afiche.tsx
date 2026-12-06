import 'server-only'
import type { CSSProperties } from 'react'
import type { AficheCardData, CardSponsor, CardTeam } from '../dto'
import { fontMetrics } from '../fonts'
import {
  type AficheFonts,
  aficheTextFits,
  crestsCenter,
  DATA_LINE_HEIGHT,
  DATA_TRACKING,
  RIVAL_LINE_HEIGHT,
  SERIES_TRACKING,
  sponsorSlots,
} from '../lib/afiche'
import { BRAND } from '../lib/brand'
import { SHARE_FORMATS } from '../lib/cards'
import { type FontMetrics, fitText } from '../lib/font-metrics'
import { AFICHE_ZONES, type ZoneBox, type ZoneFormat, zoneBox } from '../lib/zones'

// P4 «Próximo partido» (afiche, plan de jornadas §5.3): fondo ilustrado fijo, título y fase oscuros sobre el
// papel; escudos, serie, datos y auspiciadores claros sobre el negro. Cada texto se mide con los anchos reales
// de sus glifos (`fitText`) y se dibuja línea por línea: siempre cabe en su zona.

const TITLE_FONT = 'Anton'
const DATA_FONT = 'Barlow Condensed'

/** Métricas de las dos fuentes del afiche: Anton (títulos) y Barlow Condensed Bold (datos). */
export async function aficheFonts(): Promise<AficheFonts> {
  const [title, data] = await Promise.all([
    fontMetrics('Anton-Regular.ttf'),
    fontMetrics('BarlowCondensed-Bold.ttf'),
  ])
  return { title, data }
}

export function AficheCard({
  data,
  format,
  fonts,
}: {
  data: AficheCardData
  format: ZoneFormat
  fonts: AficheFonts
}) {
  const { width, height } = SHARE_FORMATS[format]
  const zones = AFICHE_ZONES[format]
  const box = (zone: keyof typeof zones) => zoneBox(zones[zone], width, height)
  const fits = aficheTextFits(data, format, fonts)
  const crests = box('escudos')
  const center = crestsCenter(crests)
  const series = box('serie')
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width,
        height,
        backgroundColor: BRAND.ink,
        color: BRAND.paper,
      }}
    >
      {data.background && (
        // biome-ignore lint/performance/noImgElement: Satori dibuja <img>; no es una página.
        <img
          src={data.background}
          width={width}
          height={height}
          alt=""
          style={{ position: 'absolute', left: 0, top: 0 }}
        />
      )}
      <TextLines box={box('titulo')} fit={fits.title} font={TITLE_FONT} color={BRAND.ink} />
      {fits.round && <TextLines box={box('fase')} fit={fits.round} font={TITLE_FONT} color={BRAND.accent} />}

      {/* Escudos: local a la izquierda, visita a la derecha; al centro «VS» y el rival. */}
      <div style={{ ...absolute(crests), display: 'flex', alignItems: 'center', gap: center.gap }}>
        <Crest team={data.match.home} size={crests.height} />
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: center.width,
            height: crests.height,
          }}
        >
          <div
            style={{
              display: 'flex',
              fontFamily: TITLE_FONT,
              fontSize: center.versus * 0.75,
              lineHeight: 1,
              marginBottom: center.versus * 0.2,
              color: BRAND.accent,
            }}
          >
            VS
          </div>
          <Lines fit={fits.rival} font={TITLE_FONT} color={BRAND.paper} lineHeight={RIVAL_LINE_HEIGHT} />
        </div>
        <Crest team={data.match.away} size={crests.height} />
      </div>

      {/* Serie: etiqueta naranja al centro de su zona. */}
      <div style={{ ...absolute(series), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            height: series.height,
            padding: `0 ${series.height * 0.5}px`,
            backgroundColor: BRAND.accent,
            borderRadius: series.height * 0.12,
          }}
        >
          <Lines fit={fits.series} font={DATA_FONT} color={BRAND.paper} letterSpacing={SERIES_TRACKING} />
        </div>
      </div>

      <TextLines
        box={box('datos')}
        fit={fits.data}
        font={DATA_FONT}
        color={BRAND.paper}
        letterSpacing={DATA_TRACKING}
        lineHeight={fits.data.lines.length > 1 ? DATA_LINE_HEIGHT : 1}
      />
      <SponsorStrip box={box('auspiciadores')} sponsors={data.sponsors} metrics={fonts.data} />
    </div>
  )
}

const absolute = (box: ZoneBox): CSSProperties => ({
  position: 'absolute',
  left: box.left,
  top: box.top,
  width: box.width,
  height: box.height,
})

type Fit = { size: number; lines: string[] }

/** Las líneas de un texto ya medido, centradas. */
function Lines({
  fit,
  font,
  color,
  lineHeight = 1,
  letterSpacing = 0,
}: {
  fit: Fit
  font: string
  color: string
  lineHeight?: number
  letterSpacing?: number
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
          }}
        >
          {line}
        </div>
      ))}
    </div>
  )
}

/** Un texto medido en su zona, centrado en ella. */
function TextLines({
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
 * Escudo sin disco (`crest-card.ts`): el del club con su estilo, el del rival en blanco; con su tamaño óptico.
 * Sin escudo, sus iniciales en un anillo blanco.
 */
function Crest({ team, size }: { team: CardTeam; size: number }) {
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

/** Franja de auspiciadores en blanco, repartida pareja; sin logo, su nombre. */
function SponsorStrip({
  box,
  sponsors,
  metrics,
}: {
  box: ZoneBox
  sponsors: readonly CardSponsor[]
  metrics: FontMetrics
}) {
  if (sponsors.length === 0) return null
  const { gap, slot, sizes } = sponsorSlots(box, sponsors)
  return (
    <div
      style={{
        ...absolute(box),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap,
      }}
    >
      {sponsors.map((sponsor, index) => {
        const size = sizes[index]
        return (
          <div
            key={sponsor.id}
            style={{
              display: 'flex',
              width: slot,
              height: box.height,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {sponsor.image && size ? (
              // biome-ignore lint/performance/noImgElement: Satori dibuja <img>; no es una página.
              <img src={sponsor.image.src} width={size.width} height={size.height} alt="" />
            ) : (
              <Lines
                fit={fitText(sponsor.name.toUpperCase(), metrics, {
                  width: slot,
                  height: box.height * 0.8,
                  maxLines: 2,
                  maxSize: box.height * 0.4,
                  minSize: box.height * 0.18,
                })}
                font={DATA_FONT}
                color={BRAND.paper}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
