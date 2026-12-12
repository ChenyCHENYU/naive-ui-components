<!--
 * @Description: C_Table 超级表格组件（薄 UI 壳）
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 *
 *   使用侧 API：
 *   <C_Table :columns="cols" :data="data" :loading="loading" :config="tableConfig" />
 *
 *   config 收拢了所有功能配置：edit / selection / expand / pagination / dynamicRows / toolbar / display
 *   列处理 → composables/useTableColumns.ts
 *   配置解析 → composables/useTableConfig.ts
 *   编辑/展开/动态行 → composables/useTableManager.ts
 -->

<template>
  <div
    ref="tableWrapperRef"
    class="c-table-wrapper"
    :class="[
      wrapperClass,
      { 'c-table-wrapper--flex': flexHeight },
      resolved.density && `c-table-wrapper--${resolved.density}`,
    ]"
    :aria-busy="normalizedLoading"
    :style="{
      ...componentTheme,
      '--c-table-native-width':
        nativeLayout.width === undefined ? '100%' : `${nativeLayout.width}px`,
    }"
  >
    <!-- 动态行工具栏 -->
    <component
      v-if="resolved.dynamicRows && tableManager.dynamicRowsState"
      :is="tableManager.dynamicRowsState.renderToolbar(tableWrapperRef)"
    />

    <!-- 表格工具栏 -->
    <div
      v-if="resolved.showToolbar"
      class="table-toolbar"
    >
      <div class="toolbar-left">
        <slot name="toolbar-left" />
        <C_ActionBar
          v-if="resolved.toolbarActions.length"
          :actions="resolved.toolbarActions"
          :config="{
            ...resolved.toolbarActionBarConfig,
          }"
        />
      </div>
      <div class="toolbar-right">
        <slot name="toolbar-right" />
        <C_ActionBar
          v-if="resolved.toolbarRightActions.length"
          :actions="resolved.toolbarRightActions"
          :config="{
            align: 'right',
            ...resolved.toolbarActionBarConfig,
          }"
        />
        <ExportMenu
          v-if="resolved.exportConfig?.scopes?.length"
          :scopes="resolved.exportConfig.scopes"
          :locale="resolved.locale"
          :size="resolved.controlSize"
          :label="t('table.export')"
          :disabled="normalizedLoading || exportTasks.isRunning('export')"
          :allow-selected="resolved.enableSelection"
          :allow-matching="canExportMatching"
          :can-export-selected="canExportSelected"
          @select="runToolbarExport"
        />
        <C_Icon
          v-else-if="resolved.exportConfig && !resolved.exportConfig.scopes"
          name="mdi:download"
          size="18"
          :title="t('table.export')"
          clickable
          class="column-settings-btn"
          @click="runToolbarExport()"
        />
        <C_Icon
          v-if="resolved.enableColumnSettings"
          name="mdi:cog"
          size="18"
          :title="t('table.settings')"
          clickable
          class="column-settings-btn"
          @click="openColumnSettings"
        />
      </div>
    </div>

    <!-- 批量操作栏 -->
    <div
      v-if="resolved.batchActions?.enabled && batchSelectedCount > 0"
      class="batch-actions-bar"
    >
      <span class="batch-info">{{
        t('table.selectedCount', { count: batchSelectedCount })
      }}</span>
      <NSpace :size="8">
        <NButton
          v-for="action in resolved.batchActions.actions || []"
          :key="action.key"
          :type="(action.type as any) || 'default'"
          :size="resolved.controlSize"
          :loading="batchTasks.isRunning(action.key)"
          :disabled="batchTasks.isRunning(action.key)"
          @click="handleBatchAction(action)"
        >
          <template
            v-if="action.icon"
            #icon
          >
            <C_Icon
              :name="action.icon"
              size="14"
            />
          </template>
          {{ action.label }}
        </NButton>
        <NButton
          :size="resolved.controlSize"
          @click="clearBatchSelection"
          >{{ t('table.cancelSelection') }}</NButton
        >
      </NSpace>
    </div>

    <!-- 错误状态 -->
    <div
      v-if="resolved.error?.show"
      class="table-error-state"
    >
      <slot
        name="error"
        :error="resolved.error"
      >
        <div class="error-content">
          <C_Icon
            name="mdi:alert-circle-outline"
            size="48"
          />
          <p class="error-message">{{
            resolved.error.message || t('table.loadFailed')
          }}</p>
          <NButton
            v-if="resolved.error.onRetry"
            type="primary"
            :size="resolved.controlSize"
            @click="resolved.error.onRetry"
          >
            {{ t('common.retry') }}
          </NButton>
        </div>
      </slot>
    </div>

    <p
      v-if="rowDragRequested"
      class="table-row-drag-hint"
      role="status"
      >{{ rowDragBlockedBySort ? t('table.clearSortToDrag') : '' }}</p
    >

    <!-- 表格主体 -->
    <NDataTable
      v-if="!resolved.error?.show"
      :key="nativeTableVersion"
      ref="tableRef"
      v-bind="{
        ...computedTableProps,
        ...$attrs,
        tableLayout: ($attrs.tableLayout ??
          $attrs['table-layout'] ??
          computedTableProps.tableLayout) as DataTableProps['tableLayout'],
        themeOverrides: nativeThemeOverrides,
        onUnstableColumnResize: onNativeColumnResize,
      }"
      :flex-height="flexHeight"
      :columns="nativeLayout.columns"
      :data="viewport.tableData.value"
      :pagination="viewport.nativePagination.value"
      :remote="viewport.tableRemote.value"
      @update:sorter="viewport.handleSorterChange"
      @update:filters="viewport.handleFilterChange"
      @update:page-size="viewport.handleNativePageSizeChange"
      @update:page="viewport.handleNativePageChange"
      :loading="normalizedLoading"
      :row-key="resolvedRowKey"
      :row-props="getRowProps"
      :expanded-row-keys="tableManager.expandedKeys.value"
      :checked-row-keys="crossPageCheckedKeys ?? tableManager.checkedKeys.value"
      @update:expanded-row-keys="tableManager.expandState?.handleExpandChange"
      @update:checked-row-keys="handleCheckedKeysChange"
      :scroll-x="nativeLayout.width ?? computedScrollX"
      :virtual-scroll="resolved.virtualScroll"
      :virtual-scroll-x="props.virtualScrollX"
      :min-row-height="
        resolved.virtualScroll ? resolved.virtualItemHeight : undefined
      "
      :max-height="
        resolved.virtualScroll ? resolved.virtualMaxHeight : resolved.maxHeight
      "
      :summary="summaryFn"
      :summary-placement="resolved.summaryPosition"
      :children-key="
        resolved.treeEnabled ? resolved.treeChildrenKey : undefined
      "
      :indent="resolved.treeEnabled ? resolved.treeIndent : undefined"
      :default-expand-all="
        resolved.treeEnabled ? resolved.treeDefaultExpandAll : undefined
      "
      style="width: 100%"
    >
      <template #loading>
        <slot name="loading"><C_Loading :label="t('table.loading')" /></slot>
      </template>
      <template
        v-if="$slots.empty"
        #empty
      >
        <slot name="empty" />
      </template>
    </NDataTable>

    <!-- 分页 -->
    <NPagination
      v-if="viewport.managedPagination.value"
      v-bind="viewport.managedPagination.value"
      class="pagination-wrapper"
    />

    <!-- 编辑弹窗 -->
    <NModal
      v-if="resolved.editMode === 'modal' || resolved.editMode === 'both'"
      v-model:show="modalVisible"
      :title="resolved.modalTitle"
      :aria-label="resolved.modalTitle"
      :style="{ ...componentTheme, ...modalStyles.shell }"
      :header-style="modalStyles.header"
      :content-style="modalStyles.content"
      :footer-style="modalStyles.footer"
      footer-class="c-table-edit-modal__footer"
      preset="card"
      :mask-closable="false"
      :close-on-esc="false"
      class="c-table-edit-modal"
      :closable="false"
    >
      <C_Form
        v-if="modalVisible && formOptions.length"
        ref="editFormRef"
        :key="formKey"
        v-model="localEditingData"
        :options="formOptions"
        :renderers="formRenderers"
        :config="{
          layout: 'grid',
          density: resolved.density,
          grid: {
            cols: 2,
            minItemWidth: 240,
            ...(resolved.density ? {} : { xGap: 16, yGap: 16 }),
          },
          showActions: false,
        }"
      />
      <template #footer>
        <NSpace justify="end">
          <NButton
            :size="resolved.density ? resolved.controlSize : 'medium'"
            :disabled="modalSubmitLoading"
            @click="handleModalCancel"
            >{{ t('common.cancel') }}</NButton
          >
          <NButton
            type="primary"
            :size="resolved.density ? resolved.controlSize : 'medium'"
            :disabled="!editFormRef || modalSubmitLoading"
            :loading="modalSubmitLoading"
            @click="handleModalSave"
          >
            {{ t('common.save') }}
          </NButton>
        </NSpace>
      </template>
    </NModal>

    <!-- 动态行确认删除弹窗 -->
    <component
      v-if="resolved.dynamicRows && tableManager.dynamicRowsState"
      :is="tableManager.dynamicRowsState.renderConfirmModal()"
    />

    <!-- 列设置抽屉 -->
    <ColumnSettingsDrawer
      v-if="settingsOpened"
      v-model:show="showSettingsPanel"
      :title="t('table.columnSettings')"
      :theme="componentTheme"
      :columns="reactiveColumns"
      @change="onColumnSettingsChange"
      @reset="resetColumnSettings"
    />
  </div>
</template>

<script setup lang="ts" generic="T extends object = DataRecord, C = unknown">
  import {
    h,
    ref,
    computed,
    defineAsyncComponent,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
    toRaw,
    useAttrs,
  } from 'vue'
  import { useTableWidth } from './composables/useTableWidth'
  import { isColumnWidthStale } from './composables/columnLayout'
  import {
    nativeColumnLayout,
    nativeSummary,
    type NativeColumnLayout,
  } from './composables/nativeColumnLayout'
  import type { SortableEvent } from 'sortablejs'
  import type Sortable from 'sortablejs'
  import {
    type DataTableRowKey,
    type DataTableInst,
    type DataTableProps,
    NDataTable,
    NPagination,
    NModal,
    NSpace,
    NButton,
  } from 'naive-ui'
  import type {
    BuiltInTableColumn,
    TableColumn,
    TableEmits,
    TableInstance,
    TableRuntimeProps,
    DataRecord,
    MaybeRefLike,
  } from './types'
  import {
    resolveConfig,
    createEditModeChecker,
    type TableConfig,
  } from './composables/useTableConfig'
  import {
    useTableManager,
    type InternalTableEvent,
  } from './composables/useTableManager'
  import { useTableViewport } from './composables/useTableViewport'
  import { useTableActions } from './composables/useTableActions'
  import { useTableColumns } from './composables/useTableColumns'
  import {
    useTableGlobalConfig,
    mergeGlobalConfig,
  } from './composables/useTableGlobalConfig'
  import { useRowDrag } from './composables/useRowDrag'
  import { withRowActivation } from './composables/rowActivation'
  import {
    normalizeSelectionLimit,
    useCrossPageSelection,
  } from './composables/useCrossPageSelection'
  import {
    exportTableData,
    getExportColumns,
    type ExportConfig,
  } from './composables/useTableExport'
  import type { TableExportScope } from './exportTypes'
  import { generateFormOptions, generateFormRenderers } from './data'
  import C_Icon from '../C_Icon/index.vue'
  import C_ActionBar from '../C_ActionBar/index.vue'
  import { useActionTask } from '../../composables/useActionTask'
  import { resolveFormModalStyles } from '../shared/formModal'
  import { cloneData, isDataEqual } from '../../utils/data'
  import {
    useComponentFeedback,
    useComponentLocale,
  } from '../../component-config'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { C_Loading } from '../C_Loading'
  import {
    collectTreeBranchKeys,
    flattenTableColumns,
    validateTableRowKeys,
    getTableRowDragKey,
  } from './helpers'

  defineOptions({ name: 'C_Table', inheritAttrs: false })
  const componentTheme = useComponentTheme()
  // 密度只定义 small 几何；实例显式 themeOverrides 保持更高优先级。
  const compactTableTheme: DataTableProps['themeOverrides'] = {
    tdPaddingSmall: '2px 8px',
    thPaddingSmall: '4px 8px',
  }

  const C_Form = defineAsyncComponent(() =>
    import('../C_Form').then(module => module.C_Form)
  )
  const ExportMenu = defineAsyncComponent(
    () => import('./components/ExportMenu.vue')
  )
  const ColumnSettingsDrawer = defineAsyncComponent(
    () => import('./components/ColumnSettings/ColumnSettingsDrawer.vue')
  )

  /* ================= Props（极简 API） ================= */

  const props = withDefaults(defineProps<TableRuntimeProps<T, C>>(), {
    config: () => ({}),
    rowNumber: true,
    pagination: undefined,
    remote: undefined,
  })

  const publicEmit = defineEmits<TableEmits<T, C>>()

  // 内部状态引擎使用规范化记录；公开事件始终保留 props 推导的业务模型。
  const emit = publicEmit as unknown as (...event: InternalTableEvent) => void
  const tableRef = ref<DataTableInst | null>(null)
  const tableWrapperRef = ref<HTMLElement>()
  const attrs = useAttrs()
  const nativeTableVersion = ref(0)

  /* ================= CRUD 桥接 ================= */

  /** 事件桥接只适配实际拥有的业务入口，不泄漏内部可变参数签名。 */
  // eslint-disable-next-line complexity -- Keep the five typed CRUD ownership paths in one discriminated event dispatch.
  const bridgedEmit = (...event: InternalTableEvent): unknown => {
    emit(...event)
    const { crud } = props
    if (!crud) return
    switch (event[0]) {
      case 'save':
        return crud.save?.(event[1] as unknown as T, event[2], event[3])
      case 'cancel':
        return crud.handleCancel?.()
      case 'pagination-change':
        return crud.handlePaginationChange?.(event[1], event[2])
      case 'row-delete':
        return crud.handleRowDelete?.(event[1] as unknown as T, event[2])
      case 'view-detail':
        return crud.detail?.show(event[1] as unknown as T)
    }
  }

  /* ================= 有效值（全局 → crud → props 覆盖） ================= */

  const globalConfig = useTableGlobalConfig()
  const resolvedRowKey = (row: DataRecord): DataTableRowKey => {
    const key = props.rowKey ?? 'id'
    return typeof key === 'function'
      ? (key as (record: DataRecord) => DataTableRowKey)(row)
      : (row[key] as DataTableRowKey)
  }

  /** 合并 crud 返回的 actions/pagination 到用户 config，并叠加全局配置 */
  const effectiveConfig = computed<TableConfig>(() => {
    let cfg: TableConfig = (props.config as TableConfig | undefined) || {}
    if (props.crud) {
      const fromCrud: Partial<TableConfig> = {}
      if (props.crud.actions) {
        // Internal config uses DataRecord; the public CRUD binding retains T.
        const actions = props.crud.actions.value as unknown as NonNullable<
          TableConfig['actions']
        >
        // CRUD 的 edit 函数是持久化适配器；确认保存由 bridgedEmit -> crud.save 负责。
        // 有独立 save 时，铅笔只进入内置编辑器；显式 config.actions.edit 仍覆盖此默认桥接。
        fromCrud.actions = {
          ...actions,
          ...(props.crud.save && typeof actions.edit === 'function'
            ? { edit: undefined }
            : {}),
        }
      }
      if (props.crud.pagination)
        fromCrud.pagination = props.crud.pagination.value ?? undefined
      cfg = { ...fromCrud, ...cfg }
    }
    return mergeGlobalConfig(cfg, globalConfig)
  })

  const effectiveColumns = computed<TableColumn[]>(
    () =>
      (props.columns ??
        props.crud?.columns.value ??
        []) as unknown as TableColumn[]
  )

  /* ================= 配置解析 ================= */

  const resolved = computed(() => {
    const config = effectiveConfig.value
    const selection =
      config.selection === undefined
        ? flattenTableColumns(effectiveColumns.value).some(
            column => column.type === 'selection'
          )
        : config.selection
    return resolveConfig({ ...config, selection })
  })
  const selectionColumns = computed(() =>
    flattenTableColumns(effectiveColumns.value, true).filter(
      (column): column is BuiltInTableColumn => column.type === 'selection'
    )
  )
  const isRowSelectable = computed(() => {
    const { enableSelection, rowCheckable } = resolved.value
    const columnRules = selectionColumns.value.map(column => column.disabled)
    return (row: DataRecord) =>
      enableSelection &&
      (rowCheckable?.(row) ?? true) &&
      !columnRules.some(disabled => disabled?.(row))
  })
  const nativeThemeOverrides = computed<DataTableProps['themeOverrides']>(
    () => {
      const overrides = (attrs.themeOverrides ??
        attrs['theme-overrides']) as DataTableProps['themeOverrides']
      if (
        resolved.value.density !== 'compact' ||
        (attrs.size ?? resolved.value.size) !== 'small'
      )
        return overrides
      return { ...compactTableTheme, ...overrides }
    }
  )
  const modalStyles = computed(() =>
    resolveFormModalStyles(resolved.value.modalWidth, resolved.value.density)
  )
  const feedback = useComponentFeedback(() => resolved.value.feedback)
  const { t } = useComponentLocale(() => resolved.value.locale)
  const editModeChecker = computed(() => createEditModeChecker(resolved.value))

  /* ================= 数据规范化（兼容跨实例 Ref） ================= */

  const unwrapRef = <T,>(val: MaybeRefLike<T> | undefined): T | undefined =>
    val && typeof val === 'object' && 'value' in val ? val.value : (val as T)

  const normalizedData = computed<DataRecord[]>(
    () =>
      (unwrapRef(props.data) ??
        props.crud?.data.value ??
        []) as unknown as DataRecord[]
  )

  const normalizedLoading = computed<boolean>(
    () => unwrapRef(props.loading) ?? props.crud?.loading.value ?? false
  )

  const treeDefaultKeys = computed(() =>
    resolved.value.treeEnabled && resolved.value.treeDefaultExpandAll
      ? collectTreeBranchKeys(
          normalizedData.value,
          resolved.value.treeChildrenKey,
          resolvedRowKey
        )
      : []
  )
  const managerConfig = computed(() => ({
    ...resolved.value,
    rowCheckable: isRowSelectable.value,
    defaultExpandedKeys: [
      ...new Set([
        ...(resolved.value.defaultExpandedKeys ?? []),
        ...treeDefaultKeys.value,
      ]),
    ],
  }))

  const rowKeyValidationEnabled = computed(
    () => effectiveConfig.value.validateRowKeys !== false
  )
  const rowKeyValidationChildrenKey = computed(() =>
    resolved.value.treeEnabled ? resolved.value.treeChildrenKey : undefined
  )
  let lastRowKeyIssueSignature = ''
  watch(
    () =>
      rowKeyValidationEnabled.value
        ? validateTableRowKeys(
            normalizedData.value,
            resolvedRowKey,
            rowKeyValidationChildrenKey.value
          )
        : [],
    issues => {
      if (issues.length === 0) {
        lastRowKeyIssueSignature = ''
        return
      }
      const signature = JSON.stringify(
        issues.map(({ type, index, firstIndex, key }) => [
          type,
          index,
          firstIndex,
          typeof key,
          String(key),
        ])
      )
      if (signature === lastRowKeyIssueSignature) return
      lastRowKeyIssueSignature = signature
      feedback.warning(t('table.invalidRowKeys', { count: issues.length }))
      emit('row-key-error', issues)
    },
    { immediate: true }
  )

  /* ================= Hooks ================= */

  const tableManager = useTableManager({
    config: managerConfig,
    data: () => normalizedData.value,
    rowKey: resolvedRowKey,
    rowKeyField: () =>
      typeof props.rowKey === 'function' ? undefined : (props.rowKey ?? 'id'),
    emit: bridgedEmit,
    columns: () => effectiveColumns.value,
    renderLoading: () => h(C_Loading, { size: 32, label: t('table.loading') }),
  })

  const initializedTreeKeys = new Set<DataTableRowKey>()
  watch(
    treeDefaultKeys,
    keys => {
      if (!resolved.value.treeEnabled || !resolved.value.treeDefaultExpandAll) {
        initializedTreeKeys.clear()
        return
      }
      const newKeys = keys.filter(key => !initializedTreeKeys.has(key))
      keys.forEach(key => initializedTreeKeys.add(key))
      const expanded = tableManager.expandedKeys.value
      const missing = newKeys.filter(key => !expanded.includes(key))
      if (missing.length) {
        void tableManager.expandState?.handleExpandChange([
          ...expanded,
          ...missing,
        ])
      }
    },
    { immediate: true }
  )

  const tableActions = useTableActions({
    actions: computed(() => effectiveConfig.value.actions || {}),
    config: resolved,
    tableManager,
    rowKey: resolvedRowKey,
    onRowDeleted: (row, index) => emit('row-delete', row, index),
    isDeleteFeedbackHandled: action =>
      props.crud?.actions?.value.delete === action,
    onViewDetail: (data: DataRecord) => bridgedEmit('view-detail', data),
  })

  const showActionsColumn = computed(() => {
    const { actions } = effectiveConfig.value
    return [
      resolved.value.showRowActions,
      resolved.value.editMode === 'inline' &&
        typeof actions?.edit === 'function',
      actions?.delete,
      actions?.detail,
      actions?.inline?.length,
      actions?.custom?.length,
      actions?.render,
    ].some(Boolean)
  })

  const columnFontRevision = ref(0)
  const refreshColumnFonts = () => {
    columnFontRevision.value++
  }
  let columnFontSet: FontFaceSet | undefined
  const columnViewport = useTableWidth(tableWrapperRef, () => [
    tableRef.value,
    resolved.value.error?.show,
  ])
  const columnState = useTableColumns({
    viewportWidth: columnViewport,
    preferenceScope: () => globalConfig.persistPrefix,
    nativeLayout: () =>
      attrs.tableLayout != null || attrs['table-layout'] != null,
    rawColumns: effectiveColumns,
    data: normalizedData,
    onInlineChange: rows => bridgedEmit('update:data', rows),
    fontRevision: columnFontRevision,
    getFont: (header = false) => {
      const root = tableWrapperRef.value
      const target = header
        ? (root?.querySelector('.n-data-table-th') ?? root)
        : root
      return target
        ? getComputedStyle(target).font || '600 13px sans-serif'
        : '600 13px sans-serif'
    },
    config: resolved,
    get columnWidth() {
      return resolved.value.columnWidth
    },
    get columnWidthExplicit() {
      return effectiveConfig.value.display?.columnWidth !== undefined
    },
    get scrollX() {
      return resolved.value.scrollX
    },
    rowKey: resolvedRowKey,
    // Column rendering consumes a non-generic manager view of the same rows.
    tableManager: tableManager as unknown as Parameters<
      typeof useTableColumns
    >[0]['tableManager'],
    actionsRenderer: tableActions.renderActions,
    editModeChecker,
    showActionsColumn,
    rowNumber: computed(() => props.rowNumber),
    getRowNumber: (row, index) =>
      treeRowNumbers.value?.get(resolvedRowKey(row)) ??
      viewport.rowNumberOffset.value + index + 1,
    rowNumberTitle: () => t('table.rowNumber'),
  })

  const {
    showSettingsPanel,
    reactiveColumns,
    computedColumns,
    computedScrollX,
  } = columnState

  const viewport = useTableViewport({
    table: tableRef,
    data: normalizedData,
    columns: reactiveColumns,
    pagination: () => resolved.value.pagination,
    nativePagination: () => props.pagination,
    nativeRemote: () => props.remote,
    emit: bridgedEmit,
  })
  const { displayedRows } = viewport
  const treeRowNumbers = computed(() => {
    if (!resolved.value.treeEnabled) return
    const childrenKey = resolved.value.treeChildrenKey
    const numbers = new Map<DataTableRowKey, string>()
    const visit = (row: DataRecord, number: string) => {
      const key = resolvedRowKey(row)
      if (numbers.has(key)) return
      numbers.set(key, number)
      const children = row[childrenKey]
      if (Array.isArray(children))
        children.forEach((child, index) => {
          if (child && typeof child === 'object')
            visit(child, `${number}.${index + 1}`)
        })
    }
    displayedRows.value.forEach((row, index) =>
      visit(row, String(viewport.rowNumberOffset.value + index + 1))
    )
    return numbers
  })
  /* ================= 行拖拽（可选） ================= */

  const rowDragRequested = computed(
    () =>
      resolved.value.rowDrag !== undefined &&
      resolved.value.rowDrag.enabled !== false &&
      !resolved.value.virtualScroll &&
      props.virtualScrollX !== true
  )
  const rowDragBlockedBySort = viewport.hasLocalSort
  const rowDragEnabled = computed(
    () => rowDragRequested.value && !rowDragBlockedBySort.value
  )
  const draggableRows = computed(() => {
    const rows = displayedRows.value
    const entries = rows.map(
      row => [getTableRowDragKey(row, resolvedRowKey), row] as const
    )
    const identities = new Set(entries.map(([key]) => key))
    if (
      entries.some(([key]) => key === undefined) ||
      identities.size !== rows.length
    )
      return new Map<string, DataRecord>()
    return new Map(entries as [string, DataRecord][])
  })
  const getRowProps = (row: DataRecord, index: number) => {
    const forwarded = attrs.rowProps ?? attrs['row-props']
    const userProps =
      typeof forwarded === 'function' ? forwarded(row, index) : undefined
    const activeKey = props.activeRowKey
    const rowKey = activeKey !== undefined ? resolvedRowKey(row) : undefined
    const rowProps =
      rowKey == null
        ? userProps
        : withRowActivation(userProps, rowKey === activeKey, () =>
            publicEmit('row-activate', row as unknown as T, rowKey)
          )
    if (!rowDragEnabled.value) return rowProps
    const key = getTableRowDragKey(row, resolvedRowKey)
    return {
      ...rowProps,
      'data-c-table-row-key':
        key !== undefined && draggableRows.value.get(key) === row
          ? key
          : undefined,
    }
  }

  let draggedSourceIndexes: (number | undefined)[] | undefined
  const rowDragState = useRowDrag({
    data: displayedRows,
    rowKey: resolvedRowKey,
    // 虚拟列表只呈现窗口片段，禁止用局部 DOM 重排完整数据。
    config: computed(() =>
      rowDragEnabled.value ? resolved.value.rowDrag : undefined
    ),
    onReorder: newPageData => {
      if (!rowDragEnabled.value) return
      const sourceIndexes = new Map(
        normalizedData.value.map((row, index) => [resolvedRowKey(row), index])
      )
      draggedSourceIndexes = displayedRows.value.map(row =>
        sourceIndexes.get(resolvedRowKey(row))
      )
      if (viewport.remote.value) {
        bridgedEmit('update:data', newPageData)
        return
      }

      const newData = [...normalizedData.value]
      draggedSourceIndexes.forEach((sourceIndex, index) => {
        if (sourceIndex !== undefined) newData[sourceIndex] = newPageData[index]
      })
      bridgedEmit('update:data', newData)
    },
    onSort: (row, from, to) => {
      if (!rowDragEnabled.value) return
      const fromIndex = draggedSourceIndexes?.[from] ?? from
      const toIndex = draggedSourceIndexes?.[to] ?? to
      draggedSourceIndexes = undefined
      emit('row-move', row, fromIndex, toIndex)
    },
  })

  /* ================= 跨页多选（可选） ================= */

  const singleSelection = computed(
    () =>
      resolved.value.maxSelection === 1 ||
      selectionColumns.value.some(column => column.multiple === false)
  )
  const crossPageConfig = computed(() => {
    const config = resolved.value.crossPageSelection
    if (!resolved.value.enableSelection || !config) return
    const limit = singleSelection.value
      ? 1
      : normalizeSelectionLimit(resolved.value.maxSelection)
    if (limit === undefined) return config
    const crossPageLimit = normalizeSelectionLimit(config.maxSelection)
    return { ...config, maxSelection: Math.min(limit, crossPageLimit ?? limit) }
  })
  const crossPageState = useCrossPageSelection({
    allData: normalizedData,
    rowKey: resolvedRowKey,
    config: crossPageConfig,
    remote: viewport.remote,
    childrenKey: () =>
      resolved.value.treeEnabled ? resolved.value.treeChildrenKey : undefined,
    rowCheckable: row => isRowSelectable.value(row),
    onSelectionChange: (keys, rows) =>
      emit('selection-change', keys, rows, new Map()),
  })
  const isCrossPageSelectionEnabled = computed(
    () => crossPageConfig.value?.enabled === true
  )

  /** 批量选中数量（用于批量操作栏） */
  const batchSelectedCount = computed(() =>
    isCrossPageSelectionEnabled.value
      ? crossPageState.selectedCount.value
      : (tableManager.checkedKeys?.value?.length ?? 0)
  )
  const batchSelectionKeys = computed(() =>
    isCrossPageSelectionEnabled.value
      ? crossPageState.selectedKeys.value
      : tableManager.checkedKeys.value
  )
  let batchSelectionRevision = 0
  watch(
    [isCrossPageSelectionEnabled, batchSelectionKeys],
    ([crossPage, keys], [previousCrossPage, previous]) => {
      // 刷新数据也会重建当前页的选中数组，键未变时仍属于同一批选择。
      if (
        crossPage === previousCrossPage &&
        Array.isArray(keys) &&
        Array.isArray(previous) &&
        keys.length === previous.length &&
        keys.every((key, index) => key === previous[index])
      )
        return
      batchSelectionRevision++
    },
    { flush: 'sync' }
  )
  const batchTasks = useActionTask<string>()
  type BatchAction = {
    key: string
    onClick: (keys: DataTableRowKey[], rows: DataRecord[]) => unknown
  }

  /** 处理批量操作按钮点击 */
  const handleBatchAction = async (action: BatchAction) => {
    if (batchTasks.isRunning(action.key)) return
    const revision = batchSelectionRevision
    const keys = [...batchSelectionKeys.value]
    const rows = isCrossPageSelectionEnabled.value
      ? crossPageState.getSelectedRows()
      : tableManager.stateManager.selection.getSelected()
    try {
      const result = await batchTasks.run(action.key, () =>
        action.onClick(keys, rows)
      )
      if (
        result.executed &&
        revision === batchSelectionRevision &&
        resolved.value.batchActions?.clearSelectionOnSuccess
      ) {
        clearBatchSelection()
      }
    } catch (error) {
      resolved.value.batchActions?.onError?.(error, action.key)
      emit('batch-action-error', error, action.key)
    }
  }

  /** 清除批量选择 */
  const clearBatchSelection = () => {
    if (isCrossPageSelectionEnabled.value) crossPageState.clearAll()
    else tableManager.stateManager.selection.clear()
  }

  /** 跨页多选时的 checked-row-keys */
  const crossPageCheckedKeys = computed(() =>
    isCrossPageSelectionEnabled.value
      ? crossPageState.getPageCheckedKeys(displayedRows.value)
      : null
  )

  /** 选中行变更统一处理 */
  const handleCheckedKeysChange = (keys: DataTableRowKey[]) => {
    if (isCrossPageSelectionEnabled.value) {
      crossPageState.handlePageSelectionChange(
        keys,
        displayedRows.value,
        singleSelection.value
      )
      return
    }
    tableManager.expandState?.handleSelectionChange?.(keys)
  }

  /** 导出 */
  const exportTasks = useActionTask<string>()
  let exportDisposed = false
  const selectedExportRows = () =>
    isCrossPageSelectionEnabled.value
      ? crossPageState.getSelectedRows()
      : tableManager.stateManager.selection.getSelected()
  const canExportSelected = computed(
    () =>
      batchSelectedCount.value > 0 &&
      selectedExportRows().length === batchSelectedCount.value
  )
  const canExportMatching = computed(() => {
    const config = resolved.value.exportConfig
    return Boolean(
      config?.onExportMatching ||
      config?.requestData ||
      (!viewport.remote.value && !props.remote)
    )
  })
  function exportRows(scope: 'source' | TableExportScope | undefined) {
    switch (scope) {
      case 'page':
        return displayedRows.value
      case 'selected':
        return selectedExportRows()
      case 'matching':
        return viewport.getMatchingRows()
      default:
        return normalizedData.value
    }
  }

  function exportSnapshot(scope?: TableExportScope) {
    // 一次导出拥有启动时的列与配置；等待服务端期间切表不能混用新表结构。
    const config = cloneData({
      ...resolved.value.exportConfig,
      ...(scope ? { scope } : {}),
      formatterConfig: resolved.value.formatterConfig,
    })
    const columns = cloneData(
      config.scope && config.scope !== 'source'
        ? reactiveColumns.value
        : effectiveColumns.value
    )
    return { config, columns }
  }

  function exportMatching(config: ExportConfig, columns: TableColumn[]) {
    return config.onExportMatching?.({
      columns: getExportColumns(columns, config.columnKeys).map(col => ({
        key: String(col.key),
        title: col.title ?? '',
      })),
      filename: config.filename,
      format: config.format ?? 'csv',
    })
  }

  const handleExport = async (scope?: TableExportScope) => {
    if (scope === 'selected' && !canExportSelected.value) return
    if (
      (scope ?? resolved.value.exportConfig?.scope) === 'matching' &&
      !canExportMatching.value
    )
      return
    await exportTasks.run('export', async () => {
      const { config, columns } = exportSnapshot(scope)
      if (config.scope === 'matching' && config.onExportMatching) {
        await exportMatching(config, columns)
        return
      }
      // 显式选择本页或已选时，只导出该范围；旧的无参入口保留 requestData 的优先级。
      const request =
        !scope || scope === 'matching' ? config.requestData : undefined
      const rows = request ? await request() : exportRows(config.scope)
      if (exportDisposed) return
      await exportTableData(rows, columns, config, () => !exportDisposed)
    })
  }
  const runToolbarExport = (scope?: TableExportScope) =>
    handleExport(scope).catch(error => {
      if (!exportDisposed)
        feedback.error(
          t('table.actionFailed', { action: t('table.export') }),
          error
        )
    })

  /* ================= 合计行 ================= */

  const summaryGap = computed(() => nativeLayout.value.gap)
  const summaryFn = computed(() => {
    const summary = resolved.value.summaryRender ?? attrs.summary
    return nativeSummary(
      typeof summary === 'function'
        ? (summary as NonNullable<DataTableProps['summary']>)
        : undefined,
      summaryGap.value
    )
  })

  /* ================= 列拖拽排序 ================= */

  const columnByKey = computed(
    () =>
      new Map(
        flattenTableColumns(reactiveColumns.value).map(item => [item.key, item])
      )
  )
  let sortableInstance: Sortable | null = null
  let pendingHeader: MutationObserver | undefined
  let columnDragVersion = 0
  let cancelColumnGesture: (() => void) | undefined

  const destroyColumnDrag = () => {
    columnDragVersion += 1
    pendingHeader?.disconnect()
    pendingHeader = undefined
    cancelColumnGesture?.()
    cancelColumnGesture = undefined
    sortableInstance?.destroy()
    sortableInstance = null
  }

  function getColumnDragHeader(wrapper: HTMLElement) {
    if (
      resolved.value.error?.show ||
      reactiveColumns.value.some(column => column.type === 'group')
    )
      return
    const selector = '.n-data-table-thead tr'
    const header = wrapper.querySelector(selector)
    if (header) return header

    // 虚拟表头在首次测量后才插入，找到表头即停止观察。
    pendingHeader = new MutationObserver(() => {
      if (!wrapper.querySelector(selector)) return
      pendingHeader?.disconnect()
      pendingHeader = undefined
      void initColumnDrag()
    })
    pendingHeader.observe(wrapper, { childList: true, subtree: true })
  }

  const initColumnDrag = async () => {
    const version = columnDragVersion
    const wrapper = tableWrapperRef.value
    if (!resolved.value.enableColumnDrag || !wrapper) return
    try {
      const { default: Sortable } = await import('sortablejs')
      if (version !== columnDragVersion) return
      const headerRow = getColumnDragHeader(wrapper)
      if (!headerRow) return
      const rawColumn = (column: (typeof computedColumns.value)[number]) => {
        if (!column || column.type || column.key === '_actions') return
        const source = columnByKey.value.get(column.key)
        return source?.type ? undefined : source
      }
      const headerIndex = (element: Element) => {
        const key = element
          .closest('[data-col-key]')
          ?.getAttribute('data-col-key')
        return computedColumns.value.findIndex(
          column => 'key' in column && String(column.key) === key
        )
      }
      // 只按实际越过的可见表头定位；虚拟窗口末端后面可能还有未挂载的列。
      const adjacentHeaderIndex = (
        item: HTMLElement,
        side: 'previousElementSibling' | 'nextElementSibling'
      ) => {
        let adjacent = item[side]
        while (adjacent) {
          const index = headerIndex(adjacent)
          if (index >= 0) return index
          adjacent = adjacent[side]
        }
        return -1
      }
      const dropHeaderIndex = (item: HTMLElement, from: number) => {
        const before = adjacentHeaderIndex(item, 'previousElementSibling')
        if (before > from) return before
        const after = adjacentHeaderIndex(item, 'nextElementSibling')
        return after >= 0 && after < from ? after : from
      }
      const canMoveHeaders = (
        from: number,
        to: number,
        columns = computedColumns.value
      ) =>
        from >= 0 &&
        to >= 0 &&
        columns
          .slice(Math.min(from, to), Math.max(from, to) + 1)
          .every(column => Boolean(rawColumn(column)))
      const restoreHeaderElement = (
        item: HTMLElement,
        nextSibling: ChildNode | null
      ) => {
        if (item.parentNode !== headerRow) return
        if (nextSibling && nextSibling.parentNode !== headerRow) return
        headerRow.insertBefore(item, nextSibling)
      }
      let dragSnapshot:
        | {
            columns: TableColumn[]
            rendered: typeof computedColumns.value
            fromIndex: number
            nextSibling: ChildNode | null
          }
        | undefined
      const nativeHeaderTools =
        '[data-data-table-resizable],[data-data-table-filter]'
      const protectedControls = resolved.value.columnDragHandleClass
        ? nativeHeaderTools
        : nativeHeaderTools +
          ',button,a[href],input,select,textarea,label,[role="button"]'
      sortableInstance = new Sortable(headerRow as HTMLElement, {
        animation: resolved.value.columnDragAnimationDuration,
        handle: resolved.value.columnDragHandleClass
          ? `.${resolved.value.columnDragHandleClass}`
          : undefined,
        // 辅助列留在原位；动态行会额外插入单选列，不能拿 DOM 下标索引原始列。
        filter: (event, target) => {
          // Sortable 的 target 已归一为 th，具体控件须从原始按下位置识别。
          const origin = event.target as Element | null
          return (
            !rawColumn(computedColumns.value[headerIndex(target)]) ||
            Boolean(origin?.closest?.(protectedControls))
          )
        },
        preventOnFilter: false,
        ghostClass: 'column-drag-ghost',
        onMove: evt =>
          canMoveHeaders(
            dragSnapshot?.fromIndex ?? headerIndex(evt.dragged),
            headerIndex(evt.related),
            dragSnapshot?.rendered
          ),
        onStart: evt => {
          dragSnapshot = {
            columns: [...reactiveColumns.value],
            rendered: computedColumns.value,
            fromIndex: headerIndex(evt.item),
            nextSibling: evt.item.nextSibling,
          }
          cancelColumnGesture = () => {
            if (dragSnapshot)
              restoreHeaderElement(evt.item, dragSnapshot.nextSibling)
            dragSnapshot = undefined
          }
        },
        onEnd: (evt: SortableEvent) => {
          const snapshot = dragSnapshot
          if (!snapshot) return
          const toHeaderIndex = dropHeaderIndex(evt.item, snapshot.fromIndex)
          // Vue 仍持有拖动前的 VNode 顺序，先还原 Sortable 修改的 DOM 再提交列状态。
          cancelColumnGesture?.()
          cancelColumnGesture = undefined
          const cols = [...reactiveColumns.value]
          if (
            snapshot.rendered !== computedColumns.value ||
            cols.length !== snapshot.columns.length ||
            cols.some((column, index) => column !== snapshot.columns[index]) ||
            !canMoveHeaders(
              snapshot.fromIndex,
              toHeaderIndex,
              snapshot.rendered
            )
          )
            return
          const moved = rawColumn(snapshot.rendered[snapshot.fromIndex])
          const target = rawColumn(snapshot.rendered[toHeaderIndex])
          if (!moved || !target || moved === target) return
          const fromIndex = cols.indexOf(moved)
          const toIndex = cols.indexOf(target)
          cols.splice(fromIndex, 1)
          cols.splice(toIndex, 0, moved)
          columnState.handleColumnChange(cols)
          emit('column-change', cols)
        },
      })
    } catch {
      // sortablejs 未安装时静默降级
    }
  }

  /* ================= 表格属性 ================= */

  const computedTableProps = computed(() => ({
    striped: resolved.value.striped,
    bordered: resolved.value.bordered,
    singleLine: resolved.value.singleLine,
    size: resolved.value.size,
    maxHeight: resolved.value.maxHeight,
    // 数值内容列由同一总宽驱动固定布局，长内容只在单元格内省略。
    // 原生 table-layout 仍允许通过 $attrs 显式覆盖。
    tableLayout:
      nativeLayout.value.width !== undefined ||
      computedScrollX.value !== undefined
        ? ('fixed' as const)
        : undefined,
  }))

  const nativeLayout = computed<NativeColumnLayout>(previous =>
    nativeColumnLayout(
      attrs.tableLayout != null || attrs['table-layout'] != null
        ? { columns: computedColumns.value }
        : columnState.nativeLayout.value,
      columnViewport.value.width,
      previous?.gap
    )
  )

  /* ================= 编辑弹窗 ================= */

  const editFormRef = ref<{ validate: () => Promise<void> }>()
  const modalSubmitLoading = ref(false)
  const localEditingData = ref<DataRecord>({})

  const modalVisible = computed({
    get: () => tableManager.editStates.modalEdit.isModalVisible.value,
    set: (val: boolean) => {
      tableManager.editStates.modalEdit.isModalVisible.value = val
    },
  })

  const formKey = computed(
    () =>
      `edit-form-${tableManager.editStates.modalEdit.editingRowKey.value ?? 'new'}`
  )

  const formRenderers = computed(() =>
    generateFormRenderers(
      effectiveColumns.value,
      () => localEditingData.value,
      () => tableManager.editStates.modalEdit.editingRowIndex.value
    )
  )

  const formOptions = computed(() =>
    generateFormOptions(
      effectiveColumns.value,
      () => localEditingData.value,
      () => tableManager.editStates.modalEdit.originalData.value,
      () => tableManager.editStates.modalEdit.editingRowIndex.value
    )
  )

  watch(
    () => tableManager.editStates.modalEdit.editingData.value,
    newData => {
      if (newData && Object.keys(newData).length > 0) {
        localEditingData.value = cloneData(newData)
      }
    },
    { immediate: true, deep: true }
  )

  let modalCloseTimer: ReturnType<typeof setTimeout> | null = null

  watch(modalVisible, visible => {
    if (visible && modalCloseTimer) {
      clearTimeout(modalCloseTimer)
      modalCloseTimer = null
    }
    if (!visible) {
      if (modalCloseTimer) clearTimeout(modalCloseTimer)
      modalCloseTimer = setTimeout(() => {
        localEditingData.value = {}
        modalCloseTimer = null
      }, 300)
    }
  })

  const handleModalSave = async () => {
    if (!editFormRef.value || modalSubmitLoading.value) return
    const targetKey = tableManager.editStates.modalEdit.editingRowKey.value
    const snapshot = cloneData(localEditingData.value)
    modalSubmitLoading.value = true
    try {
      try {
        await editFormRef.value.validate()
      } catch {
        /* 表单验证错误由组件内联显示 */
        return
      }
      if (
        targetKey !== tableManager.editStates.modalEdit.editingRowKey.value ||
        !isDataEqual(snapshot, localEditingData.value)
      )
        return
      await tableManager.editStates.modalEdit.saveEdit(snapshot)
    } finally {
      modalSubmitLoading.value = false
    }
  }

  const handleModalCancel = () => {
    localEditingData.value = {}
    tableManager.editStates.modalEdit.cancelEdit()
  }

  /* ================= 列设置 ================= */

  // 首次打开才加载抽屉，随后由 Drawer 接管显隐和离场动画。
  const settingsOpened = ref(false)
  function openColumnSettings() {
    settingsOpened.value = true
    showSettingsPanel.value = true
  }

  const nativeResizedWidths = new Map<DataTableRowKey, number>()
  const renewNativeTable = () => {
    nativeResizedWidths.clear()
    nativeTableVersion.value += 1
  }
  const onColumnSettingsChange = (columns: TableColumn[]) => {
    columnState.handleColumnChange(columns)
    emit('column-change', columnState.reactiveColumns.value)
  }
  const resetColumnSettings = () => {
    columnState.resetColumnPreferences()
    if (nativeResizedWidths.size) renewNativeTable()
    emit('column-change', columnState.reactiveColumns.value)
  }
  const onNativeColumnResize: NonNullable<
    DataTableProps['onUnstableColumnResize']
  > = (width, limitedWidth, column, getWidth) => {
    if (columnByKey.value.has(column.key)) {
      nativeResizedWidths.set(column.key, limitedWidth)
      columnState.rememberColumnWidth(column.key, limitedWidth)
    }
    const listener =
      attrs.onUnstableColumnResize ?? attrs['on-unstable-column-resize']
    for (const callback of Array.isArray(listener) ? listener : [listener]) {
      if (typeof callback === 'function')
        callback(width, limitedWidth, column, getWidth)
    }
  }
  // Naive UI caches dragged widths by key. A different report gets its own table cache.
  watch(
    [() => resolved.value.persistKey, () => globalConfig.persistPrefix],
    () => {
      viewport.resetReport()
      renewNativeTable()
    },
    { flush: 'sync' }
  )
  const getSchemaColumnKeys = (columns: TableColumn[]) =>
    new Set(
      flattenTableColumns(columns).flatMap(column =>
        column.key == null ? [] : [column.key]
      )
    )
  let schemaColumnKeys = getSchemaColumnKeys(effectiveColumns.value)
  watch([effectiveColumns, computedColumns], ([columns]) => {
    if (!columns.length) return
    const keys = getSchemaColumnKeys(columns)
    const removed = new Set([...schemaColumnKeys].filter(key => !keys.has(key)))
    schemaColumnKeys = keys
    if (removed.size) viewport.discardColumns(removed)
    if (!nativeResizedWidths.size) return
    const displayed = new Map(
      flattenTableColumns(computedColumns.value).flatMap(column =>
        'key' in column ? [[column.key, column] as const] : []
      )
    )
    // A cached width overrides native CSS min/max. Refresh the cache only when invalid.
    for (const [key, width] of nativeResizedWidths) {
      if (!keys.has(key) || isColumnWidthStale(displayed.get(key), width)) {
        renewNativeTable()
        break
      }
    }
  })

  /* ================= Expose ================= */

  const { edit, expand, selection, dynamicRows } = tableManager.stateManager

  const exposedApi = {
    startEdit: edit.start,
    cancelEdit: edit.cancel,
    saveEdit: () =>
      tableManager.editStates.modalEdit.isModalVisible.value
        ? handleModalSave()
        : edit.save(),
    expandRow: expand.row,
    collapseRow: expand.collapse,
    toggleExpand: expand.toggle,
    retryExpand: (rowKey: DataTableRowKey) =>
      tableManager.expandState.retryExpand(rowKey),
    invalidateExpand: (rowKey?: DataTableRowKey) =>
      tableManager.expandState.invalidateExpand(rowKey),
    expandAll: expand.all,
    collapseAll: expand.collapseAll,
    selectRow: (rowKey: DataTableRowKey) => {
      if (isCrossPageSelectionEnabled.value)
        return crossPageState.select(rowKey)
      selection.select(rowKey)
      return selection.isSelected(rowKey)
    },
    unselectRow: (rowKey: DataTableRowKey) => {
      if (isCrossPageSelectionEnabled.value) crossPageState.unselect(rowKey)
      else selection.unselect(rowKey)
    },
    selectAll: () => {
      if (isCrossPageSelectionEnabled.value) crossPageState.selectAll()
      else selection.all()
    },
    clearSelection: clearBatchSelection,
    isRowSelected: (rowKey: DataTableRowKey) =>
      isCrossPageSelectionEnabled.value
        ? crossPageState.isSelected(rowKey)
        : selection.isSelected(rowKey),
    clearAllSelections: () => {
      crossPageState.clearAll()
      tableManager.stateManager.clearAllSelections()
    },
    selectChildRow: tableManager.stateManager.childSelection.select,
    unselectChildRow: tableManager.stateManager.childSelection.unselect,
    selectAllChildren: tableManager.stateManager.childSelection.selectAll,
    clearChildrenSelection: tableManager.stateManager.childSelection.clear,
    getChildSelectedRows: tableManager.stateManager.childSelection.getSelected,
    addRow: dynamicRows.add,
    insertRow: dynamicRows.insert,
    deleteRow: dynamicRows.delete,
    copyRow: dynamicRows.copy,
    moveRowUp: dynamicRows.moveUp,
    moveRowDown: dynamicRows.moveDown,
    clearRowSelection: dynamicRows?.clearSelection,
    getSelectedRowData: dynamicRows.getSelected,
    printTable: (elementRef?: HTMLElement) =>
      dynamicRows.print(elementRef ?? tableWrapperRef.value),
    downloadTableScreenshot: (elementRef?: HTMLElement, filename?: string) =>
      dynamicRows.download(elementRef ?? tableWrapperRef.value, filename),
    resetToFirstPage: viewport.resetToFirstPage,
    getTotalPages: viewport.getTotalPages,
    getSelectedRows: () =>
      isCrossPageSelectionEnabled.value
        ? crossPageState.getSelectedRows()
        : selection.getSelected(),
    getEditingData: () => edit.getEditingData() ?? null,
    isEditing: edit.isEditing,
    isExpanded: expand.isExpanded,
    getManager: () => tableManager.stateManager,
    // 虚拟行可能尚未测量。按行起点定位，避免估算的底边刚好落在未渲染区域。
    scrollTo: (options: { key: DataTableRowKey }) =>
      tableRef.value?.scrollTo({ ...options, debounce: false }),
    /** 导出数据 */
    exportData: handleExport,
    /** 跨页选择 */
    crossPageSelection: {
      enabled: isCrossPageSelectionEnabled,
      selectedKeys: crossPageState.selectedKeys,
      selectedCount: crossPageState.selectedCount,
      select: crossPageState.select,
      unselect: crossPageState.unselect,
      selectAll: crossPageState.selectAll,
      clearAll: crossPageState.clearAll,
      getSelectedRows: crossPageState.getSelectedRows,
    },
  }

  // 先校验内部结构，再在唯一公开边界恢复数据输入已经确定的模型类型。
  const publicApi =
    exposedApi satisfies TableInstance as unknown as TableInstance<T, C>
  defineExpose(publicApi)

  onMounted(() => {
    watch(
      () => props.crud?.tableRef,
      (target, _previous, onCleanup) => {
        if (!target) return
        target.value = publicApi
        onCleanup(() => {
          // 同一个 CRUD 可在切页时先挂载新表，再卸载旧表。
          if (toRaw(target.value) === publicApi) target.value = null
        })
      },
      { immediate: true }
    )
    if (tableWrapperRef.value) {
      void rowDragState.initRowDrag(tableWrapperRef.value)
      columnFontSet = tableWrapperRef.value.ownerDocument.fonts
      columnFontSet?.addEventListener('loadingdone', refreshColumnFonts)
    }
  })

  watch(
    () =>
      resolved.value.enableColumnDrag
        ? JSON.stringify([
            nativeTableVersion.value,
            attrs.virtualScrollHeader ?? attrs['virtual-scroll-header'],
            reactiveColumns.value.some(column => column.type === 'group'),
            flattenTableColumns(computedColumns.value).map(column => [
              'key' in column ? column.key : undefined,
              column.type,
            ]),
            resolved.value.columnDragHandleClass,
            resolved.value.columnDragAnimationDuration,
            normalizedLoading.value,
            resolved.value.error?.show,
          ])
        : undefined,
    async () => {
      // 在 Vue 更新新列顺序前结束旧手势，避免外部响应与 Sortable 同时改表头。
      destroyColumnDrag()
      const version = columnDragVersion
      await nextTick()
      if (version !== columnDragVersion) return
      await initColumnDrag()
    },
    { immediate: true, flush: 'sync' }
  )

  watch(
    rowDragEnabled,
    enabled => {
      // 先还原拖拽中的 DOM，再让 Vue 应用排序后的行顺序。
      if (!enabled) rowDragState.destroyRowDrag()
    },
    { flush: 'sync' }
  )

  watch(
    [
      rowDragEnabled,
      () => resolved.value.rowDrag?.handleSelector,
      () => resolved.value.rowDrag?.animationDuration,
      () => resolved.value.rowDrag?.ghostClass,
      () => resolved.value.rowDrag?.chosenClass,
    ],
    () => {
      // 行增删由 Sortable 读取当前 DOM；保留同一个实例，避免恢复旧的表单勾选快照。
      if (rowDragEnabled.value && tableWrapperRef.value)
        void rowDragState.initRowDrag(tableWrapperRef.value)
    },
    { flush: 'post' }
  )

  onBeforeUnmount(() => {
    exportDisposed = true
    exportTasks.dispose()
    batchSelectionRevision++
    columnFontSet?.removeEventListener('loadingdone', refreshColumnFonts)
    columnState.flushColumnWidths()
    if (modalCloseTimer) clearTimeout(modalCloseTimer)
    destroyColumnDrag()
    rowDragState.destroyRowDrag()
  })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
