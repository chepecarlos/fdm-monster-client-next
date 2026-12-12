import { i18n } from '@/plugins/i18n'
import type { NotificationDto } from '@/backend/notification.service'

/** Title and detail of a notification in the user's language; the server text for codes not known here */
export function notificationText(notification: Pick<NotificationDto, 'code' | 'message' | 'params'>): {
  title: string
  detail: string
} {
  // Dynamic keys: the typed t() of vue-i18n is too deep for TypeScript here
  const { t, te } = i18n.global as unknown as {
    t: (key: string, params?: Record<string, unknown>) => string
    te: (key: string) => boolean
  }
  const params = notification.params ?? {}
  const key = `notifications.codes.${ notification.code }`
  if (!te(`${ key }.title`)) {
    return { title: notification.message, detail: '' }
  }

  let detail = t(`${ key }.detail`, params as Record<string, unknown>)
  if (notification.code === 'submitFailed') {
    detail +=
      params.requeuedAt !== null && params.requeuedAt !== undefined
        ? ` ${ t('notifications.requeued', { n: params.requeuedAt }) }`
        : ` ${ t('notifications.markedFailed') }`
  }
  return { title: t(`${ key }.title`, params as Record<string, unknown>), detail }
}
