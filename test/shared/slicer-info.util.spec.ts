import { describe, expect, it } from 'vitest'
import { getSlicerInfo } from '@/shared/slicer-info.util'

describe('getSlicerInfo', () => {
  it.each([
    [{ slicerVersion: 'PrusaSlicer 2.9.7' }, 'PrusaSlicer', '2.9.7'],
    [{ slicerVersion: 'Snapmaker Orca 2.4.1' }, 'Snapmaker Orca', '2.4.1'],
    [{ slicerVersion: 'Snapmaker', generatedBy: 'Snapmaker' }, 'Snapmaker Orca', null],
    [{ slicerVersion: 'OrcaSlicer 2.3.0' }, 'OrcaSlicer', '2.3.0'],
    [{ slicerVersion: 'BambuStudio 02.00.01.50' }, 'Bambu Studio', '02.00.01.50'],
    [{ producer: 'PrusaSlicer 2.8.1+win64' }, 'PrusaSlicer', '2.8.1'],
    [{ slicerVersion: 'MySlicer_X 1.2' }, 'MySlicer X', '1.2']
  ])('reads %o', (metadata, name, version) => {
    expect(getSlicerInfo(metadata)).toMatchObject({ name, version })
  })

  it('is null without slicer information', () => {
    expect(getSlicerInfo({})).toBeNull()
    expect(getSlicerInfo(undefined)).toBeNull()
  })
})
