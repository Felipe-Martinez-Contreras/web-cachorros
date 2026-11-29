import { describe, expect, it } from 'vitest'
import { groupHonours } from '@/features/history/lib/palmares'

const honour = (name: string, competitionName: string | null, year: number | null = null) => ({
  name,
  competitionName,
  year,
})

describe('groupHonours', () => {
  it('cuenta los títulos de cada competición, la de más títulos primero, con los años en orden', () => {
    expect(
      groupHonours([
        honour('Campeón Honor', 'Liga ANFA', 2019),
        honour('Copa de verano', null, 2021),
        honour('Campeón Senior', 'Liga ANFA', 2012),
      ]),
    ).toEqual([
      { competition: 'Liga ANFA', count: 2, years: [2012, 2019] },
      { competition: 'Copa de verano', count: 1, years: [2021] },
    ])
  })

  it('no cuenta los marcadores: sin títulos cargados, el palmarés queda vacío', () => {
    expect(
      groupHonours([honour('[COMPLETAR: título o campeonato obtenido]', '[COMPLETAR: competencia]')]),
    ).toEqual([])
    // Una competición con marcador se agrupa por el nombre del título.
    expect(groupHonours([honour('Campeón Honor', '[COMPLETAR: competencia]', 2020)])).toEqual([
      { competition: 'Campeón Honor', count: 1, years: [2020] },
    ])
  })
})
