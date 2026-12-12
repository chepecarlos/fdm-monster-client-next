import { describe, expect, it } from 'vitest'
import { transformToPlateView } from '@/queries/global-queue.query'
import type { GlobalQueueResponse } from '@/backend/print-queue.service'

const item = (
  jobId: number,
  fileName: string,
  printerId: number,
  filamentColors?: string[] | null,
  estimatedTimeSeconds?: number,
  filamentGrams?: number
) => ({
  jobId,
  fileName,
  printerId,
  printerName: `Printer ${ printerId }`,
  queuePosition: 0,
  status: 'QUEUED',
  createdAt: new Date(),
  filamentColors,
  filamentType: filamentColors?.length ? 'PLA;PLA;PETG' : null,
  fileStorageId: filamentColors?.length ? 'file-a' : null,
  thumbnails: filamentColors?.length ? [{ index: 0, width: 16, height: 16, format: 'png', size: 10 }] : [],
  estimatedTimeSeconds,
  filamentGrams
})

describe('transformToPlateView', () => {
  it('groups jobs by file name and keeps the filament colors', () => {
    const response: GlobalQueueResponse = {
      items: [
        item(1, 'a.gcode', 1, null, undefined, 0),
        item(2, 'a.gcode', 2, ['#FF0000', '#00FF00'], 4320, 18.89),
        item(3, 'b.gcode', 1)
      ],
      page: 1,
      pageSize: 50,
      totalCount: 3,
      totalPages: 1
    }

    const view = transformToPlateView(response)

    expect(view.totalPlates).toBe(2)
    expect(view.plates[0]).toMatchObject({
      fileName: 'a.gcode',
      totalQueued: 2,
      filamentColors: ['#FF0000', '#00FF00'],
      filamentTypes: ['PLA', 'PETG'],
      fileStorageId: 'file-a',
      estimatedTimeSeconds: 4320,
      filamentGrams: 18.89
    })
    expect(view.plates[1]).toMatchObject({ fileName: 'b.gcode', totalQueued: 1, filamentColors: [], filamentTypes: [] })
    expect(view.plates[0].thumbnails).toHaveLength(1)
    expect(view.plates[1].fileStorageId).toBeNull()
    expect(view.plates[1].estimatedTimeSeconds).toBeUndefined()
    expect(view.plates[1].filamentGrams).toBeUndefined()
  })

  it('lists every printer once with its number of copies and its first queued job', () => {
    const item = (jobId: number, printerId: number, printerName: string, queuePosition: number) => ({
      jobId,
      fileName: 'Soporte.gcode',
      printerId,
      printerName,
      queuePosition,
      status: 'QUEUED',
      createdAt: new Date()
    })
    const view = transformToPlateView({
      items: [item(12, 2, 'MK4s', 4), item(10, 2, 'MK4s', 2), item(11, 2, 'MK4s', 3), item(20, 6, 'Lihua', 0)],
      page: 1,
      pageSize: 50,
      totalCount: 4,
      totalPages: 1
    })

    expect(view.plates[0].printers).toEqual([
      { printerId: 2, printerName: 'MK4s', queuePosition: 2, jobId: 10, count: 3 },
      { printerId: 6, printerName: 'Lihua', queuePosition: 0, jobId: 20, count: 1 }
    ])
    expect(view.plates[0].totalQueued).toBe(4)
  })
})
