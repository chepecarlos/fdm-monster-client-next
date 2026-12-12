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
