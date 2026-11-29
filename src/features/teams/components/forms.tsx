'use client' // Cliente: formularios de rivales y canchas (react-hook-form + Zod).

import { EntityForm } from '@/components/admin/entity-form'
import type { MediaThumbDTO } from '@/features/media/dto'
import type { ActionResult } from '@/lib/action-result'
import { optionsFromLabels } from '@/lib/form-schemas'
import { crestCardStyleLabels } from '@/lib/labels'
import { type TeamFormValues, teamSchema, type VenueFormValues, venueSchema } from '../schemas'

type Action = (input: unknown) => Promise<ActionResult<unknown>>

export function TeamForm({
  action,
  defaults,
  crest,
  ownCrestLight,
}: {
  action: Action
  defaults: TeamFormValues
  crest: MediaThumbDTO | null
  /** Solo en la ficha del club propio: muestra «Escudo para fondo claro» (`null`: todavía sin imagen). */
  ownCrestLight?: MediaThumbDTO | null
}) {
  const isOwnClub = ownCrestLight !== undefined
  return (
    <EntityForm
      schema={teamSchema}
      action={action}
      defaultValues={defaults}
      mediaPreviews={{ crestMediaId: crest, crestLightMediaId: ownCrestLight ?? null }}
      redirectTo="/admin/rivales"
      cancelHref="/admin/rivales"
      fields={[
        { name: 'name', label: 'Nombre', type: 'text', placeholder: 'Deportivo Los Litres' },
        {
          name: 'shortName',
          label: 'Nombre corto',
          type: 'text',
          help: 'Para marcadores y tablas con poco espacio: «Los Litres».',
        },
        { name: 'commune', label: 'Comuna', type: 'text', required: false },
        {
          name: 'crestMediaId',
          label: 'Escudo',
          type: 'media',
          kind: 'logo',
          required: false,
          help: isOwnClub
            ? 'Con fondo transparente. Se ve directo sobre el negro del sitio (encabezado y pie), sin disco.'
            : 'Cuadrado y con fondo transparente si es posible. Sin escudo se muestran las iniciales.',
        },
        ...(isOwnClub
          ? [
              {
                name: 'crestLightMediaId' as const,
                label: 'Escudo para fondo claro',
                type: 'media' as const,
                kind: 'logo' as const,
                required: false,
                help: 'Opcional, con fondo transparente y letras oscuras. Se usa en las zonas blancas del sitio (partidos y tabla) y en las tarjetas para redes con disco blanco. Si queda vacío, ahí va el escudo normal.',
              },
            ]
          : []),
        {
          name: 'cardCrestStyle',
          label: 'Escudo monocromo en las tarjetas',
          type: 'select',
          options: optionsFromLabels(crestCardStyleLabels),
          help: 'Solo para las tarjetas de Facebook e Instagram, que son negras: si los colores del escudo no combinan, usa blanco o grises. El sitio lo sigue mostrando a color.',
        },
      ]}
    />
  )
}

export function VenueForm({ action, defaults }: { action: Action; defaults: VenueFormValues }) {
  return (
    <EntityForm
      schema={venueSchema}
      action={action}
      defaultValues={defaults}
      redirectTo="/admin/canchas"
      cancelHref="/admin/canchas"
      fields={[
        { name: 'name', label: 'Nombre', type: 'text', placeholder: 'Estadio Municipal' },
        { name: 'address', label: 'Dirección', type: 'text', required: false },
        { name: 'commune', label: 'Comuna', type: 'text', required: false },
        {
          name: 'location',
          label: 'Ubicación en el mapa',
          type: 'text',
          required: false,
          placeholder: '-35.0123, -71.4567',
          help: 'Pega el enlace de Google Maps (el largo, copiado desde la barra del navegador) o las coordenadas. Con esto el sitio ofrece «Cómo llegar».',
        },
        {
          name: 'isHome',
          label: 'Es una cancha del club',
          type: 'checkbox',
          help: 'Se propone por defecto cuando el club juega de local.',
        },
        {
          name: 'notes',
          label: 'Indicaciones',
          type: 'textarea',
          required: false,
          maxLength: 300,
          help: 'Por ejemplo: «entrada por el portón de calle Los Aromos».',
        },
      ]}
    />
  )
}
