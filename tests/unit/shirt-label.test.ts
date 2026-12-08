import { describe, expect, it } from 'vitest'
import { seriesShirtLabel } from '@/features/matches/lib/shirt-label'

describe('camiseta de «Nuestras series»', () => {
  it('usa el número de la serie', () => {
    expect(seriesShirtLabel('Senior 35')).toBe('35')
    expect(seriesShirtLabel('Sub 17')).toBe('17')
  })

  it('usa el ordinal de las series adultas', () => {
    expect(seriesShirtLabel('Segunda')).toBe('2ª')
    expect(seriesShirtLabel('Tercera')).toBe('3ª')
    expect(seriesShirtLabel('Primera B')).toBe('1ª')
  })

  it('deja lisa la de honor y usa una sigla en las demás', () => {
    expect(seriesShirtLabel('Honor')).toBe('')
    expect(seriesShirtLabel('Serie de Honor')).toBe('')
    expect(seriesShirtLabel('Juvenil')).toBe('JUV')
    expect(seriesShirtLabel('Damas')).toBe('DAM')
    expect(seriesShirtLabel('Ñandúes')).toBe('NAN')
    expect(seriesShirtLabel('')).toBe('')
  })
})
