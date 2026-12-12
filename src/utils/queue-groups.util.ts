export interface QueueRow {
  jobId: number
  printerId: number
  fileName: string
  fileStorageId?: string | null
  queuePosition: number
}

export type QueueGroup<T extends QueueRow> = T & {
  /** Jobs of the group, in queue order */
  jobIds: number[]
  /** Queue positions of the jobs of the group, in queue order */
  positions: number[]
  count: number
}

/**
 * Joins the copies of the same file queued on the same printer into one row (the first copy keeps its data), in
 * the order the files first appear.
 */
export function groupQueueItems<T extends QueueRow>(items: T[]): QueueGroup<T>[] {
  const groups = new Map<string, QueueGroup<T>>()
  for (const item of [...items].sort((a, b) => a.printerId - b.printerId || a.queuePosition - b.queuePosition)) {
    const key = `${item.printerId}|${item.fileStorageId ?? item.fileName}`
    const group = groups.get(key)
    if (group) {
      group.jobIds.push(item.jobId)
      group.positions.push(item.queuePosition)
      group.count++
    } else {
      groups.set(key, { ...item, jobIds: [item.jobId], positions: [item.queuePosition], count: 1 })
    }
  }
  const order = new Map(items.map((item, index) => [item.jobId, index]))
  return [...groups.values()].sort((a, b) => order.get(a.jobId)! - order.get(b.jobId)!)
}

/** "2", or "2-4" for consecutive positions, or "0, 2, 5" */
export function formatPositions(positions: number[]): string {
  if (positions.length === 1) return `${positions[0]}`
  const consecutive = positions.every((p, i) => i === 0 || p === positions[i - 1] + 1)
  return consecutive ? `${positions[0]}-${positions[positions.length - 1]}` : positions.join(', ')
}

export interface QueueSort {
  key: string
  order?: 'asc' | 'desc' | boolean
}

type SortableRow = QueueRow & { printerName?: string; createdAt?: string | Date }

const byText = (a?: string, b?: string) => (a ?? '').localeCompare(b ?? '', undefined, { numeric: true, sensitivity: 'base' })

/**
 * Sorts the queue rows by the clicked column: position (next jobs of every printer first), printer or file name,
 * or queued time. Ties keep the printer and its queue order. No sort keeps the order of the server.
 */
export function sortQueueGroups<T extends SortableRow>(rows: T[], sortBy: QueueSort[]): T[] {
  const sort = sortBy[0]
  if (!sort) return rows

  const direction = sort.order === 'desc' ? -1 : 1
  const queueOrder = (a: T, b: T) => byText(a.printerName, b.printerName) || a.queuePosition - b.queuePosition
  const compare: Record<string, (a: T, b: T) => number> = {
    queuePosition: (a, b) => a.queuePosition - b.queuePosition,
    printerName: (a, b) => byText(a.printerName, b.printerName),
    fileName: (a, b) => byText(a.fileName, b.fileName),
    createdAt: (a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime()
  }
  const byColumn = compare[sort.key]
  if (!byColumn) return rows
  return [...rows].sort((a, b) => direction * byColumn(a, b) || queueOrder(a, b))
}
