import { defineStore } from 'pinia'
import { NotificationService, type NotificationDto } from '@/backend/notification.service'

interface State {
  items: NotificationDto[]
  unreadCount: number
  totalCount: number
  loaded: boolean
}

/** The notification center (bell in the top bar), shared by every user and kept on the server */
export const useNotificationsStore = defineStore('notifications', {
  state: (): State => ({ items: [], unreadCount: 0, totalCount: 0, loaded: false }),
  getters: {
    hasUnreadErrors: (state) => state.items.some((n) => !n.read && n.level === 'error')
  },
  actions: {
    async load() {
      const list = await NotificationService.list()
      this.items = list.items
      this.unreadCount = list.unreadCount
      this.totalCount = list.totalCount
      this.loaded = true
    },
    /** A new notification pushed by the server */
    received(notification: NotificationDto) {
      if (this.items.some((n) => n.id === notification.id)) return
      this.items.unshift(notification)
      this.totalCount++
      if (!notification.read) this.unreadCount++
    },
    async markAllRead() {
      await NotificationService.markAllRead()
      this.items.forEach((n) => (n.read = true))
      this.unreadCount = 0
    },
    async remove(id: number) {
      await NotificationService.remove(id)
      const index = this.items.findIndex((n) => n.id === id)
      if (index >= 0) {
        if (!this.items[index].read) this.unreadCount--
        this.items.splice(index, 1)
        this.totalCount--
      }
    },
    async removeAll() {
      await NotificationService.removeAll()
      this.items = []
      this.unreadCount = 0
      this.totalCount = 0
    }
  }
})
