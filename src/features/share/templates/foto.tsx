import 'server-only'
import { penaltiesLine } from '@/features/matches/lib/quick-result'
import type { FotoCardData } from '../dto'
import { type AficheFonts, DATA_LINE_HEIGHT, DATA_TRACKING, SERIES_TRACKING } from '../lib/afiche'
import { BRAND } from '../lib/brand'
import { SHARE_FORMATS } from '../lib/cards'
import { fotoBoxes, fotoPhotoBox, fotoTextFits, scoreColumn } from '../lib/foto'
import { FOTO_BLEND, type ZoneFormat } from '../lib/zones'
import { absolute, Crest, DATA_COLOR, DATA_FONT, Lines, SponsorStrip, TextLines, TITLE_FONT } from './parts'

// P6 «Resultado final» (foto completa, plan de jornadas §5.3): lienzo negro, la foto en blanco y negro con
// sus fundidos ya quemados (`images.ts`), el degradado oscuro del título, la serie y la fase en una línea, los
// escudos con el marcador al centro y «PENALES 4 – 3» debajo si hubo. Sin foto (o con una marcada «contiene
// menores»), los escudos y el marcador van grandes al centro.

/** Sombra de los textos que van sobre la foto. */
const PHOTO_TEXT_SHADOW = '0 2px 14px rgba(0, 0, 0, 0.9), 0 0 4px rgba(0, 0, 0, 0.7)'

export function FotoCard({
  data,
  format,
  fonts,
}: {
  data: FotoCardData
  format: ZoneFormat
  fonts: AficheFonts
}) {
  const { width, height } = SHARE_FORMATS[format]
  const hasPhoto = data.photo !== null
  const boxes = fotoBoxes(format, hasPhoto)
  const fits = fotoTextFits(data.match, format, fonts, hasPhoto)
  const photo = fotoPhotoBox(format)
  const penalties = penaltiesLine(data.match)
  const column = scoreColumn(boxes.escudos, penalties !== null)
  const crest = boxes.escudos.height
  const blend = FOTO_BLEND[format]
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
      {data.photo ? (
        // biome-ignore lint/performance/noImgElement: Satori dibuja <img>; no es una página.
        <img
          src={data.photo}
          width={photo.width}
          height={photo.height}
          alt=""
          style={{ position: 'absolute', left: photo.left, top: photo.top }}
        />
      ) : (
        // Sin foto: un resplandor naranjo detrás del marcador.
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            left: 0,
            top: 0,
            width,
            height,
            backgroundImage: `radial-gradient(circle at 50% ${((boxes.escudos.top + crest / 2) / height) * 100}%, rgba(242, 116, 5, 0.28) 0%, rgba(242, 116, 5, 0.08) 32%, rgba(11, 11, 12, 0) 60%)`,
          }}
        />
      )}
      {/* Degradado oscuro bajo el título. */}
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          left: 0,
          top: 0,
          width,
          height: (blend.titleShade / 100) * height,
          // Suave: oscurece detrás del título y la serie, no toda la parte de arriba.
          backgroundImage: `linear-gradient(180deg, rgba(11, 11, 12, ${blend.titleShadeAlpha}) 0%, rgba(11, 11, 12, ${(blend.titleShadeAlpha * 0.75).toFixed(2)}) 60%, rgba(11, 11, 12, 0) 100%)`,
        }}
      />

      <TextLines box={boxes.titulo} fit={fits.title} font={TITLE_FONT} color={BRAND.paper} />

      {/* Serie (etiqueta naranja, a la izquierda) y fase (a la derecha) en la misma línea. */}
      <div style={{ ...absolute(boxes.serie), display: 'flex', alignItems: 'center' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            height: boxes.serie.height,
            padding: `0 ${boxes.serie.height * 0.45}px`,
            backgroundColor: BRAND.accent,
            borderRadius: boxes.serie.height * 0.12,
          }}
        >
          <Lines fit={fits.series} font={DATA_FONT} color={BRAND.paper} letterSpacing={SERIES_TRACKING} />
        </div>
      </div>
      {fits.round && (
        <div
          style={{
            ...absolute(boxes.fase),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          <Lines
            fit={fits.round}
            font={DATA_FONT}
            color={BRAND.paper}
            letterSpacing={SERIES_TRACKING}
            // Queda donde termina el degradado del título: sobre una foto clara se leería mal.
            shadow={data.photo ? PHOTO_TEXT_SHADOW : undefined}
          />
        </div>
      )}

      {/* Escudos: local a la izquierda, visita a la derecha; al centro el marcador y los penales. */}
      <div style={{ ...absolute(boxes.escudos), display: 'flex', alignItems: 'center', gap: column.gap }}>
        <Crest team={data.match.home} size={crest} />
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: column.width,
            height: crest,
          }}
        >
          <div style={{ display: 'flex', height: column.scoreHeight, alignItems: 'center' }}>
            <Lines fit={fits.score} font={TITLE_FONT} color={BRAND.paper} />
          </div>
          {fits.penalties && (
            <div style={{ display: 'flex', height: column.penaltiesHeight, alignItems: 'center' }}>
              <Lines
                fit={fits.penalties}
                font={DATA_FONT}
                color={BRAND.accent}
                letterSpacing={DATA_TRACKING}
              />
            </div>
          )}
        </div>
        <Crest team={data.match.away} size={crest} />
      </div>

      <TextLines
        box={boxes.datos}
        fit={fits.data}
        font={DATA_FONT}
        color={DATA_COLOR}
        letterSpacing={DATA_TRACKING}
        lineHeight={fits.data.lines.length > 1 ? DATA_LINE_HEIGHT : 1}
      />
      <SponsorStrip box={boxes.auspiciadores} sponsors={data.sponsors} metrics={fonts.data} />
    </div>
  )
}
