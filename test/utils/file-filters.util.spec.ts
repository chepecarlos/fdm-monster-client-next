import { describe, expect, it } from 'vitest'
import {
  emptyFileFilters,
  fileFacets,
  fileFilterOptions,
  fileFiltersFromQuery,
  fileFiltersToQuery,
  fileTotalGrams,
  hasFileFilters,
  isFileSort,
  matchesFileFilters,
  sortFiles
} from '@/utils/file-filters.util'

const prusaMmu = {
  metadata: {
    slicerVersion: 'PrusaSlicer 2.9.2',
    filamentType: 'PLA;petg',
    printerModel: 'COREONEMMU3',
    filamentUsedGrams: [10, 5.5]
  }
}
const orcaU1 = {
  metadata: { slicerVersion: 'Snapmaker Orca 2.4.1', filamentType: ['PLA'], printerModel: 'U1', totalPlates: 3 }
}
const unknown = { metadata: null }

describe('file filters', () => {
  it('reads the values of a file', () => {
    expect(fileFacets(prusaMmu)).toEqual({
      slicer: ['PrusaSlicer'],
      material: ['PLA', 'PETG'],
      model: ['COREONEMMU3'],
      plates: ['single']
    })
    expect(fileFacets(orcaU1).plates).toEqual(['multiple'])
    expect(fileFacets(unknown)).toEqual({ slicer: [], material: [], model: [], plates: ['single'] })
  })

  it('combines filters: any value of a filter, every filter', () => {
    const filters = { ...emptyFileFilters(), material: ['PETG', 'TPU'] }
    expect(matchesFileFilters(prusaMmu, filters)).toBe(true)
    expect(matchesFileFilters(orcaU1, filters)).toBe(false)

    const both = { ...emptyFileFilters(), material: ['PLA'], model: ['U1'] }
    expect(matchesFileFilters(prusaMmu, both)).toBe(false)
    expect(matchesFileFilters(orcaU1, both)).toBe(true)
    expect(matchesFileFilters(unknown, emptyFileFilters())).toBe(true)
    expect(hasFileFilters(emptyFileFilters())).toBe(false)
    expect(hasFileFilters(both)).toBe(true)
  })

  it('lists the options with counts, most used first', () => {
    const options = fileFilterOptions([prusaMmu, orcaU1, unknown])
    expect(options.material).toEqual([
      { value: 'PLA', count: 2 },
      { value: 'PETG', count: 1 }
    ])
    expect(options.slicer.map((o) => o.value)).toEqual(['PrusaSlicer', 'Snapmaker Orca'])
    expect(options.plates).toEqual([
      { value: 'single', count: 2 },
      { value: 'multiple', count: 1 }
    ])
  })

  it('keeps the filters in the address', () => {
    const filters = fileFiltersFromQuery({ material: ['PLA', 'PETG'], model: 'U1', plates: ['bogus', 'multiple'] })
    expect(filters).toEqual({ slicer: [], material: ['PLA', 'PETG'], model: ['U1'], plates: ['multiple'] })
    expect(fileFiltersToQuery({ tab: 'x', slicer: 'old' }, filters)).toEqual({
      tab: 'x',
      material: ['PLA', 'PETG'],
      model: ['U1'],
      plates: ['multiple']
    })
  })

  it('adds the grams of every filament', () => {
    expect(fileTotalGrams(prusaMmu)).toBe(15.5)
    expect(fileTotalGrams(orcaU1)).toBeNull()
    expect(fileTotalGrams({ metadata: { filamentUsedGrams: 7 } })).toBe(7)
  })
})

describe('sortFiles', () => {
  const files = [
    { fileName: 'b.gcode', createdAt: '2026-12-01', metadata: { gcodePrintTimeSeconds: 60, printerModel: 'MK4S' } },
    { fileName: 'a.gcode', createdAt: '2026-12-03', metadata: { filamentUsedGrams: [1, 2] } },
    { fileName: 'C10.gcode', createdAt: '2026-12-02', metadata: { gcodePrintTimeSeconds: 600, printerModel: 'COREONE', totalFilamentUsedGrams: 9 } },
    { fileName: 'C9.gcode', createdAt: '2026-11-30', metadata: null }
  ]
  const names = (sorted: typeof files) => sorted.map((f) => f.fileName)

  it('sorts by date, name, time, grams and model', () => {
    expect(names(sortFiles(files, 'created'))).toEqual(['a.gcode', 'C10.gcode', 'b.gcode', 'C9.gcode'])
    expect(names(sortFiles(files, 'name'))).toEqual(['a.gcode', 'b.gcode', 'C9.gcode', 'C10.gcode'])
    expect(names(sortFiles(files, 'time'))).toEqual(['C10.gcode', 'b.gcode', 'a.gcode', 'C9.gcode'])
    expect(names(sortFiles(files, 'grams'))).toEqual(['C10.gcode', 'a.gcode', 'b.gcode', 'C9.gcode'])
    expect(names(sortFiles(files, 'model'))).toEqual(['C10.gcode', 'b.gcode', 'a.gcode', 'C9.gcode'])
  })

  it('does not change the original list', () => {
    const copy = [...files]
    sortFiles(files, 'name')
    expect(files).toEqual(copy)
    expect(isFileSort('time')).toBe(true)
    expect(isFileSort('bogus')).toBe(false)
  })
})
