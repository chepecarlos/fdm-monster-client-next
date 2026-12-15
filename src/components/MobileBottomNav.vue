<template>
  <v-bottom-navigation
    :model-value="navValue"
    grow
    color="primary"
    class="mobile-bottom-nav"
    data-testid="mobile-bottom-nav"
  >
    <v-btn
      v-for="tab in tabs"
      :key="tab.key"
      :value="tab.key"
      :to="tab.to"
      :data-testid="`mobile-nav-${tab.key}`"
    >
      <v-badge
        v-if="tab.badge"
        :content="tab.badge"
        color="primary"
        offset-x="-2"
        offset-y="2"
      >
        <v-icon>{{ tab.icon }}</v-icon>
      </v-badge>
      <v-icon v-else>{{ tab.icon }}</v-icon>
      <span class="nav-label">{{ t(tab.titleKey) }}</span>
    </v-btn>

    <v-btn
      value="more"
      data-testid="mobile-nav-more"
      @click="moreOpen = true"
    >
      <v-icon>menu</v-icon>
      <span class="nav-label">{{ t('mobileNav.more') }}</span>
    </v-btn>
  </v-bottom-navigation>

  <v-bottom-sheet v-model="moreOpen">
    <v-card class="pb-4" data-testid="mobile-nav-more-sheet">
      <v-card-title>{{ t('mobileNav.more') }}</v-card-title>
      <div class="more-grid px-4">
        <v-btn
          v-for="item in moreItems"
          :key="item.key"
          :to="item.to"
          :color="item.key === active ? 'primary' : undefined"
          variant="tonal"
          stacked
          class="more-item"
          @click="moreOpen = false"
        >
          <v-icon>{{ item.icon }}</v-icon>
          <span class="more-label">{{ t(item.titleKey) }}</span>
        </v-btn>
      </div>
    </v-card>
  </v-bottom-sheet>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useGlobalQueueQuery } from '@/queries/global-queue.query'
import { RouteNames } from '@/router/route-names'

interface NavItem {
  key: string
  icon: string
  titleKey: string
  to: RouteLocationRaw
  badge?: number
}

const { t } = useI18n()
const route = useRoute()
const moreOpen = ref(false)

const { data: queueData } = useGlobalQueueQuery()
const queueCount = computed(() => queueData.value?.totalJobs || 0)

const tabs = computed<NavItem[]>(() => [
  { key: 'home', icon: 'dashboard', titleKey: 'mobileNav.home', to: '/dashboard' },
  { key: 'printers', icon: 'view_module', titleKey: 'mobileNav.printers', to: '/printer-grid' },
  {
    key: 'queue',
    icon: 'queue',
    titleKey: 'mobileNav.queue',
    to: { path: '/jobs', query: { tab: 'queue' } },
    badge: queueCount.value || undefined
  },
  { key: 'files', icon: 'folder', titleKey: 'mobileNav.files', to: '/files' }
])

const moreItems: NavItem[] = [
  { key: 'jobs', icon: 'mdi:mdi-history', titleKey: 'mobileNav.jobs', to: '/jobs' },
  { key: 'timeline', icon: 'view_timeline', titleKey: 'mobileNav.timeline', to: { path: '/jobs', query: { tab: 'timeline' } } },
  { key: 'printer-list', icon: 'mdi:mdi-printer', titleKey: 'mobileNav.printerList', to: '/printer-list' },
  { key: 'cameras', icon: 'mdi:mdi-camera', titleKey: 'mobileNav.cameras', to: '/cameras' },
  { key: 'maintenance', icon: 'mdi:mdi-bug', titleKey: 'mobileNav.maintenance', to: '/maintenance-logs' },
  { key: 'settings', icon: 'mdi:mdi-cog', titleKey: 'mobileNav.settings', to: '/settings' }
]

/** The tab of the current page; a page of the "More" sheet lights up "More" */
const active = computed(() => {
  const path = route.path
  if (path === '/' || path.startsWith('/dashboard')) return 'home'
  if (path.startsWith('/printer-grid')) return 'printers'
  if (path.startsWith('/files')) return 'files'
  if (route.name === RouteNames.PrintJobs) {
    if (route.query.tab === 'queue') return 'queue'
    return route.query.tab === 'timeline' ? 'timeline' : 'jobs'
  }
  const more = moreItems.find((item) => typeof item.to === 'string' && path.startsWith(item.to))
  return more?.key ?? null
})

/** The bottom bar only has room for the main pages: any other page lights up "More" */
const navValue = computed(() => {
  if (!active.value) return null
  return tabs.value.some((tab) => tab.key === active.value) ? active.value : 'more'
})

defineExpose({ navValue })
</script>

<style scoped>
/* Vuetify hides what overflows the bar, which cut the queue badge above the icon */
.mobile-bottom-nav {
  overflow: visible;
  /* Keeps the first and last tab off the rounded screen edges */
  padding: 0 8px;
}

.mobile-bottom-nav :deep(.v-btn) {
  min-width: 0;
  padding: 0 4px;
  font-size: 0.75rem;
  letter-spacing: 0;
  text-transform: none;
}

/* A long label (or a phone with large text) is shortened instead of pushing past its tab */
.nav-label {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-bottom-nav :deep(.v-btn__content) {
  min-width: 0;
  max-width: 100%;
}

.more-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.more-item {
  height: 84px !important;
  text-transform: none;
  letter-spacing: 0;
}

.more-label {
  white-space: normal;
  text-align: center;
  line-height: 1.2;
  font-size: 0.8rem;
}
</style>
