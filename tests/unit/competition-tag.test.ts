import { describe, expect, it } from 'vitest'
import { COMPETITION_TAG_MAX, competitionTag } from '@/features/matches/lib/competition-tag'

describe('competencia en la franja de la tarjeta de partido', () => {
  it('muestra el nombre entero si es corto', () => {
    expect(competitionTag('Copa Maule', 'copa')).toBe('Copa Maule')
    expect(competitionTag('  Liga  ANFA ', 'liga')).toBe('Liga ANFA')
  })

  it('con un nombre largo, muestra el tipo de competencia y nunca «…»', () => {
    const long = 'Campeonato Oficial de la Asociación de Fútbol de Sagrada Familia'
    expect(competitionTag(long, 'liga')).toBe('Campeonato')
    expect(competitionTag(long, 'copa')).toBe('Copa')
    expect(competitionTag(long, 'regional')).toBe('Regional')
    expect(competitionTag('x'.repeat(COMPETITION_TAG_MAX + 1), 'amistoso')).toBe('Amistoso')
    expect(competitionTag(long, 'verano')).not.toContain('…')
  })

  it('no muestra un marcador pendiente ni un nombre vacío', () => {
    expect(competitionTag('Campeonato [COMPLETAR: x]', 'liga')).toBe('Campeonato')
    expect(competitionTag('[COMPLETAR: competencia]', 'nacional')).toBe('Nacional')
    expect(competitionTag('', 'copa')).toBe('Copa')
  })
})
