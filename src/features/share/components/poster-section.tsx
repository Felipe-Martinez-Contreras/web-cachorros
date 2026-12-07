import { Download } from 'lucide-react'
import { CopyBlock } from '@/components/site/copy-block'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { PosterAdmin } from '../admin-queries'
import { SHARE_FORMATS, SHARE_TEMPLATE_LABELS, shareFilename, shareUrl, templateFormats } from '../lib/cards'
import { ShareFileButton } from './share-file-button'

type PosterFormat = 'vertical' | 'historia'

const FORMAT_NAMES: Record<PosterFormat, string> = { vertical: 'Publicación', historia: 'Historia' }

/**
 * La tarjeta del momento en la ficha del partido (el afiche P4 antes y el resultado final P6 después): vista
 * previa, «Descargar» por formato, «Compartir» y el texto sugerido. Las descargas son enlaces: funcionan sin
 * JavaScript.
 */
export function PosterSection({ card, heading }: { card: PosterAdmin; heading: string }) {
  const label = SHARE_TEMPLATE_LABELS[card.template]
  const urlOf = (format: PosterFormat) => shareUrl(card.template, card.id, format, card.version)
  const formats = templateFormats(card.template).filter(
    (format): format is PosterFormat => format === 'vertical' || format === 'historia',
  )
  // La vista previa es el primer formato que se ofrece (la P6 solo existe en 9:16).
  const preview = formats[0] ?? 'vertical'
  return (
    <section aria-labelledby={`tarjeta-${card.template}`} className="mb-10 grid gap-3">
      <h2 id={`tarjeta-${card.template}`} className="scroll-mt-20 text-lg font-bold">
        {heading}
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <PosterPreview
          src={urlOf(preview)}
          format={preview}
          alt={`Vista previa: ${label}, ${card.title}`}
          // En el celular, a lo más el 45 % del alto de la pantalla: «Descargar» y «Copiar texto» quedan cerca.
          className={
            preview === 'historia'
              ? 'max-w-[min(18rem,25.3svh)] md:max-w-none'
              : 'max-w-[min(18rem,36svh)] md:max-w-none'
          }
        />
        <div className="grid content-start gap-4">
          <ul className="grid gap-2">
            {formats.map((format) => {
              const name = `${label} ${SHARE_FORMATS[format].label}`
              const filename = shareFilename({ template: card.template, format }, card.slug)
              return (
                <li key={format} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {FORMAT_NAMES[format]} {SHARE_FORMATS[format].label}
                  </span>
                  <span className="flex gap-2">
                    <a
                      href={`${urlOf(format)}&descargar=1`}
                      download={filename}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      aria-label={`Descargar ${name}`}
                    >
                      <Download aria-hidden="true" />
                      Descargar
                    </a>
                    <ShareFileButton
                      url={urlOf(format)}
                      filename={filename}
                      title={card.title}
                      label={`Compartir ${name}`}
                    />
                  </span>
                </li>
              )
            })}
          </ul>
          <div className="grid gap-2">
            <h3 className="font-bold">Texto sugerido</h3>
            <CopyBlock
              text={card.caption}
              buttonLabel="Copiar texto"
              copiedMessage="Texto copiado: pégalo en tu publicación."
            />
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * La imagen siempre se pide al abrir la ficha: casi siempre ya está dibujada (se dibuja en segundo plano al
 * guardar el partido o su resultado) y, si no, la ruta la dibuja en la cola de 1. Mientras llega se ve el
 * estado de carga que hay detrás, y la imagen (opaca) lo tapa sola al cargar: sin JavaScript.
 */
function PosterPreview({
  src,
  format,
  alt,
  className,
}: {
  src: string
  format: PosterFormat
  alt: string
  className?: string
}) {
  const { width, height } = SHARE_FORMATS[format]
  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-md border border-neutral-200 bg-neutral-900',
        format === 'historia' ? 'aspect-[9/16]' : 'aspect-[4/5]',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 grid animate-pulse place-items-center p-4 text-center text-sm text-neutral-300 motion-reduce:animate-none"
      >
        Preparando la imagen…
      </div>
      {/* biome-ignore lint/performance/noImgElement: la tarjeta ya viene en su tamaño final. */}
      <img
        src={src}
        width={width}
        height={height}
        alt={alt}
        decoding="async"
        className="relative block h-full w-full object-cover"
      />
    </div>
  )
}
