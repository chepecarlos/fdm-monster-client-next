import { describe, expect, it } from 'vitest'
import { filterPrinters } from '@/utils/printer-search.util'

const printers = [
  { name: 'CoreOne Maomao', type: 'OctoPrint' },
  { name: 'Lihua', type: 'Moonraker' },
  { name: 'Mini Bódega', type: 'PrusaLink' }
]
const names = (query: string | null) => filterPrinters(printers, query, (p) => p.type).map((p) => p.name)

describe('filterPrinters', () => {
  it('keeps every printer without a query', () => {
    expect(names('')).toHaveLength(3)
    expect(names(null)).toHaveLength(3)
    expect(names('   ')).toHaveLength(3)
  })

  it('ignores case and accents', () => {
    expect(names('MAOMAO')).toEqual(['CoreOne Maomao'])
    expect(names('bodega')).toEqual(['Mini Bódega'])
  })

  it('also searches the printer type', () => {
    expect(names('moonraker')).toEqual(['Lihua'])
  })

  it('needs every word, in any order', () => {
    expect(names('maomao core')).toEqual(['CoreOne Maomao'])
    expect(names('maomao lihua')).toEqual([])
  })
})
