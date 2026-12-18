import { describe, expect, it } from 'vitest'
import { matchPrinterModel, normalizePrinterModel } from '@/utils/printer-model.util'

describe('normalizePrinterModel', () => {
  it('treats the slicer id and the friendly name as the same machine', () => {
    expect(normalizePrinterModel('COREONE')).toBe('coreone')
    expect(normalizePrinterModel('Prusa CORE One')).toBe('coreone')
    expect(normalizePrinterModel('Original Prusa MK4S')).toBe('mk4s')
    expect(normalizePrinterModel('Core One + MMU3')).toBe('coreonemmu3')
    expect(normalizePrinterModel('  Snapmaker U1 ')).toBe('snapmakeru1')
  })
})

describe('matchPrinterModel', () => {
  it('matches equal models', () => {
    expect(matchPrinterModel('Snapmaker U1', 'Snapmaker U1')).toBe('match')
    expect(matchPrinterModel('Core One', 'COREONE')).toBe('match')
  })

  it('flags a file for another machine, MMU variants included', () => {
    expect(matchPrinterModel('COREONE', 'Snapmaker U1')).toBe('mismatch')
    expect(matchPrinterModel('COREONE', 'COREONEMMU3')).toBe('mismatch')
  })

  it('says nothing when either model is missing', () => {
    expect(matchPrinterModel(null, 'COREONE')).toBe('unknown')
    expect(matchPrinterModel('COREONE', '')).toBe('unknown')
    expect(matchPrinterModel(undefined, undefined)).toBe('unknown')
  })
})
