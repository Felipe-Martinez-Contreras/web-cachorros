import { describe, expect, it } from 'vitest'
import { formatPlace, splitScores } from '@/lib/format'

describe('formatPlace', () => {
  it('no repite la comuna ni la región si la dirección ya las trae', () => {
    expect(formatPlace('Av. Esperanza 160, Sagrada Familia, Maule', 'Sagrada Familia', 'Maule')).toBe(
      'Av. Esperanza 160, Sagrada Familia, Maule',
    )
  })
  it('agrega la comuna y la región que faltan, sin distinguir mayúsculas', () => {
    expect(formatPlace('Av. Esperanza 160', 'Sagrada Familia', 'Maule')).toBe(
      'Av. Esperanza 160, Sagrada Familia, Maule',
    )
    expect(formatPlace('Av. Esperanza 160, sagrada familia', 'Sagrada Familia', 'Maule')).toBe(
      'Av. Esperanza 160, sagrada familia, Maule',
    )
  })
  it('sin dirección deja solo la comuna y la región', () => {
    expect(formatPlace(null, 'Sagrada Familia', null)).toBe('Sagrada Familia')
    expect(formatPlace('', null, null)).toBe('')
  })
})

describe('splitScores', () => {
  it('aparta los marcadores del resto del titular', () => {
    expect(splitScores('Los Cachorros vence 1-0 a Atlético Comercio')).toEqual([
      { text: 'Los Cachorros vence ', score: false },
      { text: '1-0', score: true },
      { text: ' a Atlético Comercio', score: false },
    ])
  })
  it('reconoce marcadores con espacios o guion largo y titulares sin marcador', () => {
    expect(splitScores('Empate 2 - 2').map((part) => part.score)).toEqual([false, true])
    expect(splitScores('Ganamos 3–1').at(-1)).toEqual({ text: '3–1', score: true })
    expect(splitScores('Nueva sede social')).toEqual([{ text: 'Nueva sede social', score: false }])
  })
})
