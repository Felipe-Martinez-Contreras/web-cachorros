import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import { type CrestScale, crestScale } from '@/lib/images/crest'
import type { ImageDTO } from '@/lib/images/dto'
import { ClubImage } from './club-image'

/** El escudo genérico (`public/placeholder/escudo-generico.svg`, 512 × 512 con margen), medido una vez. */
const GENERIC_CREST_SCALE = crestScale(512, 512, { v: 1, coverage: 0.593, radius: 0.529 })

/** Escala óptica como variables de `.crest > img` (globals.css): una con disco blanco y otra sin él. */
function crestVars(scale: CrestScale): CSSProperties {
  return { '--crest-disc': scale.disc, '--crest-bare': scale.bare } as CSSProperties
}

type CrestImageProps = {
  image: ImageDTO | null
  /** Versión para fondo claro (solo el club propio). Sin ella, `image` va en los dos fondos. */
  light?: ImageDTO | null
  sizes: string
}

/**
 * Con versión para fondo claro salen las dos y se ve la que corresponde al tema de la sección más cercana
 * (`--crest-dark` / `--crest-light`, tokens.css). La oculta no se descarga (`loading="lazy"`).
 */
export function CrestImage({ image, light, sizes }: CrestImageProps) {
  if (!light) return <CrestPicture image={image} sizes={sizes} />
  return (
    <>
      <CrestPicture image={image} sizes={sizes} className="crest-for-dark" />
      <CrestPicture image={light} sizes={sizes} className="crest-for-light" />
    </>
  )
}

/**
 * Imagen de un escudo dentro de `.crest`: ocupa la caja con `object-contain` y se escala según lo visible,
 * para que todos se perciban del mismo tamaño y ninguno se salga del disco. Decorativa (`alt=""`).
 */
function CrestPicture({ image, sizes, className }: Omit<CrestImageProps, 'light'> & { className?: string }) {
  if (!image) {
    return (
      // biome-ignore lint/performance/noImgElement: archivo estático pequeño, sin optimizador (2.7)
      <img
        src="/placeholder/escudo-generico.svg"
        alt=""
        width={96}
        height={96}
        className={cn('size-full object-contain', className)}
        style={crestVars(GENERIC_CREST_SCALE)}
      />
    )
  }
  return (
    <ClubImage
      image={image}
      alt=""
      sizes={sizes}
      className={cn('size-full object-contain', className)}
      style={{
        backgroundImage: 'none',
        objectPosition: 'center',
        ...(image.crestScale ? crestVars(image.crestScale) : null),
      }}
    />
  )
}
