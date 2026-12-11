import { describe, expect, it } from 'vitest'
import { checkFilament, colorDistance, sameMaterial } from '@/shared/filament-check.util'

const slot = { tool: 1, color: '#FF0008', type: 'PLA', grams: 20 }
const tool = { head: 1, loaded: true, type: 'PLA', color: '#D72D2D', vendor: null, spoolId: 181, remainingGrams: 269 }

describe('filament check (OctoPrint + Spoolman)', () => {
  it('accepts a similar color with enough filament', () => {
    expect(checkFilament(slot, tool)).toEqual([])
  })

  it('warns when no spool is selected', () => {
    expect(checkFilament(slot, undefined)).toEqual([{ key: 'noSpool' }])
    expect(checkFilament(slot, { ...tool, loaded: false })).toEqual([{ key: 'noSpool' }])
  })

  it('warns about material, color and remaining grams', () => {
    expect(checkFilament(slot, { ...tool, type: 'PETG', color: '#00FF00', remainingGrams: 13.3 })).toEqual([
      { key: 'typeMismatch', expected: 'PLA', loaded: 'PETG' },
      { key: 'colorMismatch' },
      { key: 'notEnough', needed: '20.0', remaining: '13.3' }
    ])
  })

  it('does not warn about unknown values', () => {
    expect(checkFilament({ ...slot, color: null, grams: null }, { ...tool, type: null, remainingGrams: null })).toEqual([])
  })

  it('measures color distance', () => {
    expect(colorDistance('#000000', '#000000')).toBe(0)
    expect(colorDistance('#FF0000', '#00FF00')).toBeGreaterThan(150)
  })

  it('treats a more specific spool material as the same material', () => {
    expect(sameMaterial('PLA', 'Hyper PLA Plus')).toBe(true)
    expect(sameMaterial('PLA', 'PLA PLUS')).toBe(true)
    expect(sameMaterial('PETG', 'PLA')).toBe(false)
    expect(sameMaterial('PLA-CF', 'PLA')).toBe(true)
    expect(sameMaterial('PETG', 'PETG-CF')).toBe(true)
  })

  it('checks the real MK4s spools', () => {
    const negro = { head: 1, loaded: true, type: 'PLA', color: '#3A3C3B', vendor: 'Sunlu', spoolId: 37, remainingGrams: 0 }
    expect(checkFilament({ tool: 1, color: '#1A1A1A', type: 'PLA', grams: 26.59 }, negro)).toEqual([
      { key: 'notEnough', needed: '26.6', remaining: '0.0' }
    ])
    const blanco = { head: 0, loaded: true, type: 'Hyper PLA Plus', color: '#ECEAEA', vendor: 'Onyx', spoolId: 175, remainingGrams: 937.1 }
    expect(checkFilament({ tool: 0, color: '#E5E5E5', type: 'PLA', grams: 87.98 }, blanco)).toEqual([])
  })
})
