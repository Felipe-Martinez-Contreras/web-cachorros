import 'server-only'
import type { AficheCardData } from '../dto'
import { fontMetrics } from '../fonts'
import {
  type AficheFonts,
  aficheTextFits,
  crestsCenter,
  DATA_LINE_HEIGHT,
  DATA_TRACKING,
  RIVAL_LINE_HEIGHT,
  SERIES_TRACKING,
} from '../lib/afiche'
import { BRAND } from '../lib/brand'
import { SHARE_FORMATS } from '../lib/cards'
import { AFICHE_ZONES, type ZoneFormat, zoneBox } from '../lib/zones'
import { absolute, Crest, DATA_COLOR, DATA_FONT, Lines, SponsorStrip, TextLines, TITLE_FONT } from './parts'

// P4 «Próximo partido» (afiche, plan de jornadas §5.3): fondo ilustrado fijo, título y fase oscuros sobre el
// papel; escudos, serie, datos y auspiciadores claros sobre el negro. Cada texto se mide con los anchos reales
// de sus glifos (`fitText`) y se dibuja línea por línea: siempre cabe en su zona.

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
        color={DATA_COLOR}
        letterSpacing={DATA_TRACKING}
        lineHeight={fits.data.lines.length > 1 ? DATA_LINE_HEIGHT : 1}
      />
      <SponsorStrip box={box('auspiciadores')} sponsors={data.sponsors} metrics={fonts.data} />
    </div>
  )
}
