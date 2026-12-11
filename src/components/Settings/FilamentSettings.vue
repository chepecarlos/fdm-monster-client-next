<template>
  <v-card>
    <v-card-text v-if="model">
      <SettingSection
        :title="t('filamentSettings.reviewTitle')"
        :tooltip="t('filamentSettings.reviewTooltip')"
        :usecols="false"
      >
        <v-radio-group
          v-model="model.reviewMode"
          hide-details
          data-testid="filament-settings-review-mode"
          @update:model-value="save"
        >
          <v-radio value="always" :label="t('filamentSettings.reviewAlways')" />
          <v-radio value="warnings" :label="t('filamentSettings.reviewWarnings')" />
          <v-radio value="never" :label="t('filamentSettings.reviewNever')" />
        </v-radio-group>
        <div class="text-caption text-medium-emphasis mt-1">
          {{ t('filamentSettings.reviewHint') }}
        </div>
      </SettingSection>

      <SettingSection
        :title="t('filamentSettings.colorTitle')"
        :tooltip="t('filamentSettings.colorTooltip')"
        :usecols="false"
      >
        <div class="w-100" style="max-width: 560px">
          <v-slider
            v-model="model.colorTolerance"
            :min="30"
            :max="400"
            :step="10"
            thumb-label
            hide-details
            data-testid="filament-settings-color-tolerance"
            @end="save"
          >
            <template #prepend>
              <span class="text-caption">{{ t('filamentSettings.strict') }}</span>
            </template>
            <template #append>
              <span class="text-caption">{{ t('filamentSettings.flexible') }}</span>
            </template>
          </v-slider>

          <div class="text-caption text-medium-emphasis mt-3 mb-1">{{ t('filamentSettings.colorExamples') }}</div>
          <div
            v-for="example in colorExamples"
            :key="example.label"
            class="d-flex align-center ga-2 mb-1"
          >
            <span class="filament-color-dot" :style="{ backgroundColor: example.a }" />
            <span class="filament-color-dot" :style="{ backgroundColor: example.b }" />
            <span class="text-body-2 example-label">{{ example.label }}</span>
            <v-chip
              size="x-small"
              variant="tonal"
              :color="example.same ? 'success' : 'warning'"
              :prepend-icon="example.same ? 'check' : 'warning'"
            >
              {{ example.same ? t('filamentSettings.sameColor') : t('filamentSettings.differentColor') }}
            </v-chip>
          </div>
          <v-btn
            v-if="model.colorTolerance !== SAME_COLOR_DISTANCE"
            size="small"
            variant="text"
            class="mt-1 px-0"
            @click="resetColorTolerance"
          >
            {{ t('filamentSettings.resetDefault', { value: SAME_COLOR_DISTANCE }) }}
          </v-btn>
        </div>
      </SettingSection>

      <SettingSection
        :title="t('filamentSettings.extraTitle')"
        :tooltip="t('filamentSettings.extraTooltip')"
      >
        <v-text-field
          v-model.number="model.extraGrams"
          :label="t('filamentSettings.extraLabel')"
          type="number"
          min="0"
          suffix="g"
          density="compact"
          data-testid="filament-settings-extra-grams"
          @change="save"
        />
      </SettingSection>

      <SettingSection
        :title="t('filamentSettings.rulesTitle')"
        :usecols="false"
      >
        <div class="d-flex flex-column">
          <v-switch
            v-model="model.checkMaterial"
            color="primary"
            hide-details
            :label="t('filamentSettings.checkMaterial')"
            data-testid="filament-settings-check-material"
            @update:model-value="save"
          />
          <div class="text-caption text-medium-emphasis mb-3">{{ t('filamentSettings.checkMaterialHint') }}</div>
          <v-switch
            v-model="model.blockOnWarnings"
            color="primary"
            hide-details
            :label="t('filamentSettings.blockOnWarnings')"
            data-testid="filament-settings-block"
            @update:model-value="save"
          />
          <div class="text-caption text-medium-emphasis">{{ t('filamentSettings.blockOnWarningsHint') }}</div>
        </div>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import SettingSection from '@/components/Settings/Shared/SettingSection.vue'
import { useSettingsStore } from '@/store/settings.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import type { FilamentSettings } from '@/models/settings/settings.model'
import { colorDistance, SAME_COLOR_DISTANCE } from '@/shared/filament-check.util'

const { t } = useI18n()
const settingsStore = useSettingsStore()
const snackbar = useSnackbar()

const model = ref<FilamentSettings>()

onMounted(async () => {
  await settingsStore.loadSettings()
  model.value = { ...settingsStore.filamentSettings }
})

// Pairs of real filament colors to show what the tolerance accepts as "the same color"
const examplePairs = [
  { key: 'exampleBlack', a: '#1A1A1A', b: '#3A3C3B' },
  { key: 'exampleWhite', a: '#FFFFFF', b: '#E8DCC0' },
  { key: 'exampleRed', a: '#FF0008', b: '#D72D2D' },
  { key: 'exampleOrange', a: '#FF8000', b: '#FFD500' },
  { key: 'exampleBlue', a: '#0A2CA0', b: '#3C8DDC' }
]

const colorExamples = computed(() =>
  examplePairs.map((pair) => ({
    ...pair,
    label: t(`filamentSettings.${ pair.key }`),
    same: colorDistance(pair.a, pair.b) <= (model.value?.colorTolerance ?? SAME_COLOR_DISTANCE)
  }))
)

async function resetColorTolerance() {
  if (!model.value) return
  model.value.colorTolerance = SAME_COLOR_DISTANCE
  await save()
}

async function save() {
  if (!model.value) return
  const extraGrams = Number(model.value.extraGrams)
  model.value.extraGrams = Number.isFinite(extraGrams) && extraGrams > 0 ? extraGrams : 0
  try {
    await settingsStore.updateFilamentSettings({ ...model.value })
    snackbar.info(t('filamentSettings.saved'))
  } catch (error) {
    model.value = { ...settingsStore.filamentSettings }
    throw error
  }
}
</script>

<style scoped>
.filament-color-dot {
  display: inline-block;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid rgba(var(--v-border-color), 0.6);
}

.example-label {
  min-width: 180px;
}
</style>
