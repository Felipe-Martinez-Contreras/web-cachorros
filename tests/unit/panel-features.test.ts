import { describe, expect, it } from 'vitest'
import { isDisabledPanelPath, PANEL_FEATURES } from '@/config/panel'

describe('funciones del panel apagadas', () => {
  it('hoy Facebook y las tarjetas anteriores están apagadas', () => {
    expect(PANEL_FEATURES).toEqual({ facebook: false, legacyShareCards: false })
  })

  it('sus pantallas responden 404 desde el proxy', () => {
    for (const path of [
      '/admin/facebook',
      '/admin/facebook/',
      '/admin/facebook/ajustes',
      '/admin/facebook/publicadas',
      '/admin/configuracion/facebook',
      '/admin/partidos/01a24cfe-b035-78a9-96ad-9a85b1341896/facebook',
      '/admin/partidos/jornadas/2026-12-12_01a24cfe-b035-78a9-96ad-9a85b1341896',
    ]) {
      expect(isDisabledPanelPath(path), path).toBe(true)
    }
  })

  it('no toca las demás pantallas del panel', () => {
    for (const path of [
      '/admin',
      '/admin/partidos',
      '/admin/partidos/jornada',
      '/admin/partidos/01a24cfe-b035-78a9-96ad-9a85b1341896',
      '/admin/partidos/01a24cfe-b035-78a9-96ad-9a85b1341896/resultado-rapido',
      '/admin/configuracion',
      '/admin/configuracion/club',
      '/admin/facebookx',
      '/admin/redes',
    ]) {
      expect(isDisabledPanelPath(path), path).toBe(false)
    }
  })
})
