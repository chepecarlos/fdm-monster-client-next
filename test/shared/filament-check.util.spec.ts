import { describe, expect, it } from 'vitest'
import { checkFilament, colorDistance } from '@/shared/filament-check.util'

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
})
