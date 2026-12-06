'use client' // Cliente: penales según el marcador, subida y encuadre de la foto (tocar y zoom) antes de guardar.

import { ImageUp, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type FormEvent, type MouseEvent, useEffect, useId, useState } from 'react'
import { FormBody } from '@/components/admin/form-body'
import { useToast } from '@/components/admin/toast'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Field } from '@/components/ui/field'
import { prepareImage, UnreadableImageError } from '@/features/media/components/prepare-image'
import type { MediaThumbDTO } from '@/features/media/dto'
import { fotoFade, fotoPhotoBox, fotoPlacement } from '@/features/share/lib/foto'
import type { ActionResult } from '@/lib/action-result'
import type { QuickResultPhoto } from '../admin-queries'
import { CARD_PHOTO_ZOOM, clampCardZoom, penaltiesApply } from '../lib/quick-result'
import { quickResultSchema } from '../schemas'

type Photo = Pick<QuickResultPhoto, 'id' | 'src' | 'width' | 'height' | 'containsMinors'>

type Props = {
  action: (input: unknown) => Promise<ActionResult<{ id: string }>>
  /** Adónde volver al guardar (la ficha del partido, en su tarjeta). */
  doneHref: string
  homeName: string
  awayName: string
  /** Texto alternativo de la foto subida: «Foto del partido Segunda: Cachorros vs Rival». */
  photoAlt: string
  defaults: {
    homeScore: string
    awayScore: string
    homePenalties: string
    awayPenalties: string
    credit: string
    focalX: number
    focalY: number
    focalZoom: number
  }
  photo: Photo | null
}

type Errors = Partial<Record<string, string>>
type UploadResponse = { ok: true; data: MediaThumbDTO } | { ok: false; message: string }

/** La zona de la foto en la historia: la vista previa del recorte tiene su misma proporción. */
const PREVIEW_BOX = fotoPhotoBox('historia')

const toNumber = (value: string) => (value.trim() === '' ? null : Number(value))

/**
 * «Resultado rápido»: una sola pantalla para el celular. Marcador; penales solo si quedó empatado; foto
 * opcional para la tarjeta (se sube al elegirla), con punto focal (tocar la foto) y zoom; y el crédito.
 */
export function QuickResultForm({ action, doneHref, homeName, awayName, photoAlt, defaults, photo }: Props) {
  const uid = useId()
  const router = useRouter()
  const toast = useToast()
  const [homeScore, setHomeScore] = useState(defaults.homeScore)
  const [awayScore, setAwayScore] = useState(defaults.awayScore)
  const [homePenalties, setHomePenalties] = useState(defaults.homePenalties)
  const [awayPenalties, setAwayPenalties] = useState(defaults.awayPenalties)
  const [credit, setCredit] = useState(defaults.credit)
  const [focal, setFocal] = useState({ x: defaults.focalX, y: defaults.focalY })
  const [zoom, setZoom] = useState(clampCardZoom(defaults.focalZoom))
  const [current, setCurrent] = useState<Photo | null>(photo)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)

  const penalties = penaltiesApply(toNumber(homeScore), toNumber(awayScore))

  // Las fotos locales (vista previa antes de que el servidor responda) se liberan al cambiarlas.
  useEffect(() => {
    const src = current?.src
    return () => {
      if (src?.startsWith('blob:')) URL.revokeObjectURL(src)
    }
  }, [current?.src])

  async function choosePhoto(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setErrors((all) => ({ ...all, photoMediaId: undefined }))
    try {
      const blob = await prepareImage(file, 'photo')
      const local = URL.createObjectURL(blob)
      const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
        image.onerror = reject
        image.src = local
      })
      const body = new FormData()
      body.set('file', blob, file.name)
      body.set('altText', photoAlt)
      body.set('credit', credit.trim())
      body.set('kind', 'photo')
      const response = await fetch('/api/admin/media', { method: 'POST', body })
      const result = (await response.json().catch(() => null)) as UploadResponse | null
      if (!result?.ok) {
        URL.revokeObjectURL(local)
        setErrors((all) => ({ ...all, photoMediaId: result?.message ?? 'No se pudo subir la foto.' }))
        return
      }
      setCurrent({ id: result.data.id, src: local, ...size, containsMinors: result.data.containsMinors })
      setFocal({ x: 0.5, y: 0.3 })
      setZoom(CARD_PHOTO_ZOOM.default)
    } catch (error) {
      setErrors((all) => ({
        ...all,
        photoMediaId:
          error instanceof UnreadableImageError
            ? 'Tu navegador no puede leer este formato (¿foto HEIC?). Cámbiala a JPG.'
            : 'Se cortó la conexión al subir la foto. Inténtalo de nuevo.',
      }))
    } finally {
      setUploading(false)
    }
  }

  function pickFocal(event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const clamp = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000
    setFocal({
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = {
      homeScore,
      awayScore,
      homePenalties: penalties ? homePenalties : '',
      awayPenalties: penalties ? awayPenalties : '',
      photoMediaId: current?.id ?? '',
      focalX: focal.x,
      focalY: focal.y,
      focalZoom: zoom,
      credit,
    }
    const parsed = quickResultSchema.safeParse(values)
    if (!parsed.success) {
      const found: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '')
        found[key] ??= issue.message
      }
      setErrors(found)
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setSaving(true)
    setErrors({})
    setFormError(null)
    const result = await action(values)
    setSaving(false)
    if (!result.ok) {
      setFormError(result.message)
      const found: Errors = {}
      for (const [key, messages] of Object.entries(result.fieldErrors ?? {})) found[key] = messages[0]
      setErrors(found)
      return
    }
    toast({ variant: 'success', message: 'Resultado guardado. La tarjeta ya está lista.' })
    router.push(doneHref)
  }

  // La P6 se publica solo en historias: la vista previa es la zona de la foto en 9:16.
  const placement = current
    ? fotoPlacement(
        current.width,
        current.height,
        { focalX: focal.x, focalY: focal.y, focalZoom: zoom },
        'historia',
      )
    : null
  const crop = placement?.crop ?? null
  const offset = placement?.offset ?? 0
  const fadeStops = Array.from({ length: 41 }, (_, index) => index / 40)
    .map((y) => `rgba(11, 11, 12, ${(1 - fotoFade(y, 'historia')).toFixed(2)}) ${y * 100}%`)
    .join(', ')

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-6">
      <FormBody className="grid gap-6">
        {formError && <Alert variant="danger">{formError}</Alert>}

        <fieldset className="grid gap-3">
          <legend className="mb-2 text-lg font-bold">Marcador</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field
              name="homeScore"
              label={`Goles de ${homeName}`}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={homeScore}
              onChange={(event) => setHomeScore(event.target.value)}
              error={errors.homeScore}
              required
            />
            <Field
              name="awayScore"
              label={`Goles de ${awayName}`}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={awayScore}
              onChange={(event) => setAwayScore(event.target.value)}
              error={errors.awayScore}
              required
            />
          </div>
          {penalties && (
            <div className="grid grid-cols-2 gap-3">
              <p className="col-span-2 text-sm text-neutral-600">
                Quedó empatado. Si se definió por penales, escríbelos; si no, déjalos vacíos.
              </p>
              <Field
                name="homePenalties"
                label={`Penales de ${homeName}`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={homePenalties}
                onChange={(event) => setHomePenalties(event.target.value)}
                error={errors.homePenalties}
              />
              <Field
                name="awayPenalties"
                label={`Penales de ${awayName}`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={awayPenalties}
                onChange={(event) => setAwayPenalties(event.target.value)}
                error={errors.awayPenalties}
              />
            </div>
          )}
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="mb-2 text-lg font-bold">Foto para la tarjeta (opcional)</legend>
          {current ? (
            <>
              {current.containsMinors && (
                <Alert variant="warning">
                  Esta foto está marcada con menores de edad: la tarjeta saldrá sin foto.
                </Alert>
              )}
              <p className="text-sm text-neutral-600" id={`${uid}-focal-help`}>
                Toca la cara del jugador en la foto: queda a la altura justa en la tarjeta.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={pickFocal}
                  aria-label="Elegir el punto focal: toca la cara del jugador"
                  aria-describedby={`${uid}-focal-help`}
                  className="relative block w-full cursor-crosshair overflow-hidden rounded-md bg-neutral-100"
                  style={{ aspectRatio: `${current.width} / ${current.height}` }}
                >
                  {/* biome-ignore lint/performance/noImgElement: vista previa local (blob) o de la biblioteca. */}
                  <img src={current.src} alt="" className="absolute inset-0 size-full" />
                  {crop && (
                    <span
                      aria-hidden="true"
                      className="absolute border-2 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                      style={{
                        left: `${(crop.left / current.width) * 100}%`,
                        top: `${(crop.top / current.height) * 100}%`,
                        width: `${(crop.width / current.width) * 100}%`,
                        height: `${(crop.height / current.height) * 100}%`,
                      }}
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent"
                    style={{ left: `${focal.x * 100}%`, top: `${focal.y * 100}%` }}
                  />
                </button>
                {crop && (
                  <figure className="grid gap-1" aria-hidden="true">
                    <div
                      className="relative w-full overflow-hidden rounded-md bg-ink"
                      style={{ aspectRatio: `${PREVIEW_BOX.width} / ${PREVIEW_BOX.height}` }}
                    >
                      {offset > 0 && (
                        // Si la foto bajó, arriba va su borde desenfocado (como en la tarjeta).
                        // biome-ignore lint/performance/noImgElement: vista previa local del recorte.
                        <img
                          src={current.src}
                          alt=""
                          className="absolute inset-x-0 top-0 w-full object-cover object-top"
                          style={{
                            height: `${offset * 100 + 5}%`,
                            filter: 'grayscale(1) blur(12px) brightness(0.8)',
                          }}
                        />
                      )}
                      {/* biome-ignore lint/performance/noImgElement: vista previa local del recorte. */}
                      <img
                        src={current.src}
                        alt=""
                        className="absolute max-w-none"
                        style={{
                          // Si la foto bajó para que la cara quede bajo el título, parte más abajo.
                          width: `${(current.width / crop.width) * 100}%`,
                          height: `${((current.height * (1 - offset)) / crop.height) * 100}%`,
                          left: `${(-crop.left / crop.width) * 100}%`,
                          top: `${(offset - (crop.top * (1 - offset)) / crop.height) * 100}%`,
                          filter: 'grayscale(1) contrast(1.2) brightness(1.06)',
                        }}
                      />
                      <span
                        className="absolute inset-0"
                        style={{ backgroundImage: `linear-gradient(180deg, ${fadeStops})` }}
                      />
                    </div>
                    <figcaption className="text-sm text-neutral-600">
                      Así sale la foto en la historia (9:16)
                    </figcaption>
                  </figure>
                )}
              </div>
              <label className="grid gap-1" htmlFor={`${uid}-zoom`}>
                <span className="font-medium">Acercar: {Math.round(zoom * 100)} %</span>
                <input
                  id={`${uid}-zoom`}
                  type="range"
                  min={CARD_PHOTO_ZOOM.min}
                  max={CARD_PHOTO_ZOOM.max}
                  step={CARD_PHOTO_ZOOM.step}
                  value={zoom}
                  aria-valuetext={`${Math.round(zoom * 100)} %`}
                  onChange={(event) => setZoom(clampCardZoom(Number(event.target.value)))}
                  className="w-full accent-(--focus)"
                />
              </label>
              <div>
                <Button type="button" variant="outline" size="sm" onClick={() => setCurrent(null)}>
                  <Trash2 aria-hidden="true" />
                  Quitar foto
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-600">
              Sin foto, la tarjeta sale con los escudos y el marcador grandes.
            </p>
          )}
          <label
            htmlFor={`${uid}-file`}
            className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-neutral-300 px-4 py-2 font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--focus)"
          >
            <ImageUp aria-hidden="true" />
            {uploading ? 'Subiendo foto…' : current ? 'Cambiar foto' : 'Subir foto'}
            <input
              id={`${uid}-file`}
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploading}
              onChange={(event) => {
                void choosePhoto(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>
          {errors.photoMediaId && (
            <p role="alert" className="text-sm font-medium text-danger">
              {errors.photoMediaId}
            </p>
          )}
          <Field
            name="credit"
            label="Crédito de la foto"
            help="Sale en el texto sugerido como «Foto: Nombre». Se rellena con el último usado."
            value={credit}
            onChange={(event) => setCredit(event.target.value)}
            error={errors.credit}
            autoComplete="off"
            maxLength={120}
          />
        </fieldset>

        <div>
          <Button type="submit" size="lg" disabled={saving || uploading}>
            {saving ? 'Guardando…' : 'Guardar resultado'}
          </Button>
        </div>
      </FormBody>
    </form>
  )
}
