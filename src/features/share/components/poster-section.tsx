import { Download } from 'lucide-react'
import { CopyBlock } from '@/components/site/copy-block'
import { buttonVariants } from '@/components/ui/button'
import type { PosterAdmin } from '../admin-queries'
import { SHARE_FORMATS, SHARE_TEMPLATE_LABELS, shareFilename, shareUrl, templateFormats } from '../lib/cards'
import { CardPreview } from './card-preview'
import { ShareFileButton } from './share-file-button'

const FORMAT_HINTS = {
  vertical: 'Facebook e Instagram',
  historia: 'historias y estados de WhatsApp',
} as const

/**
 * Una tarjeta con zonas (afiche P4 o resultado P6) en la ficha del partido: vista previa (4:5), descarga y
 * «Compartir» de los dos formatos, y el texto sugerido para copiar. Las descargas son enlaces: funcionan sin
 * JavaScript.
 */
export function PosterSection({
  card: afiche,
  heading,
  description,
}: {
  card: PosterAdmin
  heading: string
  description: string
}) {
  const label = SHARE_TEMPLATE_LABELS[afiche.template]
  const urlOf = (format: 'vertical' | 'historia') =>
    shareUrl(afiche.template, afiche.id, format, afiche.version)
  const formats = templateFormats(afiche.template).filter(
    (format): format is 'vertical' | 'historia' => format === 'vertical' || format === 'historia',
  )
  // La vista previa es el primer formato que se ofrece (la P6 solo existe en 9:16).
  const preview = formats[0] ?? 'vertical'
  return (
    <section aria-labelledby={`tarjeta-${afiche.template}`} className="mb-10 grid gap-3">
      <h2 id={`tarjeta-${afiche.template}`} className="scroll-mt-20 text-lg font-bold">
        {heading}
      </h2>
      <p className="text-neutral-600">{description}</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <CardPreview
          src={urlOf(preview)}
          cached={afiche.previewCached}
          alt={`Vista previa: ${label}, ${afiche.title}`}
          format={preview}
          className={preview === 'historia' ? 'aspect-[9/16]' : 'aspect-[4/5]'}
        />
        <div className="grid content-start gap-4">
          <ul className="grid gap-2">
            {formats.map((format) => {
              const name = `${label} ${SHARE_FORMATS[format].label}`
              const filename = shareFilename({ template: afiche.template, format }, afiche.slug)
              return (
                <li key={format} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">
                    <span className="font-semibold">{SHARE_FORMATS[format].label}</span>{' '}
                    <span className="text-neutral-600">· {FORMAT_HINTS[format]}</span>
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
                      title={afiche.title}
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
              text={afiche.caption}
              buttonLabel="Copiar texto"
              copiedMessage="Texto copiado: pégalo en tu publicación."
            />
          </div>
        </div>
      </div>
    </section>
  )
}
