<!--
  ExcelViewer — Excel 表格预览子组件
  负责: 工作表切换 + 表格渲染(合并单元格) + 分页 + 格式切换
-->
<template>
  <div
    class="file-container excel-container"
    :aria-busy="sheetLoading"
  >
    <!-- 工具栏 -->
    <div class="file-toolbar">
      <div class="flex justify-between items-center">
        <div class="flex gap-2 items-center">
          <ElTabs
            v-if="sheets.length > 1"
            class="excel-sheet-tabs"
            :model-value="activeSheet"
            @update:model-value="selectSheet"
            type="card"
            size="small"
          >
            <ElTabPane
              v-for="sheet in sheets"
              :key="sheet.name"
              :name="sheet.name"
              :label="sheet.name"
            />
          </ElTabs>
          <span
            v-else
            class="text-sm text-gray-600"
          >
            工作表: {{ activeSheet }}
          </span>
        </div>

        <div class="flex gap-2 items-center">
          <ElButton
            size="small"
            @click="showExcelFormat = !showExcelFormat"
          >
            <template #icon><C_Icon name="ic:outline-format-paint" /></template>
            {{ showExcelFormat ? '紧凑视图' : '完整格式' }}
          </ElButton>
        </div>
      </div>
    </div>

    <div class="excel-viewer">
      <!-- 信息面板 -->
      <div
        v-if="currentData.length > 0"
        class="excel-info"
      >
        <ElText
          type="info"
          class="text-sm"
        >
          当前工作表: {{ activeSheet }} | 总行数: {{ currentData.length }} |
          总列数: {{ currentColumns.length }} | 当前页:
          {{ currentExcelPage }}/{{ totalExcelPages }}
        </ElText>
        <div
          v-if="totalColumnPages > 1"
          class="excel-column-pagination"
          role="group"
          aria-label="工作表列分页"
        >
          <ElText type="info">
            列 {{ getColumnLetter(columnStart) }}–{{
              getColumnLetter(columnEnd - 1)
            }}
          </ElText>
          <ElPagination
            v-model:current-page="currentColumnPage"
            :page-count="totalColumnPages"
            :pager-count="5"
            layout="prev, pager, next"
            size="small"
          />
        </div>
      </div>

      <!-- 表格 -->
      <div class="excel-table-container">
        <div
          ref="tableWrapper"
          class="excel-table-wrapper"
          :class="{ 'simple-mode': !showExcelFormat }"
        >
          <table
            v-if="currentData.length > 0"
            class="excel-table"
          >
            <thead>
              <tr>
                <th class="row-number">行号</th>
                <th
                  v-for="(col, index) in visibleColumns"
                  :key="col.key"
                  class="excel-header"
                  :style="{ minWidth: col.width + 'px' }"
                >
                  <div class="header-content">
                    <span class="column-letter">{{
                      getColumnLetter(columnStart + index)
                    }}</span>
                    <span class="column-title">{{ col.title }}</span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, rowIndex) in paginatedData"
                :key="rowIndex"
                class="excel-row"
              >
                <td class="row-number">
                  {{ (currentExcelPage - 1) * pageSize + rowIndex + 1 }}
                </td>
                <template
                  v-for="(cell, columnIndex) in row"
                  :key="visibleColumns[columnIndex].key"
                >
                  <td
                    v-if="!cell?.hidden"
                    class="excel-cell"
                    :class="[
                      getCellClass(cell?.value),
                      cell?.merged ? 'merged-cell' : '',
                      !showExcelFormat ? 'compact-cell' : '',
                    ]"
                    :rowspan="cell?.rowspan || 1"
                    :colspan="cell?.colspan || 1"
                    :title="cell?.displayValue ?? formatCellValue(cell?.value)"
                  >
                    {{ cell?.displayValue ?? formatCellValue(cell?.value) }}
                  </td>
                </template>
              </tr>
            </tbody>
          </table>

          <div
            v-else-if="sheetLoading"
            class="excel-empty"
            role="status"
          >
            <div
              v-loading="true"
              class="excel-sheet-loading"
              element-loading-text="正在加载工作表…"
              aria-label="正在加载工作表"
            />
          </div>

          <div
            v-else
            class="excel-empty"
          >
            <ElEmpty :description="sheetError || '该工作表没有数据或解析失败'">
              <ElButton
                size="small"
                @click="$emit('reload')"
              >
                重新解析
              </ElButton>
            </ElEmpty>
          </div>
        </div>

        <!-- 分页 -->
        <div
          v-if="showRowPagination"
          class="excel-pagination"
        >
          <ElPagination
            v-model:current-page="currentExcelPage"
            :page-count="totalExcelPages"
            :page-size="pageSize"
            layout="prev, pager, next, sizes"
            :page-sizes="PAGE_SIZE_OPTIONS"
            @update:page-size="handlePageSizeChange"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref, shallowRef, computed, watch, toRaw, onScopeDispose } from 'vue'
  import {
    ElButton,
    ElTabs,
    ElTabPane,
    ElText,
    ElEmpty,
    ElLoadingDirective as vLoading,
    ElPagination,
  } from 'element-plus'
  import { C_Icon } from '../../../C_Icon'
  import {
    getColumnLetter,
    formatCellValue,
    getCellClass,
    PAGE_SIZE_OPTIONS,
  } from '../../data'
  import { getExcelMergeAnchors } from '../../excelMergeAnchors'
  import type { ExcelRow, ExcelColumn } from '../../types'
  import type {
    ExcelMergeAnchor,
    ExcelProjection,
    InteractiveExcelSheet,
  } from '../../excelWorkerProtocol'

  const props = defineProps<{
    sheets: InteractiveExcelSheet[]
  }>()

  defineEmits<{
    reload: []
  }>()

  // 包含表头和行号，一次渲染的开销与整张表的解析预算独立。
  const MAX_RENDERED_CELLS = 3000
  const DEFAULT_PAGE_SIZE = 50

  /* ==================== 内部状态 ==================== */
  const activeSheet = ref(props.sheets[0]?.name ?? '')
  function selectSheet(value: string | number) {
    if (typeof value === 'string') activeSheet.value = value
  }
  const sheetError = ref('')
  const sheetLoading = ref(false)
  const showExcelFormat = ref(false)
  const currentExcelPage = ref(1)
  const currentColumnPage = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)
  const tableWrapper = ref<HTMLElement>()

  /* ==================== 当前工作表数据 ==================== */
  const currentData = shallowRef<ExcelRow[]>([])
  const currentColumns = shallowRef<ExcelColumn[]>([])
  const mergeAnchors = shallowRef<ExcelMergeAnchor[]>([])
  let pendingLoad: AbortController | undefined
  let lastLoaded:
    | {
        sheet: InteractiveExcelSheet
        result: ExcelProjection
      }
    | undefined

  /* ==================== 计算属性 ==================== */
  const totalExcelPages = computed(() =>
    Math.ceil(currentData.value.length / pageSize.value)
  )
  const showRowPagination = computed(
    () =>
      totalExcelPages.value > 1 ||
      (pageSize.value !== DEFAULT_PAGE_SIZE &&
        currentData.value.length > PAGE_SIZE_OPTIONS[0])
  )

  const columnsPerPage = computed(() => {
    const rows = Math.min(pageSize.value, currentData.value.length)
    return Math.max(1, Math.floor(MAX_RENDERED_CELLS / (rows + 1)) - 1)
  })
  const totalColumnPages = computed(() =>
    Math.ceil(currentColumns.value.length / columnsPerPage.value)
  )
  const columnStart = computed(
    () => (currentColumnPage.value - 1) * columnsPerPage.value
  )
  const columnEnd = computed(() =>
    Math.min(
      columnStart.value + columnsPerPage.value,
      currentColumns.value.length
    )
  )
  const visibleColumns = computed(() =>
    currentColumns.value.slice(columnStart.value, columnEnd.value)
  )
  const paginatedData = computed(() => {
    const startRow = (currentExcelPage.value - 1) * pageSize.value
    const endRow = Math.min(startRow + pageSize.value, currentData.value.length)
    const startColumn = columnStart.value
    const endColumn = columnEnd.value
    const rows = currentData.value
      .slice(startRow, endRow)
      .map(row => visibleColumns.value.map(({ key }) => row[key]))

    // 合并单元格跨页时，在当前页左上交点保留内容，只裁剪跨度。
    for (const { rowIndex, columnIndex } of mergeAnchors.value) {
      if (rowIndex >= endRow || columnIndex >= endColumn) continue
      const { key } = currentColumns.value[columnIndex]
      const cell = currentData.value[rowIndex][key]
      const mergeEndRow = rowIndex + (cell.rowspan ?? 1)
      const mergeEndColumn = columnIndex + (cell.colspan ?? 1)
      if (mergeEndRow <= startRow || mergeEndColumn <= startColumn) continue
      const row = Math.max(rowIndex, startRow)
      const column = Math.max(columnIndex, startColumn)
      rows[row - startRow][column - startColumn] = {
        ...cell,
        hidden: false,
        rowspan: Math.min(mergeEndRow, endRow) - row,
        colspan: Math.min(mergeEndColumn, endColumn) - column,
      }
    }
    return rows
  })

  /* ==================== 方法 ==================== */
  const handlePageSizeChange = (newPageSize: number) => {
    const firstVisibleColumn = columnStart.value
    pageSize.value = newPageSize
    currentExcelPage.value = 1
    currentColumnPage.value =
      Math.floor(firstVisibleColumn / columnsPerPage.value) + 1
  }

  function displayProjection(
    sheet: InteractiveExcelSheet,
    result: ExcelProjection
  ) {
    // 只缓存最近一张按需投影，浏览多张大表不会累积完整数据。
    if (sheet !== result) lastLoaded = { sheet, result }
    currentData.value = toRaw(result.data)
    currentColumns.value = toRaw(result.columns)
    mergeAnchors.value =
      result.mergeAnchors ?? getExcelMergeAnchors(result, sheet.merges)
  }

  function reportSheetError(error: unknown) {
    sheetError.value = error instanceof Error ? error.message : '工作表解析失败'
  }

  async function displayBackgroundSheet(
    sheet: InteractiveExcelSheet,
    load: NonNullable<InteractiveExcelSheet['loadInBackground']>
  ) {
    const request = (pendingLoad = new AbortController())
    sheetLoading.value = true
    try {
      const result = await load(request.signal)
      if (!request.signal.aborted) displayProjection(sheet, result)
    } catch (error) {
      if (!request.signal.aborted) reportSheetError(error)
    } finally {
      if (pendingLoad === request) {
        pendingLoad = undefined
        sheetLoading.value = false
      }
    }
  }

  function syncSheetData(sheetName: string) {
    pendingLoad?.abort()
    pendingLoad = undefined
    sheetLoading.value = false
    sheetError.value = ''
    currentData.value = []
    currentColumns.value = []
    mergeAnchors.value = []
    currentExcelPage.value = 1
    currentColumnPage.value = 1
    const sheet = props.sheets.find(s => s.name === sheetName)
    if (!sheet) return
    try {
      const { loadInBackground, load, data } = sheet
      if (lastLoaded?.sheet === sheet)
        displayProjection(sheet, lastLoaded.result)
      else if (data.length === 0 && loadInBackground)
        void displayBackgroundSheet(sheet, loadInBackground)
      else displayProjection(sheet, data.length > 0 || !load ? sheet : load())
    } catch (error) {
      reportSheetError(error)
    }
  }

  /* ==================== 监听器 ==================== */
  watch(
    () => props.sheets,
    sheets => {
      lastLoaded = undefined
      activeSheet.value = sheets[0]?.name ?? ''
    },
    { flush: 'sync' }
  )
  watch(
    [() => props.sheets, activeSheet],
    ([, sheetName]) => syncSheetData(sheetName),
    { immediate: true }
  )
  watch(
    [() => props.sheets, activeSheet, columnStart],
    () => {
      if (tableWrapper.value) tableWrapper.value.scrollLeft = 0
    },
    { flush: 'post' }
  )
  onScopeDispose(() => pendingLoad?.abort())
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
