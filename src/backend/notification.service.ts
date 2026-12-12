import { BaseService } from '@/backend/base.service'
import { ServerApi } from '@/backend/server.api'

export type NotificationLevel = 'error' | 'warning' | 'info'

export interface NotificationDto {
  id: number
  createdAt: string
  level: NotificationLevel
  /** What happened ("submitFailed", "submitRefused"), translated with `params` */
  code: string
  /** English text from the server, shown for codes the client does not know */
  message: string
  params: Record<string, string | number | boolean | null>
  printerId: number | null
  jobId: number | null
  read: boolean
}

export interface NotificationListDto {
  items: NotificationDto[]
  unreadCount: number
  totalCount: number
}

export class NotificationService extends BaseService {
  static async list(limit = 100) {
    return this.get<NotificationListDto>(`${ServerApi.notificationsRoute}?limit=${limit}`)
  }

  static async markAllRead() {
    return this.post(`${ServerApi.notificationsRoute}/read-all`)
  }

  static async remove(id: number) {
    return this.delete(`${ServerApi.notificationsRoute}/${id}`)
  }

  static async removeAll() {
    return this.delete(ServerApi.notificationsRoute)
  }
}
