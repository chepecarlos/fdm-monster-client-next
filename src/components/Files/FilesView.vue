<template>
  <v-container fluid>
    <!-- Drag and Drop Upload Area -->
    <v-card
      class="mb-6 upload-drop-zone"
      elevation="2"
      :class="{ 'drag-over': isDragging }"
      @dragenter.prevent="handleDragEnter"
      @dragover.prevent="handleDragOver"
      @dragleave.prevent="handleDragLeave"
      @drop.prevent="handleDrop"
    >
      <v-card-text class="text-center pa-6">
        <v-icon
          size="64"
          color="primary"
          class="mb-4"
          >cloud_upload</v-icon
        >
        <h3 class="text-h6 mb-2">{{ t('files.upload.title') }}</h3>
        <p class="text-body-2 text-medium-emphasis mb-4">
          {{ t('files.upload.hint') }}
        </p>
        <input
          ref="fileInput"
          type="file"
          multiple
          accept=".gcode,.3mf,.bgcode"
          style="display: none"
          @change="handleFileSelect"
        />
        <v-btn
          color="primary"
          variant="elevated"
          @click="fileInput?.click()"
          :loading="uploading"
        >
          <v-icon start>folder_open</v-icon>
          {{ t('files.upload.select') }}
        </v-btn>
        <div
          v-if="uploadProgress.length > 0"
          class="mt-4"
        >
          <v-progress-linear
            v-for="(progress, index) in uploadProgress"
            :key="index"
            :model-value="progress.percent"
            :color="progress.error ? 'error' : 'primary'"
            height="25"
            class="mb-2"
          >
            <template #default>
              <div class="text-caption">
                {{ progress.fileName }} -
                {{ progress.error || `${progress.percent}%` }}
              </div>
            </template>
          </v-progress-linear>
        </div>
      </v-card-text>
    </v-card>

    <!-- Files Grid -->
    <v-card elevation="2">
      <v-card-title class="d-flex align-center pb-0">
        <v-icon
          class="mr-3"
          color="primary"
          >inventory_2</v-icon
        >
        <span class="text-h6">{{ t('files.title') }}</span>
        <v-spacer />
        <v-chip
          v-if="totalCount > 0"
          variant="tonal"
          size="small"
          class="mr-3"
        >
          {{ t('files.count', totalCount) }}
        </v-chip>
        <v-text-field
          v-model="searchQuery"
          prepend-inner-icon="search"
          :label="t('files.search')"
          variant="outlined"
          density="compact"
          hide-details
          clearable
          class="mr-4"
          style="max-width: 300px"
        />
        <v-btn
          color="primary"
          @click="loadFiles"
          :loading="loading"
          variant="elevated"
        >
          <v-icon left>refresh</v-icon>
          {{ t('files.refresh') }}
        </v-btn>
      </v-card-title>

      <!-- Filters -->
      <v-card-text class="pt-4 pb-0" data-testid="file-filters">
        <div class="d-flex align-center flex-wrap ga-3">
          <v-icon size="small" class="text-medium-emphasis">filter_list</v-icon>
          <v-select
            v-for="key in FILE_FILTER_KEYS"
            :key="key"
            v-model="filters[key]"
            :items="filterItems[key]"
            :label="t(`files.filters.${ key }`)"
            :data-testid="`file-filter-${ key }`"
            :disabled="!filterItems[key].length"
            multiple
            chips
            closable-chips
            clearable
            density="compact"
            variant="outlined"
            hide-details
            class="file-filter"
          />
          <v-btn
            v-if="hasFileFilters(filters)"
            size="small"
            variant="text"
            prepend-icon="filter_list_off"
            data-testid="file-filters-clear"
            @click="clearFilters"
          >
            {{ t('files.filters.clear') }}
          </v-btn>
          <span v-if="hasFileFilters(filters)" class="text-caption text-medium-emphasis">
            {{ t('files.filters.matching', { n: filteredFiles.length }) }}
          </span>
        </div>
      </v-card-text>

      <!-- Folders -->
      <v-card-text class="pt-4 pb-0" data-testid="folder-bar">
        <div class="d-flex align-center flex-wrap ga-1">
          <v-icon size="small" class="mr-1">folder_open</v-icon>
          <template v-for="(crumb, idx) in breadcrumbs" :key="crumb.path">
            <span v-if="idx > 0" class="text-medium-emphasis">/</span>
            <!-- The current folder is plain text, so its name can be selected and copied -->
            <span
              v-if="crumb.path === currentFolder"
              class="px-1 text-body-2 font-weight-medium current-folder"
              data-testid="folder-current"
            >
              {{ crumb.name }}
            </span>
            <v-btn
              v-else
              size="small"
              variant="text"
              class="px-1 text-none"
              @click="openFolder(crumb.path)"
            >
              {{ crumb.name }}
            </v-btn>
          </template>
          <v-spacer />
          <div class="d-flex flex-wrap ga-3">
            <v-btn size="small" variant="tonal" data-testid="folder-create" @click="createFolder">
              <v-icon start>create_new_folder</v-icon>
              {{ t('files.folders.new') }}
            </v-btn>
            <template v-if="currentFolder">
              <v-btn size="small" variant="tonal" data-testid="folder-rename" @click="renameCurrentFolder">
                <v-icon start>drive_file_rename_outline</v-icon>
                {{ t('files.folders.rename') }}
              </v-btn>
              <v-btn size="small" variant="tonal" color="error" data-testid="folder-delete" @click="deleteCurrentFolder">
                <v-icon start>folder_delete</v-icon>
                {{ t('files.folders.delete') }}
              </v-btn>
            </template>
          </div>
        </div>
        <div v-if="subFolders.length > 0" class="d-flex flex-wrap ga-2 mt-2">
          <v-chip
            v-for="folder in subFolders"
            :key="folder.path"
            prepend-icon="folder"
            variant="outlined"
            @click="openFolder(folder.path)"
          >
            {{ folder.name }}
            <span class="ml-1 text-medium-emphasis">({{ folder.fileCount }})</span>
          </v-chip>
        </div>
      </v-card-text>

      <!-- Bulk actions -->
      <v-card-text
        v-if="filteredFiles.length > 0"
        class="d-flex align-center flex-wrap ga-2 pb-0"
      >
        <v-btn
          color="error"
          variant="tonal"
          size="small"
          :disabled="selectedIds.length === 0 || bulkDeleting"
          :loading="bulkDeleting && bulkMode === 'selected'"
          data-testid="bulk-delete-selected"
          @click="deleteSelectedFiles"
        >
          <v-icon start>delete_sweep</v-icon>
          {{ t('files.bulk.deleteSelected', { n: selectedIds.length }) }}
        </v-btn>
        <v-btn
          color="primary"
          variant="tonal"
          size="small"
          :disabled="selectedIds.length === 0 || bulkDeleting"
          data-testid="bulk-move-selected"
          @click="openMoveDialog"
        >
          <v-icon start>drive_file_move</v-icon>
          {{ t('files.bulk.moveSelected', { n: selectedIds.length }) }}
        </v-btn>
        <v-btn
          color="error"
          variant="outlined"
          size="small"
          :disabled="bulkDeleting"
          :loading="bulkDeleting && bulkMode === 'all'"
          data-testid="bulk-delete-all"
          @click="deleteAllShownFiles"
        >
          <v-icon start>delete_forever</v-icon>
          {{ t(searchQuery || hasFileFilters(filters) ? 'files.bulk.deleteAllMatching' : currentFolder ? 'files.bulk.deleteAllInFolder' : 'files.bulk.deleteAll', { n: filteredFiles.length }) }}
        </v-btn>
        <v-btn
          v-if="selectedIds.length > 0"
          variant="text"
          size="small"
          :disabled="bulkDeleting"
          @click="selectedIds = []"
        >
          {{ t('files.bulk.clearSelection') }}
        </v-btn>
        <v-progress-linear
          v-if="bulkDeleting"
          :model-value="bulkProgress.total ? (bulkProgress.done / bulkProgress.total) * 100 : 0"
          color="error"
          height="20"
          class="mt-2"
        >
          <template #default>
            <div class="text-caption">
              {{ t('files.bulk.progress', { done: bulkProgress.done, total: bulkProgress.total }) }}
            </div>
          </template>
        </v-progress-linear>
      </v-card-text>

      <v-card-text>
        <v-data-table
          v-model="selectedIds"
          :headers="headers"
          :items="filteredFiles"
          :loading="loading"
          item-value="fileStorageId"
          show-select
          class="files-table"
          :loading-text="t('files.loading')"
          :no-data-text="t('files.noData')"
          :items-per-page="25"
        >
          <template #item.thumbnail="{ item }">
            <FileThumbnailCell :file-storage-id="item.fileStorageId" :thumbnails="item.thumbnails || []"/>
          </template>

          <!-- File Name Column -->
          <template #item.fileName="{ item }">
            <div>
              <div class="text-body-2 font-weight-medium">
                {{ item.metadata?._originalFileName || item.fileName }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ item.fileFormat.toUpperCase() }} •
                {{ formatFileSize(item.fileSize) }}
                <v-chip
                  v-if="item.fileFormat === '3mf' && item.metadata?.hasGcode === false"
                  class="ml-1"
                  color="warning"
                  size="x-small"
                  variant="tonal"
                >
                  {{ t('files.notSliced') }}
                  <v-tooltip activator="parent" location="top">{{ t('files.notSlicedHint') }}</v-tooltip>
                </v-chip>
                <template v-if="folderOf(item) !== currentFolder">
                  •
                  <v-icon size="x-small">folder</v-icon>
                  {{ folderOf(item) || t('files.folders.allFiles') }}
                </template>
              </div>
            </div>
          </template>

          <!-- Slicer Column: where the file comes from -->
          <template #item.printerType="{ item }">
            <v-chip
              v-if="getSlicerInfo(item.metadata)"
              size="small"
              variant="tonal"
              :color="getSlicerInfo(item.metadata)!.color"
              data-testid="file-slicer"
            >
              {{ getSlicerInfo(item.metadata)!.name }}
              <v-tooltip activator="parent" location="top">
                {{ [getSlicerInfo(item.metadata)!.name, getSlicerInfo(item.metadata)!.version].filter(Boolean).join(' ') }}<template v-if="item.metadata?.printerModel"> · {{ item.metadata.printerModel }}</template>
              </v-tooltip>
            </v-chip>
            <span
              v-else
              class="text-medium-emphasis"
              >-</span
            >
          </template>

          <!-- Material Column -->
          <template #item.material="{ item }">
            <template v-if="item.metadata?.filamentType">
              <template v-if="Array.isArray(item.metadata.filamentType)">
                <v-chip
                  v-for="(type, idx) in item.metadata.filamentType"
                  :key="idx"
                  size="small"
                  variant="tonal"
                  color="orange"
                  class="mr-1 mb-1"
                >
                  {{ type }}
                </v-chip>
              </template>
              <template v-else>
                <v-chip size="small" variant="tonal" color="orange">
                  {{ item.metadata.filamentType }}
                </v-chip>
              </template>
            </template>
            <span v-else-if="!item.metadata?.filamentColors?.length" class="text-medium-emphasis">-</span>
            <div
              v-if="item.metadata?.filamentColors?.length"
              class="d-flex flex-wrap ga-1 mt-1"
              data-testid="filament-colors"
            >
              <v-tooltip
                v-for="(color, idx) in item.metadata.filamentColors"
                :key="idx"
                :text="color"
                location="top"
              >
                <template #activator="{ props }">
                  <span
                    v-bind="props"
                    class="filament-color-dot"
                    :style="{ backgroundColor: color }"
                    :aria-label="t('files.filamentColor', { color })"
                  />
                </template>
              </v-tooltip>
            </div>
          </template>

          <!-- Temperatures Column -->
          <template #item.temperatures="{ item }">
            <div
              v-if="
                item.metadata?.nozzleTemperature ||
                item.metadata?.bedTemperature
              "
              class="text-caption"
            >
              <div v-if="item.metadata.nozzleTemperature">
                🔥 {{ item.metadata.nozzleTemperature }}°C
              </div>
              <div v-if="item.metadata.bedTemperature">
                🛏️ {{ item.metadata.bedTemperature }}°C
              </div>
            </div>
            <span
              v-else
              class="text-medium-emphasis"
              >-</span
            >
          </template>

          <!-- Plates Column -->
          <template #item.plates="{ item }">
            <v-chip
              size="small"
              variant="tonal"
              color="blue"
            >
              <v-icon
                start
                size="small"
                >layers</v-icon
              >
              {{ item.metadata?.totalPlates ?? 1 }}
            </v-chip>
          </template>

          <!-- Printer Model Column -->
          <template #item.printerModel="{ item }">
            <div
              v-if="item.metadata?.printerModel"
              class="text-caption"
            >
              {{ item.metadata.printerModel }}
            </div>
            <span
              v-else
              class="text-medium-emphasis"
              >-</span
            >
          </template>

          <!-- Print Time Column -->
          <template #item.printTime="{ item }">
            <div
              v-if="item.metadata?.gcodePrintTimeSeconds"
              class="text-body-2"
            >
              <v-chip
                color="info"
                size="small"
                variant="tonal"
              >
                <v-icon
                  start
                  size="small"
                  >schedule</v-icon
                >
                {{ formatDuration(item.metadata.gcodePrintTimeSeconds) }}
              </v-chip>
            </div>
            <span
              v-else
              class="text-medium-emphasis"
              >-</span
            >
          </template>

          <!-- Filament Column -->
          <template #item.filament="{ item }">
            <div v-if="item.metadata?.filamentUsedGrams !== undefined && item.metadata?.filamentUsedGrams !== null" class="text-body-2">
              <v-chip color="green" size="small" variant="tonal">
                <v-icon start size="small">fitness_center</v-icon>
                <template v-if="Array.isArray(item.metadata.filamentUsedGrams)">
                  <span v-for="(val, idx) in item.metadata.filamentUsedGrams" :key="idx">
                    {{ val != null ? val.toFixed(1) : '-' }}g<span v-if="idx < item.metadata.filamentUsedGrams.length - 1">, </span>
                  </span>
                </template>
                <template v-else>
                  {{ item.metadata.filamentUsedGrams.toFixed(1) }}g
                </template>
              </v-chip>
            </div>
            <span
              v-else
              class="text-medium-emphasis"
              >-</span
            >
          </template>

          <!-- Created Date Column -->
          <template #item.createdAt="{ item }">
            <div class="text-body-2">
              <div>{{ formatDate(item.createdAt) }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ formatRelativeTime(item.createdAt) }}
              </div>
            </div>
          </template>

          <!-- Actions Column -->
          <template #item.actions="{ item }">
            <v-btn
              icon="add_to_queue"
              size="small"
              variant="text"
              color="primary"
              @click="openQueueDialog(item)"
            >
              <v-icon>add_to_queue</v-icon>
              <v-tooltip
                activator="parent"
                location="top"
              >
                {{ t('files.actions.addToQueue') }}
              </v-tooltip>
            </v-btn>
            <v-btn
              icon="analytics"
              size="small"
              variant="text"
              color="info"
              @click="analyzeFile(item)"
              :loading="analyzingFiles.has(item.fileStorageId)"
            >
              <v-icon>analytics</v-icon>
              <v-tooltip
                activator="parent"
                location="top"
              >
                {{ t('files.actions.analyze') }}
              </v-tooltip>
            </v-btn>
            <v-btn
              icon="visibility"
              size="small"
              variant="text"
              color="primary"
              @click="viewFile(item)"
            >
              <v-icon>visibility</v-icon>
              <v-tooltip
                activator="parent"
                location="top"
              >
                {{ t('files.actions.viewDetails') }}
              </v-tooltip>
            </v-btn>
            <v-btn
              icon="download"
              size="small"
              variant="text"
              color="primary"
              :loading="downloadingFiles.has(item.fileStorageId)"
              @click="downloadFile(item)"
            >
              <v-icon>download</v-icon>
              <v-tooltip
                activator="parent"
                location="top"
              >
                {{ t('files.actions.download') }}
              </v-tooltip>
            </v-btn>
            <v-btn
              icon="delete"
              size="small"
              variant="text"
              color="error"
              @click="deleteFile(item)"
            >
              <v-icon>delete</v-icon>
              <v-tooltip
                activator="parent"
                location="top"
              >
                {{ t('files.actions.delete') }}
              </v-tooltip>
            </v-btn>
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>

    <FileDetailsDialog
      v-model="detailsDialog"
      :file="selectedFile"
    />

    <v-dialog v-model="moveDialog" max-width="480">
      <v-card>
        <v-card-title>{{ t('files.move.title', selectedIds.length) }}</v-card-title>
        <v-card-text>
          <v-combobox
            v-model="moveTarget"
            :items="folderPaths"
            :label="t('files.move.destination')"
            :hint="t('files.move.hint')"
            persistent-hint
            clearable
            autofocus
            data-testid="move-target"
            @keyup.enter="moveSelectedFiles"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="moveDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" :loading="moving" data-testid="move-confirm" @click="moveSelectedFiles">{{ t('files.move.move') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <QueueFileDialog
      v-model="queueDialog"
      :file="selectedFileForQueue"
    />
  </v-container>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  FileStorageService,
  type FileMetadata,
  type VirtualDirectory
} from '@/backend/file-storage.service'
import {
  ROOT_FOLDER,
  allFolderPaths,
  childFolders,
  folderBreadcrumbs,
  folderName,
  folderOf,
  isInFolder,
  joinFolder,
  parentFolder,
  validateFolderName
} from '@/utils/virtual-folders.util'
import { usePrinterStore } from '@/store/printer.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import { formatFileSize } from '@/utils/file-size.util'
import { formatDate, formatRelativeTime, formatDuration } from '@/utils/date-time.utils'
import { getSlicerInfo } from '@/shared/slicer-info.util'
import {
  FILE_FILTER_KEYS,
  fileFilterOptions,
  fileFiltersFromQuery,
  fileFiltersToQuery,
  fileTotalGrams,
  hasFileFilters,
  matchesFileFilters,
  type FileFilterKey,
  type FileFilters
} from '@/utils/file-filters.util'
import { useRoute, useRouter } from 'vue-router'
import FileDetailsDialog from './FileDetailsDialog.vue'
import QueueFileDialog from './QueueFileDialog.vue'

const { t } = useI18n()
const snackbar = useSnackbar()
const printerStore = usePrinterStore()

const files = ref<FileMetadata[]>([])
const loading = ref(false)
const searchQuery = ref('')
const detailsDialog = ref(false)
const selectedFile = ref<FileMetadata | null>(null)
const queueDialog = ref(false)
const selectedFileForQueue = ref<FileMetadata | null>(null)
const uploading = ref(false)
const isDragging = ref(false)
const dragDepth = ref(0)
const uploadProgress = ref<
  Array<{ fileName: string; percent: number; error?: string }>
>([])
const fileInput = ref<HTMLInputElement | null>(null)
const analyzingFiles = ref<Set<string>>(new Set())
const selectedIds = ref<string[]>([])
const bulkDeleting = ref(false)
const bulkMode = ref<'selected' | 'all' | null>(null)
const bulkProgress = ref({ done: 0, total: 0 })

const headers = computed(() => [
  { title: '', key: 'thumbnail', sortable: false, width: '80px' },
  { title: t('files.headers.fileName'), key: 'fileName', sortable: true },
  { title: t('files.headers.type'), key: 'printerType', sortable: false },
  { title: t('files.headers.material'), key: 'material', sortable: false },
  { title: t('files.headers.temps'), key: 'temperatures', sortable: false },
  {
    title: t('files.headers.plates'),
    key: 'plates',
    sortable: true,
    value: (item: FileMetadata) => Number(item.metadata?.totalPlates ?? 1)
  },
  {
    title: t('files.headers.model'),
    key: 'printerModel',
    sortable: true,
    value: (item: FileMetadata) => item.metadata?.printerModel ?? ''
  },
  {
    title: t('files.headers.printTime'),
    key: 'printTime',
    sortable: true,
    value: (item: FileMetadata) => item.metadata?.gcodePrintTimeSeconds ?? -1
  },
  {
    title: t('files.headers.filament'),
    key: 'filament',
    sortable: true,
    value: (item: FileMetadata) => fileTotalGrams(item) ?? -1
  },
  { title: t('files.headers.created'), key: 'createdAt', sortable: true },
  { title: t('files.headers.actions'), key: 'actions', sortable: false, align: 'end' as const }
])

const totalCount = computed(() => files.value.length)

const directories = ref<VirtualDirectory[]>([])
const currentFolder = ref(ROOT_FOLDER)
const moveDialog = ref(false)
const moveTarget = ref<string | null>(null)
const moving = ref(false)

const filePaths = computed(() => files.value.map(folderOf))
const folderPaths = computed(() => allFolderPaths(filePaths.value, directories.value.map((d) => d.path)))
const subFolders = computed(() => childFolders(currentFolder.value, folderPaths.value, filePaths.value))
const breadcrumbs = computed(() => folderBreadcrumbs(currentFolder.value))

// Filters, kept in the address so they survive a reload (?material=PLA&model=U1)
const route = useRoute()
const router = useRouter()
const filters = reactive<FileFilters>(fileFiltersFromQuery(route.query))
const filterOptions = computed(() => fileFilterOptions(files.value))
const filterItems = computed(() =>
  Object.fromEntries(
    FILE_FILTER_KEYS.map((key) => [
      key,
      // Selected values stay in the list even when no file has them any more
      [
        ...filterOptions.value[key],
        ...(filters[key] as string[])
          .filter((value) => !filterOptions.value[key].some((o) => o.value === value))
          .map((value) => ({ value, count: 0 }))
      ].map((option) => ({
        value: option.value,
        title: `${ key === 'plates' ? t(`files.filters.plates_${ option.value }`) : option.value } (${ option.count })`
      }))
    ])
  ) as Record<FileFilterKey, Array<{ value: string; title: string }>>
)
const clearFilters = () => {
  for (const key of FILE_FILTER_KEYS) filters[key] = []
}
watch(
  () => FILE_FILTER_KEYS.map((key) => filters[key].join('\u0000')).join('|'),
  () => {
    selectedIds.value = []
    router.replace({ query: fileFiltersToQuery(route.query, filters) }).catch(() => undefined)
  }
)

// Without a search or filter only the files directly in the current folder are shown;
// a search or filter also looks inside its sub-folders.
const filesInView = computed(() =>
  searchQuery.value || hasFileFilters(filters)
    ? files.value.filter((file) => isInFolder(folderOf(file), currentFolder.value))
    : files.value.filter((file) => folderOf(file) === currentFolder.value)
)

const filteredFiles = computed(() => {
  const filtered = hasFileFilters(filters)
    ? filesInView.value.filter((file) => matchesFileFilters(file, filters))
    : filesInView.value
  if (!searchQuery.value) {
    return filtered
  }
  const query = searchQuery.value.toLowerCase()
  return filtered.filter(
    (file) =>
      file.fileName.toLowerCase().includes(query) ||
      file.fileHash.toLowerCase().includes(query) ||
      file.fileStorageId.toLowerCase().includes(query)
  )
})

onMounted(async () => {
  await loadFiles()
  await printerStore.loadPrinters()
})

const loadFiles = async () => {
  loading.value = true
  try {
    const [response] = await Promise.all([FileStorageService.listFiles(), loadDirectories()])
    files.value = response.files
  } catch (error) {
    console.error('Failed to load files:', error)
    snackbar.error(t('files.loadFailed'))
  } finally {
    loading.value = false
  }
}

const loadDirectories = async () => {
  try {
    directories.value = (await FileStorageService.listVirtualDirectories()).directories
  } catch (error) {
    // Servers without virtual directory support: folders only come from file paths
    console.debug('Failed to load virtual directories:', error)
    directories.value = []
  }
}

const openFolder = (path: string) => {
  currentFolder.value = path
  selectedIds.value = []
}

const askFolderName = (message: string, current = ''): string | null => {
  const name = prompt(message, current)
  if (name === null) return null
  const error = validateFolderName(name)
  if (error) {
    snackbar.error(error)
    return null
  }
  return name.trim()
}

const createFolder = async () => {
  const name = askFolderName(currentFolder.value ? t('files.folders.promptNewInside', { folder: currentFolder.value }) : t('files.folders.promptNew'))
  if (!name) return
  const path = joinFolder(currentFolder.value, name)
  if (folderPaths.value.includes(path)) {
    snackbar.error(t('files.folders.alreadyExists', { path }))
    return
  }
  try {
    await FileStorageService.createVirtualDirectory(path)
    await loadDirectories()
    snackbar.info(t('files.folders.created', { path }))
  } catch (error) {
    console.error('Failed to create folder:', error)
    snackbar.error(t('files.folders.createFailed'))
  }
}

const renameCurrentFolder = async () => {
  const from = currentFolder.value
  const name = askFolderName(t('files.folders.promptRename', { folder: from }), folderName(from))
  if (!name || name === folderName(from)) return
  const to = joinFolder(parentFolder(from), name)
  try {
    const result = await FileStorageService.renameVirtualDirectory(from, to)
    currentFolder.value = to
    await loadFiles()
    snackbar.info(t('files.folders.renamed', { path: to, n: result.movedFiles }, result.movedFiles))
  } catch (error: any) {
    console.error('Failed to rename folder:', error)
    snackbar.error(error?.response?.status === 409 ? t('files.folders.alreadyExists', { path: to }) : t('files.folders.renameFailed'))
  }
}

const deleteCurrentFolder = async () => {
  const folder = currentFolder.value
  const fileCount = files.value.filter((file) => isInFolder(folderOf(file), folder)).length
  if (fileCount > 0) {
    snackbar.error(t('files.folders.notEmpty', { folder, n: fileCount }, fileCount))
    return
  }
  if (!confirm(t('files.folders.confirmDelete', { folder }))) return

  const marker = directories.value.find((d) => d.path === folder)
  try {
    if (marker) {
      await FileStorageService.deleteVirtualDirectory(marker.markerId)
    }
    openFolder(parentFolder(folder))
    await loadDirectories()
    snackbar.info(t('files.folders.deleted', { folder }))
  } catch (error) {
    console.error('Failed to delete folder:', error)
    snackbar.error(t('files.folders.deleteFailed'))
  }
}

const openMoveDialog = () => {
  moveTarget.value = currentFolder.value || null
  moveDialog.value = true
}

const moveSelectedFiles = async () => {
  const ids = [...selectedIds.value]
  if (ids.length === 0 || moving.value) return

  const target = (moveTarget.value ?? '').trim().replace(/^\/+|\/+$/g, '')
  const invalid = target ? target.split('/').map(validateFolderName).find((e) => e) : null
  if (invalid) {
    snackbar.error(invalid)
    return
  }

  moving.value = true
  try {
    const result = await FileStorageService.moveFiles(ids, target)
    moveDialog.value = false
    selectedIds.value = []
    await loadFiles()
    const destination = target || t('files.folders.allFiles')
    if (result.failedCount > 0) {
      snackbar.error(t('files.move.movedWithFailures', { n: result.successCount, destination, failed: result.failedCount }))
    } else {
      snackbar.info(t('files.move.moved', { n: result.successCount, destination }, result.successCount))
    }
  } catch (error) {
    console.error('Failed to move files:', error)
    snackbar.error(t('files.move.failed'))
  } finally {
    moving.value = false
  }
}

const viewFile = (file: FileMetadata) => {
  selectedFile.value = file
  detailsDialog.value = true
}

const deleteFile = async (file: FileMetadata) => {
  if (!confirm(t('files.confirmDelete', { name: file.metadata?._originalFileName || file.fileName }))) {
    return
  }

  try {
    await FileStorageService.deleteFile(file.fileStorageId)
    snackbar.info(t('files.deleted'))
    await loadFiles()
  } catch (error) {
    console.error('Failed to delete file:', error)
    snackbar.error(t('files.deleteFailed'))
  }
}

const BULK_DELETE_CONCURRENCY = 4

const deleteFilesInBulk = async (ids: string[]) => {
  if (ids.length === 0) return

  bulkDeleting.value = true
  bulkProgress.value = { done: 0, total: ids.length }
  const failed: string[] = []
  const queue = [...ids]

  const worker = async () => {
    while (queue.length > 0) {
      const id = queue.shift()!
      try {
        await FileStorageService.deleteFile(id)
      } catch (error) {
        console.error(`Failed to delete file ${id}:`, error)
        failed.push(id)
      } finally {
        bulkProgress.value.done++
      }
    }
  }

  try {
    await Promise.all(
      Array.from({ length: Math.min(BULK_DELETE_CONCURRENCY, ids.length) }, worker)
    )
  } finally {
    bulkDeleting.value = false
    bulkMode.value = null
  }

  const deleted = ids.length - failed.length
  if (failed.length === 0) {
    snackbar.info(t('files.bulk.deleted', { n: deleted }, deleted))
  } else {
    snackbar.error(t('files.bulk.deletedWithFailures', { n: deleted, failed: failed.length }))
  }

  // Keep only the failed ones selected so they can be retried
  selectedIds.value = failed
  await loadFiles()
}

const deleteSelectedFiles = async () => {
  const ids = [...selectedIds.value]
  if (ids.length === 0) return
  if (!confirm(t('files.bulk.confirmSelected', { n: ids.length }, ids.length))) {
    return
  }
  bulkMode.value = 'selected'
  await deleteFilesInBulk(ids)
}

const deleteAllShownFiles = async () => {
  const ids = filteredFiles.value.map((f) => f.fileStorageId)
  if (ids.length === 0) return
  // With a search or filters only what is shown is deleted, and the question says what that is
  const matching = [searchQuery.value, ...FILE_FILTER_KEYS.flatMap((key) => filters[key] as string[])]
    .filter(Boolean)
    .join(', ')
  const question = matching
    ? t('files.bulk.confirmMatching', { n: ids.length, query: matching })
    : currentFolder.value
      ? t('files.bulk.confirmFolder', { n: ids.length, folder: currentFolder.value })
      : t('files.bulk.confirmAll', { n: ids.length })
  if (!confirm(question)) {
    return
  }
  bulkMode.value = 'all'
  await deleteFilesInBulk(ids)
}

const downloadingFiles = ref<Set<string>>(new Set())

const downloadFile = async (file: FileMetadata) => {
  if (downloadingFiles.value.has(file.fileStorageId)) {
    return
  }

  downloadingFiles.value.add(file.fileStorageId)
  try {
    await FileStorageService.downloadFile(
      file.fileStorageId,
      file.metadata?._originalFileName || file.fileName
    )
  } catch (error) {
    console.error('Failed to download file:', error)
    snackbar.error(t('files.downloadFailed'))
  } finally {
    downloadingFiles.value.delete(file.fileStorageId)
  }
}

const analyzeFile = async (file: FileMetadata) => {
  if (analyzingFiles.value.has(file.fileStorageId)) {
    return
  }

  analyzingFiles.value.add(file.fileStorageId)

  try {
    const result = await FileStorageService.analyzeFile(file.fileStorageId)
    snackbar.info(t('files.analysisComplete', { n: result.thumbnailCount }, result.thumbnailCount))

    await loadFiles()
  } catch (error) {
    console.error('Failed to analyze file:', error)
    snackbar.error(t('files.analyzeFailed'))
  } finally {
    analyzingFiles.value.delete(file.fileStorageId)
  }
}

const handleDragOver = (e: DragEvent) => {
  e.preventDefault()
}

const handleDragEnter = (e: DragEvent) => {
  e.preventDefault()
  dragDepth.value++
  if (dragDepth.value === 1) {
    isDragging.value = true
  }
}

const handleDragLeave = (e: DragEvent) => {
  e.preventDefault()
  dragDepth.value--
  if (dragDepth.value === 0) {
    isDragging.value = false
  }
}

const handleDrop = async (e: DragEvent) => {
  e.preventDefault()
  dragDepth.value = 0
  isDragging.value = false
  const droppedFiles = Array.from(e.dataTransfer?.files || [])
  await uploadFiles(droppedFiles)
}

const handleFileSelect = async (e: Event) => {
  const target = e.target as HTMLInputElement
  const selectedFiles = Array.from(target.files || [])
  await uploadFiles(selectedFiles)

  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

const uploadFiles = async (filesToUpload: File[]) => {
  if (filesToUpload.length === 0) return

  uploading.value = true
  uploadProgress.value = filesToUpload.map((f) => ({
    fileName: f.name,
    percent: 0
  }))

  for (let i = 0; i < filesToUpload.length; i++) {
    const file = filesToUpload[i]
    try {
      // Upload to the file upload endpoint using service
      const uploaded = await FileStorageService.uploadFile(file)
      if (currentFolder.value && uploaded?.fileStorageId) {
        await FileStorageService.moveFiles([uploaded.fileStorageId], currentFolder.value)
      }

      uploadProgress.value[i].percent = 100
      snackbar.info(t('files.upload.uploaded', { name: file.name }))
    } catch (error) {
      console.error(`Failed to upload ${file.name}:`, error)
      uploadProgress.value[i].error = t('files.upload.failedShort')
      uploadProgress.value[i].percent = 100
      snackbar.error(t('files.upload.failed', { name: file.name }))
    }
  }

  uploading.value = false

  // Reload files after upload
  setTimeout(() => {
    uploadProgress.value = []
    loadFiles()
  }, 2000)
}

const openQueueDialog = (file: FileMetadata) => {
  selectedFileForQueue.value = file
  queueDialog.value = true
}
</script>

<style scoped>
.file-filter {
  min-width: 170px;
  max-width: 260px;
}

.current-folder {
  user-select: text;
  cursor: text;
}

.files-table {
  background-color: transparent;
}

.filament-color-dot {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(var(--v-border-color), 0.6);
}

.upload-drop-zone {
  transition: all 0.3s ease;
  border: 2px dashed transparent;
}

.upload-drop-zone.drag-over {
  border-color: rgb(var(--v-theme-primary));
  background-color: rgba(var(--v-theme-primary), 0.05);
  transform: scale(1.01);
}
</style>
