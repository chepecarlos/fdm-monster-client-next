import { describe, expect, it } from 'vitest'
import { formatPositions, groupQueueItems } from '@/utils/queue-groups.util'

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
