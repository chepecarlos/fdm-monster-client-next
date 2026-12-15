<template>
  <div class="text-center">
    <v-menu
      v-model="menu"
      :close-on-content-click="false"
      location="bottom"
      width="520"
      max-width="calc(100vw - 16px)"
    >
      <template #activator="{ props }">
        <v-tooltip location="bottom" :text="t('notifications.tooltip', { n: store.unreadCount })">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              :color="buttonColor"
              variant="tonal"
              data-testid="notifications-button"
              v-bind="mergeProps(props, tooltipProps)"
            >
              <v-icon>{{ store.unreadCount ? 'notifications_active' : 'notifications' }}</v-icon>
              <v-badge
                v-if="store.unreadCount > 0"
                :content="store.unreadCount"
                :color="buttonColor"
                inline
                class="ml-1"
              />
            </v-btn>
          </template>
        </v-tooltip>
      </template>

      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon class="mr-2">notifications</v-icon>
          {{ t('notifications.title') }}
          <v-spacer />
          <v-btn
            v-if="store.unreadCount > 0"
            size="small"
            variant="text"
            data-testid="notifications-read-all"
            @click="store.markAllRead()"
          >
            {{ t('notifications.markAllRead') }}
          </v-btn>
        </v-card-title>

        <v-divider />

        <v-card-text v-if="!store.items.length" class="text-center py-8">
          <v-icon size="56" color="surface-variant" class="mb-3">notifications_none</v-icon>
          <p class="text-body-2 text-medium-emphasis">{{ t('notifications.empty') }}</p>
        </v-card-text>

        <v-list v-else lines="three" density="compact" style="max-height: 460px; overflow-y: auto">
          <v-list-item
            v-for="notification in store.items"
            :key="notification.id"
            :class="{ 'notification-unread': !notification.read }"
            data-testid="notification-item"
          >
            <template #prepend>
              <v-icon :color="levelColor(notification.level)" class="mr-1">{{ levelIcon(notification.level) }}</v-icon>
            </template>

            <v-list-item-title class="text-wrap font-weight-medium">
              {{ notificationText(notification).title }}
            </v-list-item-title>
            <v-list-item-subtitle class="text-wrap notification-detail">
              {{ notificationText(notification).detail }}
            </v-list-item-subtitle>
            <div class="d-flex align-center ga-2 mt-1">
              <span class="text-caption text-medium-emphasis" :title="formatDate(notification.createdAt)">
                {{ formatRelativeTime(notification.createdAt) }}
              </span>
              <v-btn
                v-if="notification.jobId"
                size="x-small"
                variant="text"
                color="primary"
                class="px-1"
                :to="jobsLink(notification)"
                @click="menu = false"
              >
                {{ isQueued(notification) ? t('notifications.openQueue') : t('notifications.openJobs') }}
              </v-btn>
            </div>

            <template #append>
              <v-btn
                icon="close"
                size="x-small"
                variant="text"
                data-testid="notification-delete"
                :aria-label="t('notifications.delete')"
                @click="store.remove(notification.id)"
              />
            </template>
          </v-list-item>
        </v-list>

        <v-divider />

        <v-card-actions>
          <span class="text-caption text-medium-emphasis ml-2">
            {{ t('notifications.keptHint') }}
          </span>
          <v-spacer />
          <v-btn
            v-if="store.items.length"
            color="error"
            variant="text"
            size="small"
            data-testid="notifications-delete-all"
            @click="store.removeAll()"
          >
            {{ t('notifications.deleteAll') }}
          </v-btn>
          <v-btn size="small" variant="text" @click="menu = false">{{ t('common.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-menu>
  </div>
</template>

<script setup lang="ts">
import { computed, mergeProps, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/store/notifications.store'
import type { NotificationDto, NotificationLevel } from '@/backend/notification.service'
import { notificationText } from '@/shared/notification-text.util'
import { formatDate, formatRelativeTime } from '@/utils/date-time.utils'
import { RouteNames } from '@/router/route-names'

const { t } = useI18n()
const store = useNotificationsStore()
const menu = ref(false)

onMounted(() => {
  store.load().catch((error) => console.error('Failed to load notifications:', error))
})

// Opening the list reloads it (the relative times too)
watch(menu, (open) => {
  if (open) store.load().catch(() => undefined)
})

const buttonColor = computed(() => {
  if (!store.unreadCount) return ''
  return store.hasUnreadErrors ? 'error' : 'warning'
})

const levelIcon = (level: NotificationLevel) => ({ error: 'error', warning: 'warning', info: 'info' })[level] ?? 'info'
const levelColor = (level: NotificationLevel) => ({ error: 'error', warning: 'warning', info: 'info' })[level] ?? 'info'

const isQueued = (notification: NotificationDto) =>
  notification.code === 'submitRefused' ||
  (notification.params?.requeuedAt !== null && notification.params?.requeuedAt !== undefined)

const jobsLink = (notification: NotificationDto) => ({
  name: RouteNames.PrintJobs,
  query: isQueued(notification) ? { tab: 'queue' } : {}
})
</script>

<style scoped>
.notification-unread {
  background: rgba(var(--v-theme-primary), 0.08);
}

.notification-detail {
  -webkit-line-clamp: unset !important;
  line-clamp: unset !important;
}
</style>
