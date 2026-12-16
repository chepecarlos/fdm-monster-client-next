<template>
  <v-list density="compact">
    <v-list-item
      v-for="option in options"
      :key="option.value ?? 'auto'"
      :active="profileStore.timeFormat === option.value"
      :title="option.title"
      :subtitle="option.example"
      @click="changeTimeFormat(option.value)"
    />
  </v-list>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useProfileStore } from '@/store/profile.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import { formatClock, type TimeFormat } from '@/shared/time-format'

const { t, locale } = useI18n()
const profileStore = useProfileStore()
const snackbar = useSnackbar()

// Example time shown under each option: 17:30 / 5:30 p. m.
const sample = new Date(2000, 0, 1, 17, 30)
const example = (format: TimeFormat | null) => formatClock(sample, locale.value, format)

const options = computed(() => [
  { value: null, title: t('timeFormat.automatic'), example: example(null) },
  { value: '12h' as const, title: t('timeFormat.h12'), example: example('12h') },
  { value: '24h' as const, title: t('timeFormat.h24'), example: example('24h') }
])

async function changeTimeFormat(timeFormat: TimeFormat | null) {
  try {
    await profileStore.setTimeFormat(timeFormat)
  } catch (e) {
    console.error('Failed to save time format on the server', e)
    snackbar.error(t('timeFormat.saveFailed'))
  }
}
</script>
