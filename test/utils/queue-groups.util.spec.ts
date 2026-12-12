import { describe, expect, it } from 'vitest'
import { formatPositions, groupQueueItems, sortQueueGroups } from '@/utils/queue-groups.util'

const item = (jobId: number, printerId: number, fileName: string, queuePosition: number) => ({
  jobId,
  printerId,
  fileName,
  fileStorageId: fileName,
  queuePosition
})

describe('groupQueueItems', () => {
  it('joins the copies of the same file on the same printer', () => {
    const groups = groupQueueItems([
      item(10, 2, 'Soporte.gcode', 2),
      item(11, 2, 'Soporte.gcode', 3),
      item(12, 2, 'Soporte.gcode', 4),
      item(20, 6, 'Base.gcode', 0),
      item(21, 6, 'Base.gcode', 1),
      item(22, 2, 'Otro.gcode', 5),
      item(23, 6, 'Soporte.gcode', 2)
    ])

    expect(groups.map((g) => [g.jobId, g.count, g.jobIds, g.positions])).toEqual([
      [10, 3, [10, 11, 12], [2, 3, 4]],
      [20, 2, [20, 21], [0, 1]],
      [22, 1, [22], [5]],
      [23, 1, [23], [2]]
    ])
  })

  it('keeps the copies in queue order when the list is not sorted', () => {
    const groups = groupQueueItems([item(11, 2, 'A.gcode', 3), item(10, 2, 'A.gcode', 1)])
    expect(groups[0].jobIds).toEqual([10, 11])
    expect(groups[0].queuePosition).toBe(1)
  })
})

describe('formatPositions', () => {
  it('shows a range for consecutive positions', () => {
    expect(formatPositions([2])).toBe('2')
    expect(formatPositions([2, 3, 4])).toBe('2-4')
    expect(formatPositions([0, 2, 5])).toBe('0, 2, 5')
  })
})

describe('sortQueueGroups', () => {
  const rows = [
    { jobId: 1, printerId: 2, printerName: 'MK4s', fileName: 'Soporte.gcode', queuePosition: 2, createdAt: '2026-12-11T20:17:00Z' },
    { jobId: 2, printerId: 6, printerName: 'Lihua', fileName: 'Base.gcode', queuePosition: 0, createdAt: '2026-12-11T20:05:00Z' },
    { jobId: 3, printerId: 2, printerName: 'MK4s', fileName: 'Asa.gcode', queuePosition: 0, createdAt: '2026-12-11T21:00:00Z' },
    { jobId: 4, printerId: 6, printerName: 'Lihua', fileName: 'Zeta.gcode', queuePosition: 1, createdAt: '2026-12-11T19:00:00Z' }
  ]
  const ids = (sorted: typeof rows) => sorted.map((r) => r.jobId)

  it('keeps the server order without a sort', () => {
    expect(ids(sortQueueGroups(rows, []))).toEqual([1, 2, 3, 4])
  })

  it('sorts by position with the next job of every printer first', () => {
    expect(ids(sortQueueGroups(rows, [{ key: 'queuePosition', order: 'asc' }]))).toEqual([2, 3, 4, 1])
  })

  it('sorts by printer keeping its queue order, and by file name or time both ways', () => {
    expect(ids(sortQueueGroups(rows, [{ key: 'printerName', order: 'asc' }]))).toEqual([2, 4, 3, 1])
    expect(ids(sortQueueGroups(rows, [{ key: 'fileName', order: 'desc' }]))).toEqual([4, 1, 2, 3])
    expect(ids(sortQueueGroups(rows, [{ key: 'createdAt', order: 'asc' }]))).toEqual([4, 2, 1, 3])
  })
})
