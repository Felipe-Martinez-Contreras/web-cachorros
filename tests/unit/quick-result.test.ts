import { describe, expect, it } from 'vitest'
import {
  CARD_PHOTO_ZOOM,
  clampCardZoom,
  DEFAULT_PHOTO_CREDIT,
  penaltiesApply,
  penaltiesLine,
  quickResolution,
  quickResultIssues,
  stepScore,
} from '@/features/matches/lib/quick-result'
import { ROUND_LABEL_OPTIONS, roundLabelChoices } from '@/features/matches/lib/round-label'
import { quickResultSchema } from '@/features/matches/schemas'

const score = (
  homeScore: number,
  awayScore: number,
  homePenalties: number | null = null,
  awayPenalties: number | null = null,
) => ({
  homeScore,
  awayScore,
  homePenalties,
  awayPenalties,
})

describe('reglas de los penales', () => {
  it('solo se ofrecen con el marcador empatado', () => {
    expect(penaltiesApply(1, 1)).toBe(true)
    expect(penaltiesApply(0, 0)).toBe(true)
    expect(penaltiesApply(2, 1)).toBe(false)
    expect(penaltiesApply(null, 1)).toBe(false)
  })

  it('un empate sin penales es válido (fase regular)', () => {
    expect(quickResultIssues(score(1, 1))).toEqual([])
    expect(quickResolution(score(1, 1))).toBe('normal')
  })

  it('rechaza penales sin empate', () => {
    expect(quickResultIssues(score(2, 1, 4, 3))).toEqual([
      { path: 'homePenalties', message: 'Los penales solo se cargan si el partido terminó empatado.' },
    ])
    expect(quickResultIssues(score(2, 1, null, 3))[0]?.path).toBe('awayPenalties')
  })

  it('exige los penales de los dos y que no terminen empatados', () => {
    expect(quickResultIssues(score(1, 1, 4, null))[0]?.path).toBe('awayPenalties')
    expect(quickResultIssues(score(1, 1, null, 3))[0]?.path).toBe('homePenalties')
    expect(quickResultIssues(score(1, 1, 4, 4))[0]?.message).toMatch(/no puede terminar empatada/)
  })

  it('con penales la definición es «penales» y la línea dice el marcador local – visita', () => {
    expect(quickResultIssues(score(1, 1, 4, 3))).toEqual([])
    expect(quickResolution(score(1, 1, 4, 3))).toBe('penales')
    expect(penaltiesLine(score(1, 1, 4, 3))).toBe('PENALES 4 – 3')
    expect(penaltiesLine(score(1, 1))).toBeNull()
  })
})

describe('crédito por defecto', () => {
  it('es el fotógrafo del club', () => {
    expect(DEFAULT_PHOTO_CREDIT).toBe('BF click Fotos')
  })
})

describe('lista de fases', () => {
  it('ofrece las rondas de la liguilla (la fecha regular es la opción vacía)', () => {
    expect(ROUND_LABEL_OPTIONS).toEqual([
      'Octavos de final',
      'Cuartos de final',
      'Semifinal',
      'Final',
      'Final campeón general',
    ])
    expect(roundLabelChoices(null).map((option) => option.value)).toEqual([...ROUND_LABEL_OPTIONS])
    expect(roundLabelChoices('Semifinal')).toHaveLength(ROUND_LABEL_OPTIONS.length)
  })

  it('conserva un rótulo escrito a mano antes de la lista', () => {
    expect(roundLabelChoices('Cuartos de final · Vuelta').at(-1)).toEqual({
      value: 'Cuartos de final · Vuelta',
      label: 'Cuartos de final · Vuelta (actual)',
    })
  })
})

describe('zoom de la foto de la tarjeta', () => {
  it('va de 1,0 a 1,6 con 1,2 por defecto', () => {
    expect(CARD_PHOTO_ZOOM).toMatchObject({ min: 1, max: 1.6, default: 1.2 })
    expect(clampCardZoom(0.5)).toBe(1)
    expect(clampCardZoom(2)).toBe(1.6)
    expect(clampCardZoom(1.35)).toBe(1.35)
    expect(clampCardZoom(Number.NaN)).toBe(1.2)
  })
})

describe('esquema del resultado rápido', () => {
  const base = {
    homeScore: '1',
    awayScore: '1',
    homePenalties: '',
    awayPenalties: '',
    photoMediaId: '',
    credit: '',
  }

  it('acepta el marcador solo, con el encuadre por defecto', () => {
    const parsed = quickResultSchema.safeParse(base)
    expect(parsed.success).toBe(true)
    expect(parsed.data).toMatchObject({ homeScore: 1, awayScore: 1, homePenalties: null, focalZoom: 1.2 })
  })

  it('marca el campo de los penales que no cuadran', () => {
    const parsed = quickResultSchema.safeParse({
      ...base,
      homeScore: '2',
      homePenalties: '4',
      awayPenalties: '3',
    })
    expect(parsed.success).toBe(false)
    expect(parsed.error?.issues[0]?.path).toEqual(['homePenalties'])
  })

  it('rechaza un zoom fuera de 1,0 a 1,6', () => {
    expect(quickResultSchema.safeParse({ ...base, focalZoom: 1.7 }).success).toBe(false)
    expect(quickResultSchema.safeParse({ ...base, focalZoom: 1.6 }).success).toBe(true)
  })
})

describe('stepScore (− / + del marcador)', () => {
  it('suma desde vacío y resta sin bajar de 0', () => {
    expect(stepScore('', 1)).toBe('1')
    expect(stepScore('2', 1)).toBe('3')
    expect(stepScore('2', -1)).toBe('1')
    expect(stepScore('0', -1)).toBe('0')
    expect(stepScore('', -1)).toBe('0')
  })
  it('no pasa de 99 y trata lo que no es número como 0', () => {
    expect(stepScore('99', 1)).toBe('99')
    expect(stepScore(' 3 ', 1)).toBe('4')
    expect(stepScore('x', 1)).toBe('1')
  })
})
