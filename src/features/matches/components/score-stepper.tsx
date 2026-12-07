import { Minus, Plus } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { stepScore } from '../lib/quick-result'

const stepClass = cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'h-16 w-12 [&_svg]:size-6')

/**
 * Un marcador para la cancha (pulido, PR 4): el número grande al centro y − / + de 48 px a los lados, para
 * sumar un gol con el pulgar sin abrir el teclado; se puede seguir escribiendo. La etiqueta visible es el
 * nombre del equipo (la leyenda dice «Marcador»); el nombre accesible completo es «Goles de <equipo>».
 * Los equipos van alineados abajo: si un nombre ocupa dos líneas, los dos campos quedan a la misma altura.
 */
export function ScoreStepper({
  id,
  prefix,
  team,
  value,
  onChange,
  error,
  required,
}: {
  id: string
  /** «Goles de» o «Penales de»: completa el nombre accesible del campo. */
  prefix: string
  team: string
  value: string
  onChange: (value: string) => void
  error?: string
  required?: boolean
}) {
  const errorId = `${id}-error`
  const empty = value.trim() === '' || value.trim() === '0'
  return (
    <div className="grid content-end gap-1">
      <label htmlFor={id} className="leading-tight font-medium wrap-anywhere">
        <span className="sr-only">{prefix} </span>
        {team}
      </label>
      <div className="grid grid-cols-[3rem_minmax(0,1fr)_3rem] gap-1">
        <button
          type="button"
          aria-label={`Restar uno a ${team}`}
          aria-controls={id}
          disabled={empty}
          onClick={() => onChange(stepScore(value, -1))}
          className={stepClass}
        >
          <Minus aria-hidden="true" />
        </button>
        <input
          id={id}
          name={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          required={required}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="block h-16 w-full min-w-0 rounded-md border border-neutral-500 bg-paper px-1 text-center font-tight text-5xl leading-none font-black text-ink tabular-nums [font-stretch:62.5%] aria-invalid:border-2 aria-invalid:border-danger"
        />
        <button
          type="button"
          aria-label={`Sumar uno a ${team}`}
          aria-controls={id}
          onClick={() => onChange(stepScore(value, 1))}
          className={stepClass}
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
