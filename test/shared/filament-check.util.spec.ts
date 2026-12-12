import { describe, expect, it } from 'vitest'
import {
  allHeadsChosen,
  checkFilament,
  colorDistance,
  defaultFilamentSettings,
  filamentCheckRows,
  needsFilamentReview,
  replenishRisks,
  sameMaterial,
  suggestedHeads
} from '@/shared/filament-check.util'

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

describe('filament settings', () => {
  it('uses the color tolerance, extra grams and material setting', () => {
    expect(checkFilament(slot, tool, { ...defaultFilamentSettings, colorTolerance: 50 })).toEqual([{ key: 'colorMismatch' }])

    expect(checkFilament(slot, { ...tool, remainingGrams: 25 }, { ...defaultFilamentSettings, extraGrams: 10 })).toEqual([
      { key: 'notEnough', needed: '20.0', remaining: '25.0' }
    ])

    expect(checkFilament(slot, { ...tool, type: 'PETG' }, { ...defaultFilamentSettings, checkMaterial: false })).toEqual([])
  })

  const u1 = {
    supported: true as const,
    mode: 'remap' as const,
    machineType: 'U1',
    loaded: [
      { head: 0, loaded: true, type: 'PLA', color: '#FFFFFF', vendor: null },
      { head: 1, loaded: true, type: 'PETG', color: '#000000', vendor: null },
      { head: 2, loaded: false, type: null, color: null, vendor: null }
    ],
    required: [
      { tool: 0, color: '#FAFAFA', type: 'PLA', grams: 10 },
      { tool: 1, color: '#FF0000', type: 'PLA', grams: 5 }
    ],
    suggested: [
      { tool: 0, head: 0 },
      { tool: 1, head: 1 }
    ]
  }

  it('warns about the chosen U1 tool heads', () => {
    const rows = filamentCheckRows(u1, suggestedHeads(u1))
    expect(rows[0].warnings).toEqual([])
    expect(rows[1].warnings).toEqual([{ key: 'typeMismatch', expected: 'PLA', loaded: 'PETG' }, { key: 'colorMismatch' }])

    const shared = filamentCheckRows(u1, { 0: 0, 1: 0 })
    expect(shared[0].warnings).toEqual([{ key: 'sharedHead', list: '2' }])
    expect(filamentCheckRows(u1, { 0: 0, 1: null })[1].warnings).toEqual([{ key: 'noFilament' }])
    expect(allHeadsChosen(u1, { 0: 0, 1: null })).toBe(false)
  })

  it('decides when the filament dialog is shown', () => {
    const ok = [{ slot, tool, warnings: [] }]
    const warn = [{ slot, tool, warnings: [{ key: 'colorMismatch' as const }] }]
    const s = defaultFilamentSettings

    expect(needsFilamentReview(ok, true, s)).toBe(true)
    expect(needsFilamentReview(ok, true, { ...s, reviewMode: 'warnings' })).toBe(false)
    expect(needsFilamentReview(warn, true, { ...s, reviewMode: 'warnings' })).toBe(true)
    expect(needsFilamentReview(warn, true, { ...s, reviewMode: 'never' })).toBe(false)
    expect(needsFilamentReview(warn, true, { ...s, reviewMode: 'never', blockOnWarnings: true })).toBe(true)
    // A U1 filament without a tool head always needs the dialog
    expect(needsFilamentReview(ok, false, { ...s, reviewMode: 'never' })).toBe(true)
  })
})

describe('U1 auto replenish', () => {
  // Gyokuyou when GachaPop was sent: white PLA in tool head 4, blue and black PLA, light blue PETG
  const gyokuyou = {
    supported: true as const,
    mode: 'remap' as const,
    machineType: 'Snapmaker U1',
    loaded: [
      { head: 0, loaded: true, type: 'PLA', color: '#003776', vendor: 'Generic' },
      { head: 1, loaded: true, type: 'PLA', color: '#000000', vendor: 'Generic' },
      { head: 2, loaded: true, type: 'PETG', color: '#8BD5EE', vendor: 'Generic' },
      { head: 3, loaded: true, type: 'PLA', color: '#FFFFFF', vendor: 'Generic' }
    ],
    required: [{ tool: 1, color: '#FFFFFF', type: 'PLA', grams: 300 }],
    suggested: [{ tool: 1, head: 3 }],
    autoReplenish: { enabled: true, ignoreColor: true }
  }

  it('warns when a tool head running out may continue with another color', () => {
    expect(replenishRisks(gyokuyou, { 1: 3 })).toEqual([{ tool: 1, head: 3, others: [0, 1] }])
  })

  it('does not warn when the color is kept, replenish is off or the colors are the same', () => {
    expect(replenishRisks({ ...gyokuyou, autoReplenish: { enabled: true, ignoreColor: false } }, { 1: 3 })).toEqual([])
    expect(replenishRisks({ ...gyokuyou, autoReplenish: { enabled: false, ignoreColor: true } }, { 1: 3 })).toEqual([])
    expect(replenishRisks({ ...gyokuyou, autoReplenish: null }, { 1: 3 })).toEqual([])
    // The light blue PETG head has no other PETG to continue with
    expect(replenishRisks({ ...gyokuyou, required: [{ tool: 1, color: '#8BD5EE', type: 'PETG', grams: 5 }] }, { 1: 2 })).toEqual([])
  })
})

