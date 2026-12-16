<template>
  <v-app-bar :color="badge.palette.value ?? undefined" elevation="0">
    <div class="d-none d-xl-flex align-center flex-shrink-0 text-h6 text-uppercase pl-4">
      <span class="font-weight-light">FDM&nbsp;</span>
      <strong>Monster</strong>
    </div>

    <!-- No room for the chip on a phone: the bar color still tells the instance apart -->
    <v-chip
      v-if="badge.chipText.value && !mobile"
      color="yellow"
      variant="elevated"
      size="small"
      class="ml-3 mr-3 flex-shrink-0 text-black font-weight-bold text-uppercase"
    >
      {{ badge.chipText.value }}
    </v-chip>

    <!-- Phones: the logo, the page title and the printers at a glance; the pages are in the bottom bar -->
    <template v-if="mobile">
      <v-img
        alt="FDM Monster Logo"
        :src="imgLogo"
        class="mobile-logo ml-3 mr-2 flex-grow-0"
        width="32"
        height="32"
      />
      <div class="mobile-titles">
        <div class="mobile-title" data-testid="mobile-page-title">{{ pageTitle || t('mobileNav.home') }}</div>
        <router-link
          to="/printer-grid"
          class="mobile-status"
          data-testid="mobile-printer-status"
        >
          <span v-for="part in statusParts" :key="part.key" class="mobile-status-part">
            <span class="status-dot" :class="`bg-${ part.color }`" />{{ part.text }}
          </span>
        </router-link>
      </div>
    </template>

    <span
      v-else-if="pageTitle"
      class="text-h6 font-weight-light text-uppercase pl-2 page-title-divider flex-shrink-0"
    >
      {{ pageTitle }}
    </span>

    <v-spacer />

    <template v-if="!mobile">
      <PrinterStatusMenu />

      <QueueMenu />

      <PrintJobsMenu />
    </template>

    <NotificationMenu />

    <v-menu
      v-if="authStore.hasAuthToken && !authStore.isLoginExpired"
      :close-on-content-click="false"
      location="bottom right"
      :open-on-hover="!mobile"
      transition="slide-y-transition"
    >
      <template #activator="{ props }">
        <v-tooltip location="bottom" :text="username ?? t('topBar.account')" :disabled="mobile">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              :class="mobile ? 'ml-1 mr-2' : 'ml-2'"
              variant="tonal"
              data-testid="account-button"
              v-bind="mergeProps(props, tooltipProps)"
            >
              <v-icon>mdi:mdi-account</v-icon>
              <span class="d-none d-lg-inline ml-2">{{ username }}</span>
            </v-btn>
          </template>
        </v-tooltip>
      </template>

      <v-list>
        <v-list-item
          v-for="(item, index) in items"
          :key="index"
          :to="item.path"
          :title="t(item.titleKey)"
          :prepend-icon="item.icon"
          link
        />
        <v-menu location="start" open-on-hover>
          <template #activator="{ props: languageProps }">
            <v-list-item
              v-bind="languageProps"
              prepend-icon="translate"
              :title="t('language.label')"
              :subtitle="currentLanguageLabel"
              data-testid="language-menu"
            />
          </template>
          <LanguageList />
        </v-menu>
        <v-menu location="start" open-on-hover>
          <template #activator="{ props: timeFormatProps }">
            <v-list-item
              v-bind="timeFormatProps"
              prepend-icon="schedule"
              :title="t('timeFormat.label')"
              :subtitle="currentTimeFormatLabel"
              data-testid="time-format-menu"
            />
          </template>
          <TimeFormatList />
        </v-menu>
        <v-list-item
          v-if="mobile && authStore.loginRequired === true"
          prepend-icon="logout"
          :title="t('topBar.logout')"
          data-testid="mobile-logout"
          @click="logout()"
        />
        <v-divider v-if="isDevEnv" />
        <v-list-item v-if="isDevEnv && expiry" disabled>
          <template #prepend>
            <v-icon>schedule</v-icon>
          </template>
          <v-list-item-title class="text-caption">
            {{ t('topBar.authExpiry', { expiry }) }}
          </v-list-item-title>
        </v-list-item>
        <v-list-item v-if="isDevEnv" disabled>
          <template #prepend>
            <v-icon>wifi</v-icon>
          </template>
          <v-list-item-title class="text-caption font-monospace">
            SocketIO: S{{ socketState.setup ? 1 : 0 }} C{{ socketState.connected ? 1 : 0 }} A{{ socketState.active ? 1 : 0 }}
          </v-list-item-title>
          <v-list-item-subtitle class="text-caption">
            {{ socketState.id }}
          </v-list-item-subtitle>
        </v-list-item>
      </v-list>
    </v-menu>

    <!-- Without a logged in user (e.g. login disabled) there is no account menu: show the language on its own -->
    <v-menu
      v-else
      location="bottom right"
      :open-on-hover="!mobile"
      transition="slide-y-transition"
    >
      <template #activator="{ props }">
        <v-tooltip location="bottom" :text="t('language.label')">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              class="ml-2"
              variant="tonal"
              v-bind="mergeProps(props, tooltipProps)"
              data-testid="language-button"
            >
              <v-icon>translate</v-icon>
              <span class="d-none d-lg-inline ml-2">{{ currentLanguageLabel }}</span>
            </v-btn>
          </template>
        </v-tooltip>
      </template>
      <v-card>
        <LanguageList />
        <v-divider />
        <v-list-subheader>{{ t('timeFormat.label') }}</v-list-subheader>
        <TimeFormatList />
      </v-card>
    </v-menu>

    <TooltipButton
      v-if="authStore.loginRequired === true && !mobile"
      :tooltip="t('topBar.logoutTooltip')"
      :text="t('topBar.logout')"
      text-class="d-none d-lg-inline"
      icon="logout"
      variant="tonal"
      @click="logout()"
    />

    <HelpOverlay v-if="!mobile" />
  </v-app-bar>
</template>

<script lang="ts" setup>
import { computed, mergeProps, ref } from "vue";
import { useRouter, useRoute } from 'vue-router'
import { useIntervalFn } from '@vueuse/core'
import PrinterStatusMenu from '@/components/Generic/PrinterStatusMenu.vue'
import QueueMenu from '@/components/Generic/QueueMenu.vue'
import NotificationMenu from '@/components/Generic/NotificationMenu.vue'
import PrintJobsMenu from '@/components/Generic/PrintJobsMenu.vue'
import { useAuthStore } from '@/store/auth.store'
import { useProfileStore } from '@/store/profile.store'
import { routeToLogin } from '@/router/utils'
import { isDevEnv, isProdEnv } from '@/shared/app.constants'
import { socketState } from "@/shared/socketio.service";
import { useDevInstanceBadge } from '@/shared/dev-instance-badge.composable'
import { useI18n } from 'vue-i18n'
import { SUPPORTED_LANGUAGES } from '@/plugins/i18n'
import { browserLanguage } from '@/shared/language'
import LanguageList from '@/components/Generic/LanguageList.vue'
import TimeFormatList from '@/components/Generic/TimeFormatList.vue'
import { useDisplay } from 'vuetify'
import imgLogo from '@/assets/logo.png'
import { usePrinterStore } from '@/store/printer.store'
import { usePrinterStateStore } from '@/store/printer-state.store'

const profileStore = useProfileStore()
const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()
const badge = useDevInstanceBadge()
const { t } = useI18n()
const { smAndDown: mobile } = useDisplay()
const printerStore = usePrinterStore()
const printerStateStore = usePrinterStateStore()

/** "2 printing · 3 free · 1 offline", the parts with no printer are left out */
const statusParts = computed(() => {
  const parts = [
    { key: 'printing', color: 'success', n: printerStateStore.printingCount, textKey: 'mobileNav.status.printing' },
    { key: 'idle', color: 'grey', n: printerStateStore.operationalNotPrintingCount, textKey: 'mobileNav.status.idle' },
    { key: 'offline', color: 'error', n: printerStore.disconnectedCount, textKey: 'mobileNav.status.offline' }
  ]
  return parts.filter((part) => part.n > 0).map((part) => ({ ...part, text: t(part.textKey, { n: part.n }) }))
})

const languageName = (code: string) => SUPPORTED_LANGUAGES.find((l) => l.code === code)?.name ?? code
const browserLanguageName = computed(() => languageName(browserLanguage()))
const currentLanguageLabel = computed(() =>
  profileStore.language === null
    ? t('language.automatic', { language: browserLanguageName.value })
    : languageName(profileStore.language)
)

const currentTimeFormatLabel = computed(() => {
  if (profileStore.timeFormat === '12h') return t('timeFormat.h12')
  if (profileStore.timeFormat === '24h') return t('timeFormat.h24')
  return t('timeFormat.automatic')
})

// Page title translation keys based on route
const pageTitles: Record<string, string> = {
  'Print Jobs': 'pageTitle.printJobs',
  'Print Queue': 'pageTitle.printQueue',
  CameraGridView: 'pageTitle.cameras',
  PrintersView: 'pageTitle.printerList',
  PrinterGrid: 'pageTitle.printerGrid',
  Settings: 'pageTitle.settings',
  Files: 'pageTitle.files',
  MaintenanceLogs: 'pageTitle.maintenanceLogs'
  // Add more page titles as needed
}

const pageTitle = computed(() => {
  const routeName = route.name as string
  const routePath = route.path as string

  // Handle settings pages based on path with breadcrumb format
  if (routePath.startsWith('/settings/')) {
    const settingsPageMap: Record<string, string> = {
      '/settings/floors': 'floors',
      '/settings/printer': 'printer',
      '/settings/filament': 'filament',
      '/settings/emergency-commands': 'emergencyCommands',
      '/settings/server-protection': 'serverProtection',
      '/settings/user-management': 'users',
      '/settings/account': 'account',
      '/settings/software-upgrade': 'softwareUpgrade',
      '/settings/diagnostics': 'diagnostics',
      '/settings/experimental': 'experimental',
      '/settings/debug-socket': 'debugSocket',
      '/settings/about': 'about'
    }
    const section = settingsPageMap[routePath]
    return section
      ? t('pageTitle.settingsSection', { section: t(`pageTitle.settingsSections.${ section }`) })
      : t('pageTitle.settings')
  }

  const titleKey = pageTitles[routeName]
  return titleKey ? t(titleKey) : ''
})

const items = [
  { titleKey: 'topBar.openProfile', icon: 'mdi:mdi-account', path: '/settings/account' }
]

const now = ref(Date.now())
if (isDevEnv) {
  useIntervalFn(() => {
    now.value = Date.now()
  }, 1000)
}

const expiry = computed(() => {
  if (isProdEnv) {
    return ''
  }
  if (!authStore.tokenClaims?.exp) {
    return ''
  }
  const diffValue = authStore.tokenClaims.exp - now.value / 1000
  return `${Math.round(diffValue)}s`
})

const username = computed(() => {
  return profileStore.username
})

async function logout() {
  await authStore.logout(true)
  await routeToLogin(router)
}
</script>

<style scoped>
.mobile-titles {
  min-width: 0;
  flex: 1 1 auto;
  line-height: 1.2;
}

.mobile-title {
  font-size: 1.05rem;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mobile-status {
  display: flex;
  gap: 8px;
  font-size: 0.72rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
}

.mobile-status-part {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  display: inline-block;
}

.page-title-container {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex-shrink: 0;
  white-space: nowrap;
}

.page-title-divider {
  border-left: 2px solid rgb(var(--v-theme-primary));
}

:deep(.v-toolbar__content) {
  flex-wrap: nowrap !important;
}
</style>
