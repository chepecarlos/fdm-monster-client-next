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

  const values: Record<string, unknown> = { ...params, file: params.fileName || t('notifications.thePrint') }
  let detail = t(`${ key }.detail`, values)
  if (notification.code === 'printFinished' && typeof params.durationSeconds === 'number') {
    detail += ` ${ t('notifications.tookTime', { time: formatDuration(params.durationSeconds) }) }`
  }
  if (notification.code === 'submitRecovered') {
    detail += ` ${ t(params.startedByServer ? 'notifications.startedByServer' : 'notifications.startedByPrinter') }`
  }
  if (notification.code === 'submitFailed') {
    detail +=
      params.requeuedAt !== null && params.requeuedAt !== undefined
        ? ` ${ t('notifications.requeued', { n: params.requeuedAt }) }`
        : ` ${ t('notifications.markedFailed') }`
  }
  return { title: t(`${ key }.title`, values), detail }
}

/** "45 min", "2 h 05 min" */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60))
  const hours = Math.floor(minutes / 60)
  return hours ? `${ hours } h ${ String(minutes % 60).padStart(2, '0') } min` : `${ minutes } min`
}
