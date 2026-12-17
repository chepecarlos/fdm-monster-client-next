<template>
  <v-card>
    <v-card-text>
      <v-alert v-if="!loginEnabled" color="primary" variant="tonal" class="mb-4">
        {{ t('account.loginDisabled') }}
      </v-alert>

      <SettingSection :title="t('language.label')" :usecols="false">
        <v-select
          :model-value="profileStore.language ?? 'auto'"
          :items="languageOptions"
          :label="t('language.label')"
          prepend-inner-icon="translate"
          hide-details
          data-testid="account-language"
          @update:model-value="changeLanguage($event)"
        />
        <div class="text-caption text-medium-emphasis mt-1">
          {{ t(loginEnabled ? 'timeFormat.hint' : 'timeFormat.hintBrowser') }}
        </div>
      </SettingSection>

      <v-divider />

      <SettingSection :title="t('timeFormat.label')" :usecols="false">
        <v-radio-group
          :model-value="profileStore.timeFormat ?? 'auto'"
          hide-details
          data-testid="time-format"
          @update:model-value="changeTimeFormat($event)"
        >
          <v-radio
            v-for="option in timeFormatOptions"
            :key="option.value"
            :value="option.value"
            :label="`${option.title} · ${option.example}`"
          />
        </v-radio-group>
        <div class="text-caption text-medium-emphasis mt-1">
          {{ t(loginEnabled ? 'timeFormat.hint' : 'timeFormat.hintBrowser') }}
        </div>
      </SettingSection>

      <v-divider />

      <SettingSection :title="t('account.changeUsername')" :usecols="false">
        <v-text-field
          v-model="formData.username"
          :disabled="!loginEnabled"
          :label="t('account.usernameLabel')"
        />
        <v-btn
          :disabled="!loginEnabled"
          color="primary"
          class="mt-2"
          @click="changeUsername()"
        >
          {{ t('account.changeUsernameButton') }}
        </v-btn>
      </SettingSection>

      <v-divider />

      <SettingSection :title="t('account.changePassword')" :usecols="false">
        <v-text-field
          v-model="formData.oldPassword"
          :disabled="!loginEnabled"
          :placeholder="t('account.oldPassword')"
          type="password"
          :label="t('account.oldPassword')"
          class="mb-3"
        />
        <v-text-field
          v-model="formData.newPassword"
          :disabled="!loginEnabled"
          :placeholder="t('account.newPassword')"
          type="password"
          :label="t('account.newPassword')"
          class="mb-3"
        />
        <v-text-field
          v-model="formData.repeatPassword"
          :disabled="!loginEnabled"
          :placeholder="t('account.repeatNewPassword')"
          type="password"
          :label="t('account.repeatNewPassword')"
          class="mb-3"
        />
        <v-btn
          :disabled="!loginEnabled"
          color="primary"
          @click="changePassword()"
        >
          {{ t('account.changePasswordButton') }}
        </v-btn>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { useProfileStore } from '@/store/profile.store'
import { computed, onMounted, ref } from 'vue'
import { formatClock, isTimeFormat, type TimeFormat } from '@/shared/time-format'
import { SUPPORTED_LANGUAGES } from '@/plugins/i18n'
import { browserLanguage } from '@/shared/language'
import { useRouter } from 'vue-router'
import { UserService } from '@/backend/user.service'
import { useSnackbar } from '@/shared/snackbar.composable'
import { useAuthStore } from '@/store/auth.store'
import { routeToLogin } from '@/router/utils'
import { useSettingsStore } from '@/store/settings.store'
import SettingSection from '@/components/Settings/Shared/SettingSection.vue'

const { t, locale } = useI18n()

// Language: same choices as the language menu in the top bar
const languageOptions = computed(() => {
  const browser = browserLanguage()
  const browserName = SUPPORTED_LANGUAGES.find((l) => l.code === browser)?.name ?? browser
  return [
    { value: 'auto', title: t('language.automatic', { language: browserName }) },
    ...SUPPORTED_LANGUAGES.map((l) => ({ value: l.code, title: l.name }))
  ]
})

async function changeLanguage(value: string | null) {
  try {
    await profileStore.setLanguage(!value || value === 'auto' ? null : value)
  } catch (e) {
    console.error('Failed to save language on the server', e)
    snackbar.error(t('language.saveFailed'))
  }
}

// Clock format: the example under each option is 17:30 in that format
const sampleTime = new Date(2000, 0, 1, 17, 30)
const timeFormatOptions = computed(() =>
  (['auto', '12h', '24h'] as const).map((value) => ({
    value,
    title: t(value === 'auto' ? 'timeFormat.automatic' : value === '12h' ? 'timeFormat.h12' : 'timeFormat.h24'),
    example: formatClock(sampleTime, locale.value, value === 'auto' ? null : (value as TimeFormat))
  }))
)

async function changeTimeFormat(value: unknown) {
  try {
    await profileStore.setTimeFormat(isTimeFormat(value) ? value : null)
  } catch (e) {
    console.error('Failed to save time format on the server', e)
    snackbar.error(t('timeFormat.saveFailed'))
  }
}

const settingsStore = useSettingsStore()
const profileStore = useProfileStore()
const authStore = useAuthStore()
const router = useRouter()
const snackbar = useSnackbar()
const loginEnabled = ref<boolean>()
const userId = ref<number | null>(null)
const formData = ref<{
  username: string
  oldPassword: string
  newPassword: string
  repeatPassword: string
}>({ username: '', newPassword: '', oldPassword: '', repeatPassword: '' })

onMounted(async () => {
  await settingsStore.loadSettings()
  loginEnabled.value = settingsStore.settings?.server.loginRequired

  await profileStore.getProfile()
  formData.value.username = profileStore.username as string
  userId.value = profileStore.userId
})

async function changeUsername() {
  if (!userId.value?.toString()?.length) {
    snackbar.openErrorMessage({ title: t('account.userNotLoaded') })
    return
  }
  await UserService.changeUsername(userId.value, formData.value.username)

  await profileStore.getProfile()
  formData.value.username = profileStore.username as string
  snackbar.openInfoMessage({ title: t('account.usernameChanged') })
}

async function changePassword() {
  if (!userId.value?.toString()?.length) {
    snackbar.openErrorMessage({ title: t('account.userNotLoaded') })
    return
  }
  if (formData.value.newPassword !== formData.value.repeatPassword) {
    snackbar.openErrorMessage({ title: t('setup.passwordsDontMatch') })
    return
  }
  await UserService.changePassword(
    userId.value,
    formData.value.oldPassword,
    formData.value.newPassword
  )
  formData.value.oldPassword = ''
  formData.value.newPassword = ''
  formData.value.repeatPassword = ''
  snackbar.openInfoMessage({ title: t('account.passwordChanged') })
  await authStore.logout(true)
  await routeToLogin(router)
}
</script>
