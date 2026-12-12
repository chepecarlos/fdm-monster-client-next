<template>
  <BaseDialog :id="dialogId" max-width="640px" @escape="cancel()">
    <v-card v-if="context">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2">palette</v-icon>
        <span>{{ isCheck ? t('filamentMap.checkTitle') : t('filamentMap.title') }}</span>
      </v-card-title>
      <v-card-subtitle class="text-wrap">
        {{ context.fileName }}<span v-if="context.printerName"> → {{ context.printerName }}</span>
        <div v-if="isCheck" class="text-caption">{{ t('filamentMap.checkSubtitle') }}</div>
      </v-card-subtitle>

      <v-card-text>
        <v-alert
          v-if="!rows.length"
          type="info"
          variant="tonal"
          density="compact"
          class="mb-4"
        >
          {{ t('filamentMap.unknownFilaments') }}
        </v-alert>

        <v-alert
          v-else-if="isCheck && allGood"
          type="success"
          variant="tonal"
          density="compact"
          class="mb-4"
          data-testid="filament-check-ok"
        >
          {{ t('filamentMap.allGood') }}
        </v-alert>

        <v-alert
          v-else-if="blocked"
          type="error"
          variant="tonal"
          density="compact"
          class="mb-4"
          data-testid="filament-check-blocked"
        >
          {{ t('filamentMap.blocked') }}
        </v-alert>

        <div
          v-for="row in rows"
          :key="row.slot.tool"
          class="d-flex align-center flex-wrap ga-3 mb-3"
          data-testid="filament-map-row"
        >
          <div class="d-flex align-center ga-2 slot-label">
            <span class="filament-color-dot" :style="{ backgroundColor: row.slot.color ?? 'transparent' }" />
            <div>
              <div class="text-body-2 font-weight-medium">{{ t('filamentMap.filament', { n: row.slot.tool + 1 }) }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ row.slot.type ?? '?' }}<span v-if="row.slot.grams"> · {{ row.slot.grams.toFixed(1) }} g</span>
              </div>
            </div>
          </div>

          <v-icon>arrow_forward</v-icon>

          <div v-if="isCheck" class="d-flex align-center ga-2 head-select" :data-testid="`filament-check-tool-${row.slot.tool}`">
            <span class="filament-color-dot" :style="{ backgroundColor: row.tool?.color ?? 'transparent' }" />
            <div>
              <div class="text-body-2">
                {{ t('filamentMap.tool', { n: row.slot.tool + 1 }) }}<span v-if="row.tool?.loaded"> · {{ [row.tool.name, row.tool.type].filter(Boolean).join(' ') || `#${ row.tool.spoolId }` }}</span>
              </div>
              <div v-if="row.tool?.loaded && row.tool.remainingGrams != null" class="text-caption text-medium-emphasis">
                {{ t('filamentMap.remaining', { grams: row.tool.remainingGrams.toFixed(0) }) }}
              </div>
            </div>
          </div>

          <v-select
            v-else
            v-model="selectedHeads[row.slot.tool]"
            :items="headItems"
            item-title="title"
            item-value="value"
            item-props="props"
            density="compact"
            variant="outlined"
            hide-details
            class="head-select"
            :data-testid="`filament-map-head-${row.slot.tool}`"
          >
            <template #selection="{ item }">
              <span class="filament-color-dot mr-2" :style="{ backgroundColor: item.raw.color ?? 'transparent' }" />
              {{ item.raw.title }}
            </template>
            <template #item="{ props, item }">
              <v-list-item v-bind="props">
                <template #prepend>
                  <span class="filament-color-dot mr-3" :style="{ backgroundColor: item.raw.color ?? 'transparent' }" />
                </template>
              </v-list-item>
            </template>
          </v-select>

          <div v-if="row.warnings.length" class="w-100">
            <v-chip
              v-for="warning in row.warnings"
              :key="warning"
              size="x-small"
              color="warning"
              variant="tonal"
              class="mr-1"
              prepend-icon="warning"
            >
              {{ warning }}
            </v-chip>
          </div>
        </div>

        <v-alert
          v-if="replenishWarnings.length"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-3"
          icon="swap_horiz"
          data-testid="filament-map-replenish"
        >
          <div class="text-body-2 font-weight-medium">{{ t('filamentMap.replenishTitle') }}</div>
          <div v-for="line in replenishWarnings" :key="line" class="text-body-2">{{ line }}</div>
          <div class="text-caption mt-1">{{ t('filamentMap.replenishHint') }}</div>
        </v-alert>

        <v-divider v-if="!isCheck" class="my-3" />

        <div v-if="!isCheck" class="d-flex flex-wrap ga-4">
          <v-checkbox v-model="bedLevel" :label="t('filamentMap.bedLevel')" density="compact" hide-details />
          <v-checkbox v-model="flowCalibrate" :label="t('filamentMap.flowCalibrate')" density="compact" hide-details />
          <v-checkbox v-model="timelapse" :label="t('filamentMap.timelapse')" density="compact" hide-details />
        </div>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="cancel()">{{ t('common.cancel') }}</v-btn>
        <v-btn
          color="success"
          variant="elevated"
          prepend-icon="play_arrow"
          :disabled="!canPrint"
          data-testid="filament-map-print"
          @click="print()"
        >
          {{ t('filamentMap.print') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </BaseDialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/components/Generic/Dialogs/BaseDialog.vue'
import { DialogName } from './dialog.constants'
import { useDialog } from '@/shared/dialog.composable'
import type { FilamentMapDialogContext, FilamentMapDialogOutput } from './dialog.types'
import {
  allHeadsChosen,
  defaultStartFlags,
  filamentCheckRows,
  replenishRisks,
  suggestedHeads,
  type FilamentCheckWarning
} from '@/shared/filament-check.util'
import { useSettingsStore } from '@/store/settings.store'

const { t } = useI18n()
const dialogId = DialogName.FilamentMapDialog
const dialog = useDialog<typeof dialogId, FilamentMapDialogContext, FilamentMapDialogOutput | undefined>(dialogId)

const context = computed(() => (dialog.isDialogOpened() ? dialog.context() : undefined))
const settingsStore = useSettingsStore()
const selectedHeads = ref<Record<number, number | null>>({})
const bedLevel = ref(defaultStartFlags.bedLevel)
const flowCalibrate = ref(defaultStartFlags.flowCalibrate)
const timelapse = ref(defaultStartFlags.timelapse)

watch(context, (ctx) => {
  if (!ctx) return
  selectedHeads.value = suggestedHeads(ctx.mapping)
}, { immediate: true })

const headItems = computed(() =>
  (context.value?.mapping.loaded ?? []).map((head) => ({
    value: head.head,
    color: head.color,
    title: t('filamentMap.head', { n: head.head + 1 }) + (head.loaded ? ` · ${ [head.type, head.vendor].filter(Boolean).join(' ') }` : ` · ${ t('filamentMap.empty') }`),
    props: { disabled: !head.loaded }
  }))
)

const isCheck = computed(() => context.value?.mapping.mode === 'check')

function checkWarningText(warning: FilamentCheckWarning) {
  switch (warning.key) {
    case 'noSpool':
      return t('filamentMap.noSpool')
    case 'noFilament':
      return t('filamentMap.noFilament')
    case 'typeMismatch':
      return t('filamentMap.typeMismatch', { expected: warning.expected, loaded: warning.loaded })
    case 'colorMismatch':
      return t('filamentMap.colorMismatch')
    case 'notEnough':
      return t('filamentMap.notEnough', { needed: warning.needed, remaining: warning.remaining })
    case 'sharedHead':
      return t('filamentMap.sharedHead', { list: warning.list })
  }
}

const rows = computed(() => {
  const mapping = context.value?.mapping
  if (!mapping) return []
  return filamentCheckRows(mapping, selectedHeads.value, settingsStore.filamentSettings).map((row) => ({
    ...row,
    warnings: row.warnings.map(checkWarningText)
  }))
})

// U1 auto replenish ignoring the color: a head that runs out may continue with another color
const replenishWarnings = computed(() => {
  const mapping = context.value?.mapping
  if (!mapping) return []
  const heads = (list: number[]) => list.map((h) => h + 1).join(', ')
  return replenishRisks(mapping, selectedHeads.value, settingsStore.filamentSettings.colorTolerance).map((risk) =>
    t('filamentMap.replenishLine', { n: risk.tool + 1, head: risk.head + 1, others: heads(risk.others) })
  )
})

const allGood = computed(() => rows.value.length > 0 && rows.value.every((row) => !row.warnings.length))

// Printing with warnings can be blocked in the filament settings
const blocked = computed(
  () => settingsStore.filamentSettings.blockOnWarnings && rows.value.some((row) => row.warnings.length)
)

const canPrint = computed(() => {
  const mapping = context.value?.mapping
  return !!mapping && allHeadsChosen(mapping, selectedHeads.value) && !blocked.value
})

function cancel() {
  dialog.closeDialog(undefined)
}

function print() {
  if (isCheck.value) {
    // Only a check: the job is sent as it is
    dialog.closeDialog({ filamentMap: null })
    return
  }
  const mapTable = rows.value.map((row) => [row.slot.tool, selectedHeads.value[row.slot.tool]] as [number, number])
  dialog.closeDialog({
    filamentMap: mapTable.length
      ? { mapTable, bedLevel: bedLevel.value, flowCalibrate: flowCalibrate.value, timelapse: timelapse.value }
      : null
  })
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

.slot-label {
  min-width: 140px;
}

.head-select {
  min-width: 220px;
  flex: 1;
}
</style>
