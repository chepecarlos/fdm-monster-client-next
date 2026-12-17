<template>
  <div class="queue-timeline">
    <!-- Summary -->
    <div class="tl-totals">
      <v-card v-if="pastHours" class="tl-tile past" elevation="1">
        <span class="k">{{ t('jobs.timeline.pastTile', { range: pastRangeLabel }) }}</span>
        <span class="v">{{ t('jobs.timeline.pastPrinted', { time: duration(past.printedMinutes) }) }}</span>
        <span class="s">
          {{ t('jobs.timeline.pastSub', { completed: past.completed, failed: past.failed, idle: duration(past.idleMinutes) }) }}
        </span>
      </v-card>
      <v-card class="tl-tile" elevation="1">
        <span class="k">{{ t('jobs.timeline.queue') }}</span>
        <span class="v">{{ t('jobs.timeline.queueValue', { count: queuedCount }) }}</span>
        <span class="s">{{ t('jobs.timeline.queueSub', { time: duration(queuedMinutes) }) }}</span>
      </v-card>
      <v-card class="tl-tile" elevation="1">
        <span class="k">{{ t('jobs.timeline.allDone') }}</span>
        <span class="v">{{ allDoneAt ? clock(allDoneAt) : '-' }}</span>
        <span class="s">{{ offlineNames.length ? t('jobs.timeline.allDoneSub', { names: offlineNames.join(', ') }) : '' }}</span>
      </v-card>
      <v-card class="tl-tile" elevation="1">
        <span class="k">{{ t('jobs.timeline.freeNow') }}</span>
        <span class="v">{{ idleNames.length }}</span>
        <span class="s">{{ idleNames.join(', ') || t('jobs.timeline.none') }}</span>
      </v-card>
      <v-card class="tl-tile night" elevation="1">
        <span class="k">{{ t('jobs.timeline.nightIdle') }}</span>
        <span class="v">{{ countNight ? duration(idleNightMinutes) : '-' }}</span>
        <span class="s">{{ countNight ? t('jobs.timeline.nightIdleSub') : t('jobs.timeline.nightOff') }}</span>
      </v-card>
    </div>

    <!-- Controls -->
    <div class="tl-controls">
      <div class="tl-range">
        <span>{{ t('jobs.timeline.before') }}</span>
        <v-btn-toggle v-model="pastHours" mandatory divided variant="outlined" density="compact" color="primary">
          <v-btn :value="0" size="small">{{ t('jobs.timeline.noPast') }}</v-btn>
          <v-btn :value="12" size="small">12 h</v-btn>
          <v-btn :value="24" size="small">24 h</v-btn>
          <v-btn :value="48" size="small">48 h</v-btn>
          <v-btn :value="168" size="small">{{ t('jobs.timeline.days', { n: 7 }) }}</v-btn>
        </v-btn-toggle>
      </div>
      <div class="tl-range">
        <span>{{ t('jobs.timeline.after') }}</span>
        <v-btn-toggle v-model="rangeHours" mandatory divided variant="outlined" density="compact" color="primary">
          <v-btn :value="12" size="small">12 h</v-btn>
          <v-btn :value="24" size="small">24 h</v-btn>
          <v-btn :value="48" size="small">48 h</v-btn>
        </v-btn-toggle>
      </div>

      <v-checkbox
        v-model="countNight"
        :label="t('jobs.timeline.countNight', { start: formatMinuteOfDay(night.startMinute, locale), end: formatMinuteOfDay(night.endMinute, locale) })"
        color="primary"
        density="compact"
        hide-details
        class="flex-grow-0"
      />

      <v-menu v-model="nightMenu" :close-on-content-click="false" location="bottom">
        <template #activator="{ props }">
          <v-btn v-bind="props" size="small" variant="text" prepend-icon="bedtime">
            {{ t('jobs.timeline.nightEdit') }}
          </v-btn>
        </template>
        <v-card min-width="280">
          <v-card-title class="text-subtitle-1">{{ t('jobs.timeline.nightTitle') }}</v-card-title>
          <v-card-text class="d-flex ga-3">
            <v-text-field v-model="nightStartInput" type="time" :label="t('jobs.timeline.nightStart')" density="compact" hide-details/>
            <v-text-field v-model="nightEndInput" type="time" :label="t('jobs.timeline.nightEnd')" density="compact" hide-details/>
          </v-card-text>
          <v-card-text class="pt-0 text-caption text-medium-emphasis">{{ t('jobs.timeline.nightHelp') }}</v-card-text>
          <v-card-actions>
            <v-spacer/>
            <v-btn variant="text" @click="nightMenu = false">{{ t('jobs.timeline.cancel') }}</v-btn>
            <v-btn color="primary" variant="elevated" :loading="savingNight" @click="saveNight">{{ t('jobs.timeline.save') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-menu>

      <v-spacer/>

      <v-btn-toggle v-model="sortBy" mandatory divided variant="outlined" density="compact" color="primary">
        <v-btn value="free" size="small">{{ t('jobs.timeline.sortFree') }}</v-btn>
        <v-btn value="name" size="small">{{ t('jobs.timeline.sortName') }}</v-btn>
      </v-btn-toggle>
    </div>

    <!-- Timeline -->
    <v-card class="tl" elevation="1">
      <div v-if="!rows.length" class="pa-6 text-center text-medium-emphasis">{{ t('jobs.timeline.empty') }}</div>
      <div v-else ref="scrollEl" class="tl-scroll">
        <div class="tl-inner" :style="{ minWidth: innerMinWidth }">
          <div class="tl-row">
            <div/>
            <div class="tl-scale">
              <span v-for="tick in ticks" :key="tick.at" :class="{ day: tick.day }" :style="{ left: x(tick.at) }">{{ tick.label }}</span>
              <span class="tl-nowlabel" :style="{ left: x(now) }">{{ t('jobs.timeline.now') }} {{ clock(now) }}</span>
            </div>
          </div>

          <div v-for="row in rows" :key="row.printerId" class="tl-row">
            <div class="tl-name">
              <span class="text-truncate d-block">{{ row.name }}</span>
              <small :class="{ free: row.isIdle }">{{ row.subtitle }}</small>
            </div>
            <div class="tl-track">
              <div v-for="band in bands" :key="band.start" class="tl-nightband" :style="{ left: x(band.start), width: w(band.start, band.end) }"/>
              <div v-for="tick in hourTicks" :key="tick" class="tl-grid" :style="{ left: x(tick) }"/>
              <template v-for="(block, bi) in row.blocks" :key="bi">
                <button
                  v-if="block.kind === 'past'"
                  type="button"
                  class="tl-block past"
                  :class="[block.result, { estimated: block.estimated }]"
                  :style="{ left: x(block.start), width: w(block.start, block.end) }"
                  :aria-pressed="selectedPastKey === `${row.printerId}:${block.jobId}`"
                  :title="pastTitle(block)"
                  @click="selectPast(row.printerId, block)"
                >
                  <span v-if="block.colors?.length" class="dots">
                    <i v-for="(c, ci) in block.colors" :key="ci" :style="{ background: c }"/>
                  </span>
                  <span class="label">{{ block.fileName }}</span>
                </button>
                <button
                  v-else-if="block.kind === 'current' || block.kind === 'paused' || block.kind === 'queued'"
                  type="button"
                  class="tl-block"
                  :class="blockClass(block)"
                  :style="{ left: x(block.start), width: w(block.start, block.end) }"
                  :aria-pressed="selectedKey === `${row.printerId}:${bi}`"
                  :title="blockTitle(block)"
                  @click="selectFuture(`${row.printerId}:${bi}`)"
                >
                  <span v-if="block.kind === 'queued' && block.job.colors?.length" class="dots">
                    <i v-for="(c, ci) in block.job.colors" :key="ci" :style="{ background: c }"/>
                  </span>
                  <span class="label">{{ blockLabel(block) }}</span>
                </button>
                <div
                  v-else
                  class="tl-block"
                  :class="blockClass(block)"
                  :style="{ left: x(block.start), width: w(block.start, block.end) }"
                >
                  <span class="label">{{ blockLabel(block, row) }}</span>
                </div>
              </template>
              <div class="tl-now" :style="{ left: x(now) }"/>
            </div>
          </div>
        </div>
      </div>
      <div v-if="pastHours" class="tl-legend past-legend">
        <span><i class="lg past completed"/>{{ t('jobs.timeline.past.result.completed') }}</span>
        <span><i class="lg past failed"/>{{ t('jobs.timeline.past.result.failed') }}</span>
        <span><i class="lg past cancelled"/>{{ t('jobs.timeline.past.result.cancelled') }}</span>
        <span><i class="lg past unknown"/>{{ t('jobs.timeline.past.result.unknown') }}</span>
        <span><i class="lg past printing"/>{{ t('jobs.timeline.past.result.printing') }}</span>
      </div>
      <div class="tl-legend">
        <span><i class="lg current"/>{{ t('jobs.timeline.legend.printing') }}</span>
        <span><i class="lg queued"/>{{ t('jobs.timeline.legend.queued') }}</span>
        <span><i class="lg wait"/>{{ t('jobs.timeline.legend.waitsForSend') }}</span>
        <span><i class="lg paused"/>{{ t('jobs.timeline.legend.paused') }}</span>
        <span><i class="lg offline"/>{{ t('jobs.timeline.legend.offline') }}</span>
        <span><i class="lg night"/>{{ t('jobs.timeline.legend.night') }}</span>
        <span><i class="lg gap"/>{{ t('jobs.timeline.legend.nightIdle') }}</span>
        <span>~ {{ t('jobs.timeline.legend.estimated') }}</span>
      </div>
    </v-card>

    <!-- Detail of the selected block -->
    <v-card class="tl-detail" elevation="1">
      <template v-if="selectedPast">
        <div class="text-subtitle-1 font-weight-medium file">{{ selectedPast.block.fileName }}</div>
        <div class="facts">
          <div><span class="k">{{ t('jobs.timeline.detail.printer') }}</span><span class="v">{{ selectedPast.printerName }}</span></div>
          <div>
            <span class="k">{{ t('jobs.timeline.past.result.label') }}</span>
            <span class="v"><i class="lg past" :class="selectedPast.block.result"/>{{ pastLabel(selectedPast.block) }}</span>
          </div>
          <div><span class="k">{{ t('jobs.timeline.past.started') }}</span><span class="v">{{ clock(selectedPast.block.start) }}</span></div>
          <div v-if="selectedPast.block.result !== 'printing'">
            <span class="k">{{ t('jobs.timeline.past.ended') }}</span>
            <span class="v">{{ approx(selectedPast.block) }}{{ clock(selectedPast.block.end) }}</span>
          </div>
          <div>
            <span class="k">{{ t('jobs.timeline.past.took') }}</span>
            <span class="v">{{ approx(selectedPast.block) }}{{ duration(selectedPast.realMinutes) }}</span>
          </div>
          <div v-if="selectedPast.block.estimateSeconds">
            <span class="k">{{ t('jobs.timeline.past.slicer') }}</span>
            <span class="v">
              {{ duration(selectedPast.block.estimateSeconds / 60) }}
              <small v-if="selectedPast.vsSlicer !== null && Math.abs(selectedPast.vsSlicer) >= 1" class="text-medium-emphasis">
                ({{ selectedPast.vsSlicer > 0 ? '+' : '−' }}{{ duration(Math.abs(selectedPast.vsSlicer)) }})
              </small>
            </span>
          </div>
          <div v-if="selectedPast.block.grams || selectedPast.block.colors?.length">
            <span class="k">{{ t('jobs.timeline.detail.filament') }}</span>
            <span class="v">
              <i v-for="(c, ci) in selectedPast.block.colors ?? []" :key="ci" class="dot" :style="{ background: c }"/>
              {{ selectedPast.block.grams ? `${selectedPast.block.grams.toFixed(1)} g` : '' }}
            </span>
          </div>
        </div>
        <div v-if="selectedPast.block.estimated" class="text-caption text-medium-emphasis">
          {{ t('jobs.timeline.past.endEstimated') }}
        </div>
        <div class="d-flex ga-2 flex-wrap align-center">
          <v-btn
            color="primary"
            size="small"
            prepend-icon="replay"
            :disabled="!selectedPast.block.fileStorageId"
            data-testid="timeline-print-again"
            @click="printAgain"
          >
            {{ t('jobs.timeline.past.printAgain') }}
          </v-btn>
          <v-btn size="small" variant="outlined" prepend-icon="info" @click="viewJob">
            {{ t('jobs.timeline.past.viewJob') }}
          </v-btn>
          <span v-if="!selectedPast.block.fileStorageId" class="text-caption text-medium-emphasis">
            {{ t('jobs.timeline.past.noFile') }}
          </span>
        </div>
      </template>
      <div v-else-if="!selected" class="text-medium-emphasis text-body-2">{{ t('jobs.timeline.detail.hint') }}</div>
      <template v-else>
        <div class="text-subtitle-1 font-weight-medium file">{{ selected.fileName }}</div>
        <div class="facts">
          <div><span class="k">{{ t('jobs.timeline.detail.printer') }}</span><span class="v">{{ selected.printerName }}</span></div>
          <div><span class="k">{{ t('jobs.timeline.detail.state') }}</span><span class="v">{{ selected.state }}</span></div>
          <div v-if="selected.block.kind === 'queued'">
            <span class="k">{{ t('jobs.timeline.detail.starts') }}</span><span class="v">{{ clock(selected.block.start) }}</span>
          </div>
          <div><span class="k">{{ t('jobs.timeline.detail.ends') }}</span><span class="v">{{ approx(selected.block) }}{{ clock(selected.block.end) }}</span></div>
          <div>
            <span class="k">{{ selected.block.kind === 'queued' ? t('jobs.timeline.detail.duration') : t('jobs.timeline.detail.left') }}</span>
            <span class="v">{{ approx(selected.block) }}{{ duration((selected.block.end - Math.max(selected.block.start, now)) / 60000) }}</span>
          </div>
          <div v-if="selected.block.kind === 'queued' && (selected.block.job.grams || selected.block.job.colors?.length)">
            <span class="k">{{ t('jobs.timeline.detail.filament') }}</span>
            <span class="v">
              <i v-for="(c, ci) in selected.block.job.colors ?? []" :key="ci" class="dot" :style="{ background: c }"/>
              {{ selected.block.job.grams ? `${selected.block.job.grams.toFixed(1)} g` : '' }}
            </span>
          </div>
        </div>
        <div v-if="selected.waitedAtNight" class="text-body-2 night-text">
          {{ t('jobs.timeline.detail.waitsNight', { idle: duration(selected.waitedAtNight) }) }}
        </div>
        <div v-if="approx(selected.block)" class="text-caption text-medium-emphasis">
          {{ t('jobs.timeline.detail.estimated') }}
        </div>
        <div v-if="selected.block.kind === 'queued'" class="d-flex ga-2 flex-wrap">
          <v-btn
            v-if="selected.block.waitsForSend"
            color="primary"
            size="small"
            prepend-icon="send"
            :loading="sending"
            @click="sendNow"
          >
            {{ t('jobs.timeline.detail.sendNow') }}
          </v-btn>
          <v-btn size="small" variant="outlined" prepend-icon="queue" @click="emit('show-queue')">
            {{ t('jobs.timeline.detail.showQueue') }}
          </v-btn>
        </div>
      </template>
    </v-card>

    <QueueFileDialog
      v-model="reprintOpen"
      :file="reprintFile"
      :preselect-printer-ids="reprintPrinters"
      @queued="onReprinted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { PrintQueueService } from '@/backend/print-queue.service'
import { PrintJobService } from '@/backend/print-job.service'
import { usePrinterStore } from '@/store/printer.store'
import { usePrinterStateStore } from '@/store/printer-state.store'
import { useSettingsStore } from '@/store/settings.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import { useQueueSubmit } from '@/shared/queue-submit.composable'
import { useInvalidateGlobalQueue } from '@/queries/global-queue.query'
import { formatClock, formatMinuteOfDay } from '@/shared/time-format'
import QueueFileDialog from '@/components/Files/QueueFileDialog.vue'
import { useDialog } from '@/shared/dialog.composable'
import { DialogName } from '@/components/Generic/Dialogs/dialog.constants'
import type { PrintJobDto } from '@/backend/print-job.service'
import {
  DEFAULT_NIGHT_END_MINUTE,
  DEFAULT_NIGHT_START_MINUTE,
  estimateLeftMinutes,
  nightBands,
  pastBlocks,
  pastSummary,
  planPrinter,
  type PastBlock,
  type PrinterNow,
  type PrinterPlan,
  type TimelineBlock,
  type TimelineQueueJob
} from '@/utils/queue-timeline.util'

const emit = defineEmits<{ (e: 'show-queue'): void }>()

const { t, locale } = useI18n()
const printerStore = usePrinterStore()
const printerStateStore = usePrinterStateStore()
const settingsStore = useSettingsStore()
const { info, error } = useSnackbar()
const { submitQueuedJob } = useQueueSubmit()
const invalidateGlobalQueue = useInvalidateGlobalQueue()

const HOUR = 60 * 60 * 1000
const now = ref(Date.now())
const rangeHours = ref(24)
const sortBy = ref<'free' | 'name'>('free')
const queue = ref<(TimelineQueueJob & { printerId: number })[]>([])
const selectedKey = ref<string | null>(null)
const sending = ref(false)

// Show the night by default; remembered per browser
const countNight = ref(readCountNight())
function readCountNight() {
  try {
    return localStorage.getItem('queueTimeline.countNight') !== 'false'
  } catch {
    return true
  }
}
watch(countNight, (value) => {
  try {
    localStorage.setItem('queueTimeline.countNight', String(value))
  } catch {
    // Storage blocked: the choice lasts until the page closes
  }
})

const night = computed(() => ({
  startMinute: settingsStore.frontendSettings?.nightStartMinute ?? DEFAULT_NIGHT_START_MINUTE,
  endMinute: settingsStore.frontendSettings?.nightEndMinute ?? DEFAULT_NIGHT_END_MINUTE
}))

const until = computed(() => now.value + rangeHours.value * HOUR)

// The past: what every printer printed before now. Remembered per browser; 0 = only the future.
const PAST_OPTIONS = [0, 12, 24, 48, 168]
const pastHours = ref(readPastHours())
function readPastHours() {
  try {
    const value = Number(localStorage.getItem('queueTimeline.pastHours') ?? 24)
    return PAST_OPTIONS.includes(value) ? value : 24
  } catch {
    return 24
  }
}
watch(pastHours, (value) => {
  try {
    localStorage.setItem('queueTimeline.pastHours', String(value))
  } catch {
    // Storage blocked: the choice lasts until the page closes
  }
  loadPast()
  scrollToNow()
})
const from = computed(() => now.value - pastHours.value * HOUR)

const pastJobs = ref<PrintJobDto[]>([])
let pastLoadedAt = 0
async function loadPast() {
  if (!pastHours.value) {
    pastJobs.value = []
    return
  }
  try {
    // A long print that ends in the range may have started a day earlier
    const since = new Date(from.value - 2 * 24 * HOUR).toISOString().slice(0, 10)
    const items: PrintJobDto[] = []
    for (let page = 1; page <= 5; page++) {
      const response = await PrintJobService.searchJobsPaged({ startDate: since, page, pageSize: 200 })
      items.push(...response.items)
      if (page >= response.pages) break
    }
    pastJobs.value = items
    pastLoadedAt = Date.now()
  } catch (e) {
    console.error('[QueueTimeline] Could not load the past print jobs', e)
  }
}

// Wide ranges get a scrollable timeline; it opens with "now" in view
const totalHours = computed(() => pastHours.value + rangeHours.value)
const innerMinWidth = computed(() => (totalHours.value > 72 ? `${totalHours.value * 24}px` : undefined))
const scrollEl = ref<HTMLElement | null>(null)
async function scrollToNow() {
  await nextTick()
  const el = scrollEl.value
  if (!el || el.scrollWidth <= el.clientWidth) return
  const fraction = (now.value - from.value) / (until.value - from.value)
  el.scrollLeft = Math.max(0, fraction * el.scrollWidth - el.clientWidth * 0.6)
}

/** Slicer estimate (seconds) of the file each printer is printing, from its FDM Monster print job */
const printingFileSeconds = ref(new Map<number, { fileName: string; seconds: number }>())

async function loadPrintingEstimates() {
  try {
    const { items } = await PrintJobService.searchJobsPaged({ page: 1, pageSize: 50 })
    const map = new Map<number, { fileName: string; seconds: number }>()
    // Newest first: a printer can keep an old job marked printing, its current one wins
    for (const job of [...items].sort((a, b) => b.id - a.id)) {
      const seconds = job.metadata?.gcodePrintTimeSeconds
      if (job.status !== 'PRINTING' || job.printerId == null || !seconds || map.has(job.printerId)) continue
      map.set(job.printerId, { fileName: job.fileName, seconds })
    }
    printingFileSeconds.value = map
  } catch (e) {
    console.error('[QueueTimeline] Could not load the printing jobs', e)
  }
}

/** The slicer estimate only applies when the job is the file the printer reports now */
function fileSecondsOf(printerId: number, fileName?: string | null) {
  const job = printingFileSeconds.value.get(printerId)
  if (!job) return null
  const base = (name: string) => name.split('/').pop()
  return !fileName || base(job.fileName) === base(fileName) ? job.seconds : null
}

async function loadQueue() {
  loadPrintingEstimates()
  try {
    // The server pages the queue (200 at most per page)
    const items = []
    for (let page = 1; ; page++) {
      const response = await PrintQueueService.getGlobalQueue(page, 200)
      items.push(...response.items)
      if (page >= response.totalPages) break
    }
    queue.value = items.map((item) => ({
      printerId: item.printerId,
      jobId: item.jobId,
      fileName: item.fileName,
      queuePosition: item.queuePosition,
      minutes: item.estimatedTimeSeconds ? item.estimatedTimeSeconds / 60 : null,
      grams: item.filamentGrams ?? null,
      colors: item.filamentColors ?? null
    }))
  } catch (e) {
    console.error('[QueueTimeline] Could not load the queue', e)
  }
}

let refreshTimer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  await Promise.all([loadQueue(), loadPast()])
  scrollToNow()
  refreshTimer = setInterval(() => {
    now.value = Date.now()
    loadQueue()
    // The history changes slowly and costs more to load
    if (Date.now() - pastLoadedAt > 2 * 60 * 1000) loadPast()
  }, 30 * 1000)
})
onBeforeUnmount(() => clearInterval(refreshTimer))

defineExpose({ reload: loadQueue })

function printerNow(printerId: number): PrinterNow {
  if (!printerStateStore.isApiResponding(printerId)) return { kind: 'offline' }
  const payload = printerStateStore.printerJobsById[printerId]
  if (!payload) return { kind: 'idle' }
  const { minutes } = estimateLeftMinutes(
    payload.progress?.printTimeLeft,
    payload.progress?.printTime,
    payload.progress?.completion,
    fileSecondsOf(printerId, payload.job?.file?.name) ?? payload.job?.estimatedPrintTime
  )
  return {
    kind: printerStateStore.isPrinterPaused(printerId) ? 'paused' : 'printing',
    fileName: payload.job?.file?.name || printerStateStore.printingFilePathsByPrinterId[printerId] || '?',
    leftMinutes: minutes,
    progress: payload.progress?.completion ?? null
  }
}

type RowBlock = TimelineBlock | PastBlock

interface Row {
  printerId: number
  name: string
  now: PrinterNow
  plan: PrinterPlan
  isIdle: boolean
  subtitle: string
  past: PastBlock[]
  blocks: RowBlock[]
}

const rows = computed<Row[]>(() => {
  const list = printerStore.printers
    .filter((p) => p.enabled)
    .map((printer) => {
      const state = printerNow(printer.id)
      const jobs = queue.value.filter((j) => j.printerId === printer.id)
      const plan = planPrinter(now.value, state, jobs, { countNight: countNight.value, night: night.value, until: until.value })
      const isIdle = state.kind === 'idle'
      const subtitle =
        state.kind === 'offline'
          ? t('jobs.timeline.row.offline')
          : isIdle && !jobs.length
            ? t('jobs.timeline.row.free')
            : t('jobs.timeline.row.freeAt', { time: clock(plan.freeAt!) })
      return {
        printerId: printer.id,
        name: printer.name,
        now: state,
        plan,
        isIdle,
        subtitle,
        past: pastBlocks(pastJobs.value, printer.id, from.value, now.value),
        blocks: [] as RowBlock[]
      }
    })
  for (const row of list) {
    row.blocks = [...row.past, ...row.plan.blocks.filter((b) => b.end > now.value && b.start < until.value)]
  }
  return list.sort((a, b) =>
    sortBy.value === 'name'
      ? a.name.localeCompare(b.name)
      : (a.plan.freeAt ?? Infinity) - (b.plan.freeAt ?? Infinity)
  )
})

// Summary
const queuedCount = computed(() => queue.value.length)
const queuedMinutes = computed(() => queue.value.reduce((sum, j) => sum + (j.minutes ?? 0), 0))
const allDoneAt = computed(() => {
  const ends = rows.value.map((r) => r.plan.freeAt).filter((v): v is number => v !== null)
  return ends.length ? Math.max(...ends) : null
})
const offlineNames = computed(() => rows.value.filter((r) => r.now.kind === 'offline').map((r) => r.name))
const idleNames = computed(() => rows.value.filter((r) => r.isIdle).map((r) => r.name))
const past = computed(() => pastSummary(rows.value.map((r) => r.past), from.value, now.value))
const pastRangeLabel = computed(() => (pastHours.value >= 168 ? t('jobs.timeline.days', { n: pastHours.value / 24 }) : `${pastHours.value} h`))
const idleNightMinutes = computed(() => rows.value.reduce((sum, r) => sum + r.plan.idleNightMinutes, 0))

// Scale
const span = computed(() => until.value - from.value)
const x = (t: number) => `${((Math.min(Math.max(t, from.value), until.value) - from.value) / span.value) * 100}%`
const w = (a: number, b: number) =>
  `${Math.max(0, ((Math.min(b, until.value) - Math.max(a, from.value)) / span.value) * 100)}%`

const tickStepHours = computed(() => {
  const hours = totalHours.value
  if (hours <= 12) return 1
  if (hours <= 36) return 2
  if (hours <= 72) return 4
  return 6
})
const hourTicks = computed(() => {
  const list: number[] = []
  const step = tickStepHours.value
  // First whole hour after the start that falls on the step (00:00, 02:00, ...)
  const d = new Date(from.value)
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + 1)
  while (d.getHours() % step !== 0) d.setHours(d.getHours() + 1)
  for (let t = d.getTime(); t <= until.value; t += step * HOUR) list.push(t)
  return list
})
const ticks = computed(() => {
  const list = hourTicks.value.map((at) => ({ at, label: clock(at, false), day: false }))
  const d = new Date(from.value)
  d.setHours(24, 0, 0, 0)
  for (let t = d.getTime(); t <= until.value; t += 24 * HOUR) {
    list.push({ at: t + 1, label: new Date(t).toLocaleDateString(locale.value, { weekday: 'short', day: 'numeric' }), day: true })
  }
  return list
})
const bands = computed(() => (countNight.value ? nightBands(from.value, until.value, night.value) : []))

// Formatting
function clock(t: number, withDay = true) {
  const date = new Date(t)
  const time = formatClock(date, locale.value)
  if (!withDay || new Date(now.value).toDateString() === date.toDateString()) return time
  return `${date.toLocaleDateString(locale.value, { weekday: 'short' })} ${time}`
}
function duration(minutes: number) {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${r} min` : `${h} h`
}
function minuteLabel(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}
const approx = (block: TimelineBlock | PastBlock) => ('estimated' in block && block.estimated ? '~' : '')

function blockClass(block: TimelineBlock) {
  if (block.kind === 'queued') return { queued: true, wait: block.waitsForSend, 'queued-offline': block.offline }
  if (block.kind === 'night-gap') return { gap: true }
  return { [block.kind]: true }
}
function blockLabel(block: TimelineBlock, row?: Row) {
  switch (block.kind) {
    case 'current':
      return t('jobs.timeline.block.printing', { file: block.fileName, left: approx(block) + duration((block.end - now.value) / 60000) })
    case 'paused':
      return t('jobs.timeline.block.paused', { file: block.fileName })
    case 'queued':
      return `${block.position}. ${block.job.fileName}`
    case 'offline':
      return t('jobs.timeline.block.offline', { count: queue.value.filter((j) => j.printerId === row?.printerId).length })
    case 'night-gap':
      return block.tail ? t('jobs.timeline.block.gapTail') : t('jobs.timeline.block.gapWait')
  }
}
function blockTitle(block: TimelineBlock) {
  if (block.kind === 'queued') return `${block.job.fileName} · ${approx(block)}${duration((block.end - block.start) / 60000)}`
  return blockLabel(block)
}

// Selected block
const selected = computed(() => {
  if (!selectedKey.value) return null
  const [printerId, index] = selectedKey.value.split(':').map(Number)
  const row = rows.value.find((r) => r.printerId === printerId)
  const block = row?.blocks[index] as TimelineBlock | undefined
  if (!row || !block || (block.kind !== 'current' && block.kind !== 'paused' && block.kind !== 'queued')) return null
  const before = row.blocks[index - 1] as TimelineBlock | undefined
  const state =
    block.kind === 'queued'
      ? t(block.offline ? 'jobs.timeline.detail.positionOffline' : 'jobs.timeline.detail.position', { position: block.position })
      : block.kind === 'paused'
        ? t('jobs.timeline.detail.paused')
        : t('jobs.timeline.detail.printing', { progress: Math.round(block.progress ?? 0) })
  return {
    printerId,
    printerName: row.name,
    block,
    fileName: block.kind === 'queued' ? block.job.fileName : block.fileName,
    state,
    waitedAtNight: block.kind === 'queued' && before?.kind === 'night-gap' ? (before.end - before.start) / 60000 : 0
  }
})

// Selected past job: kept by job id, so it survives a reload of the history
const selectedPastKey = ref<string | null>(null)
function selectFuture(key: string) {
  selectedPastKey.value = null
  selectedKey.value = key
}
function selectPast(printerId: number, block: PastBlock) {
  selectedKey.value = null
  selectedPastKey.value = `${printerId}:${block.jobId}`
}
const selectedPast = computed(() => {
  if (!selectedPastKey.value) return null
  const [printerId, jobId] = selectedPastKey.value.split(':').map(Number)
  const row = rows.value.find((r) => r.printerId === printerId)
  const block = row?.past.find((b) => b.jobId === jobId)
  if (!row || !block) return null
  const realMinutes = (block.end - block.start) / 60000
  return {
    printerId,
    printerName: row.name,
    block,
    realMinutes,
    // Real time against the slicer estimate, for a finished print with a known end
    vsSlicer:
      block.result === 'completed' && !block.estimated && block.estimateSeconds
        ? realMinutes - block.estimateSeconds / 60
        : null
  }
})
const pastLabel = (block: PastBlock) => t(`jobs.timeline.past.result.${block.result}`)
function pastTitle(block: PastBlock) {
  return `${block.fileName} · ${pastLabel(block)} · ${clock(block.start)}–${approx(block)}${clock(block.end)}`
}

// Print a past job again: the queue dialog of File Storage, with its printer checked. A new job is created from
// the stored file, the past job stays in the history.
const reprintOpen = ref(false)
const reprintFile = ref<{ fileStorageId: string; fileName: string; metadata?: undefined } | null>(null)
const reprintPrinters = ref<number[]>([])
function printAgain() {
  const s = selectedPast.value
  if (!s?.block.fileStorageId) return
  reprintFile.value = { fileStorageId: s.block.fileStorageId, fileName: s.block.fileName }
  reprintPrinters.value = [s.printerId]
  reprintOpen.value = true
}
async function onReprinted() {
  await loadQueue()
}

const jobDetailsDialog = useDialog(DialogName.PrintJobDetailsDialog)
function viewJob() {
  if (selectedPast.value) jobDetailsDialog.openDialog({ jobId: selectedPast.value.block.jobId })
}

async function sendNow() {
  const s = selected.value
  if (!s || s.block.kind !== 'queued') return
  sending.value = true
  try {
    const submitted = await submitQueuedJob(s.block.job.jobId, s.printerId, s.block.job.fileName, s.printerName)
    if (!submitted) return
    info(t('jobs.msg.submittedTitle'), t('jobs.msg.submitted', { name: s.block.job.fileName }), 3000)
    selectedKey.value = null
    await loadQueue()
    await invalidateGlobalQueue()
  } catch (err: any) {
    error(t('jobs.msg.submitFailedTitle'), err?.response?.data?.message || err?.message || t('jobs.msg.submitFailed'))
  } finally {
    sending.value = false
  }
}

// Night hours editor
const nightMenu = ref(false)
const savingNight = ref(false)
const nightStartInput = ref('')
const nightEndInput = ref('')
watch(nightMenu, (open) => {
  if (!open) return
  nightStartInput.value = minuteLabel(night.value.startMinute)
  nightEndInput.value = minuteLabel(night.value.endMinute)
})
const parseTime = (value: string) => {
  const [h, m] = value.split(':').map(Number)
  return Number.isInteger(h) && Number.isInteger(m) ? h * 60 + m : null
}
async function saveNight() {
  const start = parseTime(nightStartInput.value)
  const end = parseTime(nightEndInput.value)
  if (start === null || end === null || !settingsStore.frontendSettings) return
  savingNight.value = true
  try {
    await settingsStore.updateFrontendSettings({ ...settingsStore.frontendSettings, nightStartMinute: start, nightEndMinute: end })
    info(t('jobs.timeline.nightSaved'), '', 2000)
    nightMenu.value = false
  } catch (err: any) {
    error(t('jobs.timeline.nightSaveFailed'), err?.response?.data?.message || err?.message || '')
  } finally {
    savingNight.value = false
  }
}
</script>

<style scoped>
.queue-timeline {
  display: grid;
  gap: 12px;
  --tl-night: rgba(130, 140, 230, 0.1);
  --tl-night-line: #8f98d6;
}

.tl-totals {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
}
.tl-tile {
  padding: 12px 16px;
  display: grid;
  gap: 2px;
}
.tl-tile .k,
.facts .k {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tl-tile .v {
  font-size: 22px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.tl-tile .s {
  font-size: 12.5px;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tl-tile.past .v {
  color: rgb(var(--v-theme-success));
}
.tl-tile.night .v,
.night-text {
  color: var(--tl-night-line);
}

.tl-range {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tl-controls {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
}

.tl {
  overflow: hidden;
}
.tl-scroll {
  overflow-x: auto;
}
.tl-inner {
  min-width: 900px;
  padding: 10px 16px 14px;
  display: grid;
  gap: 8px;
}
.tl-row {
  display: grid;
  grid-template-columns: 170px 1fr;
  align-items: center;
  gap: 12px;
}
.tl-name {
  min-width: 0;
  font-size: 14px;
  font-weight: 500;
}
.tl-name small {
  display: block;
  font-weight: 400;
  font-size: 12px;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tl-name small.free {
  color: rgb(var(--v-theme-primary));
}
.tl-track {
  position: relative;
  height: 38px;
  border-radius: 6px;
  overflow: hidden;
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.tl-nightband {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--tl-night);
}
.tl-grid {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.tl-now {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 2px solid rgb(var(--v-theme-primary));
  z-index: 3;
}
.tl-scale {
  position: relative;
  height: 36px;
  font-size: 11px;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tl-scale span {
  position: absolute;
  bottom: 2px;
  transform: translateX(-50%);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tl-scale span.day {
  bottom: 18px;
  transform: none;
  font-weight: 500;
  color: rgb(var(--v-theme-on-surface));
}
.tl-scale .tl-nowlabel {
  top: 0;
  bottom: auto;
  transform: none;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-weight: 500;
  padding: 0 6px;
  border-radius: 99px;
  z-index: 3;
}

.tl-block {
  position: absolute;
  top: 4px;
  bottom: 4px;
  min-width: 4px;
  border-radius: 5px;
  border: 1px solid transparent;
  padding: 0 7px;
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  white-space: nowrap;
  font-size: 12px;
  text-align: left;
  color: rgb(var(--v-theme-on-surface));
}
.tl-block .label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.tl-block .dots {
  display: inline-flex;
  gap: 2px;
  flex-shrink: 0;
}
.tl-block .dots i,
.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1px solid rgba(128, 128, 128, 0.6);
}
.dot {
  width: 13px;
  height: 13px;
  margin-right: 3px;
  vertical-align: -2px;
}
.tl-block.current {
  background: rgb(var(--v-theme-success));
  color: rgb(var(--v-theme-on-success));
  font-weight: 500;
}
.tl-block.paused {
  background: repeating-linear-gradient(45deg, rgba(var(--v-theme-warning), 0.18) 0 6px, transparent 6px 12px);
  border-color: rgb(var(--v-theme-warning));
  color: rgb(var(--v-theme-warning));
  font-weight: 500;
}
.tl-block.queued {
  background: rgba(var(--v-theme-primary), 0.16);
  border-color: rgb(var(--v-theme-primary));
}
.tl-block.queued.queued-offline {
  opacity: 0.6;
  background: rgba(var(--v-theme-error), 0.08);
  border: 1px dashed rgb(var(--v-theme-error));
}
.tl-block.queued.wait {
  border-style: dashed;
}
.tl-block.offline {
  background: rgba(var(--v-theme-error), 0.12);
  border: 1px dashed rgb(var(--v-theme-error));
  color: rgb(var(--v-theme-error));
  font-weight: 500;
}
.tl-block.gap {
  border: 1px dashed var(--tl-night-line);
  color: var(--tl-night-line);
  font-size: 11px;
}
button.tl-block {
  cursor: pointer;
}
/* The past: what was printed, colored by how it ended */
.tl-block.past,
.lg.past {
  border: 1px solid transparent;
}
.tl-block.past {
  opacity: 0.85;
}
.tl-block.past.completed,
.lg.past.completed {
  background: rgba(var(--v-theme-success), 0.35);
  border-color: rgba(var(--v-theme-success), 0.7);
}
.tl-block.past.failed,
.lg.past.failed {
  background: rgba(var(--v-theme-error), 0.35);
  border-color: rgb(var(--v-theme-error));
}
.tl-block.past.cancelled,
.lg.past.cancelled {
  background: rgba(var(--v-theme-warning), 0.25);
  border-color: rgba(var(--v-theme-warning), 0.8);
}
.tl-block.past.unknown,
.lg.past.unknown {
  background: repeating-linear-gradient(45deg, rgba(var(--v-theme-on-surface), 0.12) 0 6px, transparent 6px 12px);
  border-color: rgba(var(--v-theme-on-surface), 0.35);
}
.tl-block.past.printing,
.lg.past.printing {
  background: rgba(var(--v-theme-success), 0.6);
}
.tl-block.past.estimated {
  border-style: dashed;
}
.facts .lg {
  margin-right: 6px;
}
button.tl-block[aria-pressed='true'] {
  outline: 2px solid rgb(var(--v-theme-on-surface));
  outline-offset: 1px;
  z-index: 2;
}

.tl-legend {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 12px;
  padding: 10px 16px 12px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.lg {
  display: inline-block;
  width: 16px;
  height: 10px;
  border-radius: 3px;
  margin-right: 6px;
  vertical-align: -1px;
  border: 1px solid transparent;
}
.lg.current { background: rgb(var(--v-theme-success)); }
.lg.queued { background: rgba(var(--v-theme-primary), 0.16); border-color: rgb(var(--v-theme-primary)); }
.lg.wait { border: 1px dashed rgb(var(--v-theme-primary)); }
.lg.paused { background: rgba(var(--v-theme-warning), 0.3); border-color: rgb(var(--v-theme-warning)); }
.lg.offline { background: rgba(var(--v-theme-error), 0.08); border: 1px dashed rgb(var(--v-theme-error)); }
.lg.night { background: var(--tl-night); }
.lg.gap { border: 1px dashed var(--tl-night-line); }

.tl-detail {
  padding: 14px 16px;
  display: grid;
  gap: 10px;
}
.tl-detail .file {
  overflow-wrap: anywhere;
}
.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px 16px;
}
.facts > div {
  display: grid;
}
.facts .v {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 600px) {
  .tl-row {
    grid-template-columns: 110px 1fr;
    gap: 8px;
  }
}
</style>
