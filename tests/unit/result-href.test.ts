import { describe, expect, it } from 'vitest'
import { matchResultHref } from '@/features/matches/lib/result-href'

describe('enlace al resultado en el panel', () => {
  const id = '01a24cfe-b035-78a9-96ad-9a85b1341896'

  it('un partido del club va a «Resultado rápido»', () => {
    expect(matchResultHref({ id, clubSide: 'local' })).toBe(`/admin/partidos/${id}/resultado-rapido`)
    expect(matchResultHref({ id, clubSide: 'visita' })).toBe(`/admin/partidos/${id}/resultado-rapido`)
  })

  it('uno entre dos rivales va a la carga completa (no admite el resultado rápido)', () => {
    expect(matchResultHref({ id, clubSide: 'ninguno' })).toBe(`/admin/partidos/${id}/resultado`)
  })
})
