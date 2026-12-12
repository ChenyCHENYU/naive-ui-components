/*
 * @Description: 表格展开功能
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 */

import {
  h,
  ref,
  computed,
  unref,
  watch,
  getCurrentScope,
  onScopeDispose,
  nextTick,
  type VNodeChild,
  type Ref,
} from 'vue'
import { ElButton } from 'element-plus'
import { C_Loading } from '../../C_Loading'
import TableSurface from '../components/TableSurface'
import type { DataTableColumn, DataTableRowKey } from '../tableSurfaceTypes'
import type {
  TableColumn,
  UseTableExpandOptions,
  UseTableExpandReturn,
  ChildSelectionState,
  DataRecord,
} from '../types'
import { flattenTableRows, mapTableColumnLeaves } from '../helpers'
import { useComponentLocale } from '../../../component-config'

/* ================= 核心状态管理 ================= */
const useExpandState = <T extends object, C>(
  options: UseTableExpandOptions<T, C>
) => {
  const expandedKeys = ref<DataTableRowKey[]>([
    ...(options.defaultExpandedKeys || []),
  ])
  const expandDataMap = ref(new Map<DataTableRowKey, C[]>()) as Ref<
    Map<DataTableRowKey, C[]>
  >
  const loadingMap = ref(new Map<DataTableRowKey, boolean>())
  const errorMap = ref(new Map<DataTableRowKey, unknown>())

  const checkedKeys = options.enableSelection
    ? ref<DataTableRowKey[]>([...(options.defaultCheckedKeys || [])])
    : ref<DataTableRowKey[]>([])

  const childSelections = ref(new Map<DataTableRowKey, DataTableRowKey[]>())

  return {
    expandedKeys,
    expandDataMap,
    loadingMap,
    errorMap,
    checkedKeys,
    childSelections,
  } as const
}

/* ================= 数据工具函数 ================= */
const useDataUtils = <T extends object, C>(
  options: UseTableExpandOptions<T, C>
) => {
  const data = computed(() =>
    flattenTableRows(unref(options.data), options.childrenKey)
  )

  const getRowKey = options.rowKey
  const rowIndex = computed(() => {
    const index = new Map<DataTableRowKey, T>()
    for (const row of data.value) {
      const key = getRowKey(row)
      if (!index.has(key)) index.set(key, row)
    }
    return index
  })
  const getChildRowKey =
    options.childRowKey || ((child: C): DataTableRowKey => (child as any).id)

  const findRow = (key: DataTableRowKey): T | undefined =>
    rowIndex.value.get(key)

  const isRowExpandable = (row: T): boolean =>
    options.rowExpandable?.(row) ?? true
  const isRowCheckable = (row: T): boolean =>
    options.rowCheckable?.(row) ?? true
  const isChildRowCheckable = (child: C, parent: T): boolean =>
    options.childRowCheckable?.(child, parent) ?? true

  return {
    data,
    rowIndex,
    getRowKey,
    getChildRowKey,
    findRow,
    isRowExpandable,
    isRowCheckable,
    isChildRowCheckable,
  } as const
}

/* ================= 展开逻辑 ================= */
const useExpandLogic = <T extends object, C>(
  state: ReturnType<typeof useExpandState<T, C>>,
  utils: ReturnType<typeof useDataUtils<T, C>>,
  options: UseTableExpandOptions<T, C>
) => {
  const pendingLoads = new Map<
    DataTableRowKey,
    { token: object; promise: Promise<C[]> }
  >()
  const loadedSources = new Map<DataTableRowKey, T>()
  let disposed = false
  let transitionVersion = 0
  let desiredExpandedKeys = new Set(options.defaultExpandedKeys || [])

  const invalidateExpand = (key?: DataTableRowKey) => {
    const keys =
      key === undefined
        ? new Set([
            ...state.expandDataMap.value.keys(),
            ...state.errorMap.value.keys(),
            ...pendingLoads.keys(),
          ])
        : new Set([key])
    for (const entry of keys) {
      pendingLoads.delete(entry)
      loadedSources.delete(entry)
      state.expandDataMap.value.delete(entry)
      state.errorMap.value.delete(entry)
      state.loadingMap.value.delete(entry)
      state.childSelections.value.delete(entry)
    }
  }

  const loadData = async (row: T): Promise<C[]> => {
    if (!options.onLoadData || disposed) return []
    const key = utils.getRowKey(row)
    if (loadedSources.has(key) && loadedSources.get(key) !== row)
      invalidateExpand(key)
    if (state.expandDataMap.value.has(key))
      return state.expandDataMap.value.get(key)!
    if (state.errorMap.value.has(key)) return []
    const pending = pendingLoads.get(key)
    if (pending) return pending.promise
    const token = {}
    loadedSources.set(key, row)
    state.loadingMap.value.set(key, true)
    const isCurrent = () => !disposed && pendingLoads.get(key)?.token === token
    let resolveRequest!: (rows: C[]) => void
    const request = new Promise<C[]>(resolve => {
      resolveRequest = resolve
    })
    pendingLoads.set(key, { token, promise: request })
    void (async () => {
      try {
        const data = await options.onLoadData!(row)
        const result = (Array.isArray(data) ? data : []) as C[]
        if (!isCurrent()) return []
        state.expandDataMap.value.set(key, result)
        if (
          options.enableChildSelection &&
          !state.childSelections.value.has(key)
        ) {
          state.childSelections.value.set(key, [])
        }
        return result
      } catch (error) {
        if (isCurrent()) {
          state.errorMap.value.set(key, error)
          options.onError?.(error, row)
        }
        return []
      } finally {
        if (isCurrent()) {
          pendingLoads.delete(key)
          state.loadingMap.value.set(key, false)
        }
      }
    })().then(resolveRequest, () => resolveRequest([]))
    return request
  }

  const retryExpand = async (key: DataTableRowKey) => {
    const row = utils.findRow(key)
    if (!row) return
    invalidateExpand(key)
    await loadData(row)
  }

  const reconcileRows = (current: Map<DataTableRowKey, T>) => {
    transitionVersion += 1
    for (const [key, source] of loadedSources) {
      const next = current.get(key)
      if (next === source) continue
      invalidateExpand(key)
      if (next && desiredExpandedKeys.has(key)) void loadData(next)
      if (!next) desiredExpandedKeys.delete(key)
    }
    desiredExpandedKeys = new Set(
      [...desiredExpandedKeys].filter(key => current.has(key))
    )
    state.expandedKeys.value = state.expandedKeys.value.filter(key =>
      current.has(key)
    )
  }
  // 只在存在展开或缓存明细时订阅主表索引，原地换行与整表替换使用相同的行身份。
  watch(
    () =>
      Boolean(state.expandedKeys.value.length || state.loadingMap.value.size),
    (active, _previous, onCleanup) => {
      if (active) onCleanup(watch(utils.rowIndex, reconcileRows))
    },
    { immediate: true, flush: 'sync' }
  )
  if (getCurrentScope())
    onScopeDispose(() => {
      disposed = true
      transitionVersion += 1
      invalidateExpand()
    })

  const handleRowExpand = async (row: T, expanded: boolean): Promise<void> => {
    const key = utils.getRowKey(row)
    transitionVersion += 1

    if (expanded) {
      desiredExpandedKeys.add(key)
      if (!state.expandedKeys.value.includes(key)) {
        state.expandedKeys.value = [...state.expandedKeys.value, key]
      }
      await loadData(row)
      if (
        disposed ||
        utils.findRow(key) !== row ||
        !desiredExpandedKeys.has(key)
      )
        return
    } else {
      desiredExpandedKeys.delete(key)
      state.expandedKeys.value = state.expandedKeys.value.filter(k => k !== key)
    }

    options.onExpandChange?.(state.expandedKeys.value, row, expanded)
  }

  const expandAll = async (): Promise<void> => {
    if (disposed) return
    const version = ++transitionVersion
    const expandableRows = utils.data.value.filter(utils.isRowExpandable)
    desiredExpandedKeys = new Set(expandableRows.map(utils.getRowKey))
    state.expandedKeys.value = [...desiredExpandedKeys]
    await Promise.allSettled(expandableRows.map(loadData))
    if (disposed || version !== transitionVersion) return
    state.expandedKeys.value = expandableRows.map(utils.getRowKey)
    options.onExpandChange?.(state.expandedKeys.value)
  }

  const collapseAll = (): void => {
    transitionVersion += 1
    desiredExpandedKeys.clear()
    state.expandedKeys.value = []
    state.childSelections.value.clear()
    options.onExpandChange?.(state.expandedKeys.value)
  }

  const handleExpandChange = async (keys: DataTableRowKey[]): Promise<void> => {
    const version = ++transitionVersion
    desiredExpandedKeys = new Set(keys)
    const previous = new Set(state.expandedKeys.value)
    const next = new Set(keys)
    const newExpandedKeys = [...next].filter(key => !previous.has(key))
    const collapsedKeys = state.expandedKeys.value.filter(key => !next.has(key))

    // 等待数据时先打开内容区；随后收起或切换的操作优先于迟到响应。
    for (const key of collapsedKeys) {
      state.childSelections.value.delete(key)
    }
    state.expandedKeys.value = [...keys]

    await Promise.all(
      newExpandedKeys.map(async key => {
        const row = utils.findRow(key)
        if (row) {
          await loadData(row)
        }
      })
    )
    if (disposed || version !== transitionVersion) return

    options.onExpandChange?.(keys)
  }

  return {
    loadData,
    retryExpand,
    invalidateExpand,
    handleRowExpand,
    expandAll,
    collapseAll,
    handleExpandChange,
  } as const
}

/* ================= 选择逻辑 ================= */
function sameEntries<T>(left: readonly T[], right: readonly T[]) {
  return (
    left.length === right.length && left.every((entry, i) => entry === right[i])
  )
}

const useSelectionLogic = <T extends object, C>(
  state: ReturnType<typeof useExpandState<T, C>>,
  utils: ReturnType<typeof useDataUtils<T, C>>,
  options: UseTableExpandOptions<T, C>
) => {
  let notifiedKeys: DataTableRowKey[] = []
  let notifiedRows: T[] = []
  const notify = (keys: DataTableRowKey[], rows: T[], force = false) => {
    if (
      !force &&
      sameEntries(keys, notifiedKeys) &&
      sameEntries(rows, notifiedRows)
    )
      return
    notifiedKeys = [...keys]
    notifiedRows = [...rows]
    options.onSelectionChange?.(keys, rows, state.childSelections.value)
  }
  const selectableKeys = computed(() => {
    const keys = new Set<DataTableRowKey>()
    for (const row of utils.data.value) {
      if (utils.isRowCheckable(row)) keys.add(utils.getRowKey(row))
    }
    return keys
  })

  const selectedRowsCount = computed(() => state.checkedKeys.value.length)

  const normalizeSelection = (keys: DataTableRowKey[]) => {
    if (!options.enableSelection || !keys.length) return []
    const allowed = selectableKeys.value
    const validKeys = [...new Set(keys)].filter(key => allowed.has(key))
    return options.maxSelection
      ? validKeys.slice(0, Math.max(0, options.maxSelection))
      : validKeys
  }
  state.checkedKeys.value = normalizeSelection(state.checkedKeys.value)

  const rowsForKeys = (keys: Set<DataTableRowKey>) =>
    keys.size
      ? utils.data.value.filter(row => keys.has(utils.getRowKey(row)))
      : []
  /** 所有主表选择变更统一经过有效行、禁选、去重和数量上限。 */
  const commitSelection = (keys: DataTableRowKey[], forceNotify = false) => {
    const finalKeys = normalizeSelection(keys)
    const previous = state.checkedKeys.value
    if (!sameEntries(previous, finalKeys)) state.checkedKeys.value = finalKeys
    notify(finalKeys, rowsForKeys(new Set(finalKeys)), forceNotify)
  }

  // 临时锁定操作也可能使 rowCheckable 返回 false。只在已选行数据或规则配置变化时复核。
  watch(
    state.checkedKeys,
    (keys, _previous, onCleanup) => {
      if (!keys.length) return
      const reconcile = () => commitSelection(state.checkedKeys.value)
      const selected = new Set(keys)
      const rows = computed<T[]>(previous => {
        const current = rowsForKeys(selected)
        return previous && sameEntries(previous, current) ? previous : current
      })
      const stopRows = watch(rows, reconcile, {
        // 观察当前行及其直接字段，避免遍历整表或展开的子树。
        deep: 2,
      })
      const stopRules = watch(
        [
          () => options.enableSelection,
          () => options.maxSelection,
          () => options.rowCheckable,
        ],
        reconcile
      )
      onCleanup(() => {
        stopRows()
        stopRules()
      })
    },
    { immediate: true, flush: 'sync' }
  )

  const handleSelectionChange = (
    keys: DataTableRowKey[],
    forceNotify = false
  ): void => {
    if (options.enableSelection) commitSelection(keys, forceNotify)
  }
  const selectAll = (): void => {
    if (!options.enableSelection) return
    handleSelectionChange([...selectableKeys.value])
  }
  const clearSelection = (): void => {
    handleSelectionChange([])
  }

  return {
    commitSelection,
    selectAll,
    clearSelection,
    handleSelectionChange,
    selectedRowsCount,
  } as const
}

/* ================= 父子联动逻辑 ================= */
const useParentChildLink = <T extends object, C>(
  state: ReturnType<typeof useExpandState<T, C>>,
  options: UseTableExpandOptions<T, C>,
  selection: ReturnType<typeof useSelectionLogic<T, C>>
) => {
  const isLinkEnabled = () =>
    Boolean(
      options.enableParentChildLink &&
      options.enableSelection &&
      options.enableChildSelection
    )

  const handleParentChildLink = (
    parentKey: DataTableRowKey,
    selectedChildKeys: DataTableRowKey[],
    totalChildren: number
  ): void => {
    if (!isLinkEnabled()) return

    const shouldSelectParent =
      options.parentChildLinkMode === 'strict'
        ? selectedChildKeys.length === totalChildren && totalChildren > 0
        : selectedChildKeys.length > 0

    const currentKeys = [...state.checkedKeys.value]
    const isParentSelected = currentKeys.includes(parentKey)

    const nextKeys =
      shouldSelectParent && !isParentSelected
        ? [...currentKeys, parentKey]
        : !shouldSelectParent && isParentSelected
          ? currentKeys.filter(key => key !== parentKey)
          : currentKeys
    // 子项变化同样属于公开选择快照，即使主表 key 因上限保持不变也通知。
    selection.handleSelectionChange(nextKeys, true)
  }

  return {
    handleParentChildLink,
    isLinkEnabled,
  } as const
}

/* ================= 子选择逻辑 ================= */
const useChildSelectionLogic = <T extends object, C>(
  state: ReturnType<typeof useExpandState<T, C>>,
  utils: ReturnType<typeof useDataUtils<T, C>>,
  parentChildLink: ReturnType<typeof useParentChildLink<T, C>>,
  selection: ReturnType<typeof useSelectionLogic<T, C>>,
  options: UseTableExpandOptions<T, C>
) => {
  const totalChildSelections = computed(() => {
    if (!options.enableChildSelection) return 0
    return Array.from(state.childSelections.value.values()).reduce(
      (total, keys) => total + keys.length,
      0
    )
  })

  const clearAllSelections = (): void => {
    state.childSelections.value.clear()
    selection.commitSelection([], true)
  }

  const handleChildSelectionChange = (
    parentKey: DataTableRowKey,
    childKeys: DataTableRowKey[]
  ): void => {
    if (!options.enableChildSelection) return

    const parent = utils.findRow(parentKey)
    if (!parent) return
    const expandData = state.expandDataMap.value.get(parentKey) || []
    const selectableChildren = expandData.filter(child =>
      utils.isChildRowCheckable(child as C, parent)
    )
    const availableKeys = new Set(selectableChildren.map(utils.getChildRowKey))
    const nextKeys = [...new Set(childKeys)].filter(key =>
      availableKeys.has(key)
    )
    const previousKeys = state.childSelections.value.get(parentKey) ?? []
    if (
      previousKeys.length === nextKeys.length &&
      previousKeys.every((key, index) => key === nextKeys[index])
    )
      return
    state.childSelections.value.set(parentKey, nextKeys)
    const selected = new Set(nextKeys)
    const selectedChildren = selectableChildren.filter(child =>
      selected.has(utils.getChildRowKey(child))
    )

    if (parentChildLink.isLinkEnabled()) {
      parentChildLink.handleParentChildLink(
        parentKey,
        nextKeys,
        selectableChildren.length
      )
    }
    options.onChildSelectionChange?.(parentKey, nextKeys, selectedChildren)
  }

  return {
    totalChildSelections,
    clearAllSelections,
    handleChildSelectionChange,
  } as const
}

/* ================= 渲染辅助函数 ================= */
const createChildSelectionState = <T extends object, C>(
  parentKey: DataTableRowKey,
  state: ReturnType<typeof useExpandState<T, C>>,
  utils: ReturnType<typeof useDataUtils<T, C>>,
  childLogic: ReturnType<typeof useChildSelectionLogic<T, C>>,
  options: UseTableExpandOptions<T, C>
): ChildSelectionState | undefined => {
  if (!options.enableChildSelection) return undefined

  const selectedKeys = state.childSelections.value.get(parentKey) || []
  const expandData = state.expandDataMap.value.get(parentKey) || []
  const parent = utils.findRow(parentKey)

  if (!parent) return undefined

  const checkableChildren = expandData.filter(child =>
    utils.isChildRowCheckable(child, parent)
  )

  const selected = new Set(selectedKeys)
  const isAllChecked =
    selected.size > 0 &&
    checkableChildren.length > 0 &&
    checkableChildren.every(child => selected.has(utils.getChildRowKey(child)))

  return {
    selectedKeys,
    isAllChecked,
    selectAll: () => {
      const allKeys = checkableChildren.map(utils.getChildRowKey)
      childLogic.handleChildSelectionChange(parentKey, allKeys)
    },
    clearAll: () => {
      childLogic.handleChildSelectionChange(parentKey, [])
    },
  }
}

const createLoadingView = (renderLoading?: () => VNodeChild): VNodeChild => {
  return h(
    'div',
    { class: 'flex justify-center items-center py-8' },
    renderLoading
      ? [renderLoading()]
      : [h(C_Loading), h('span', { class: 'ml-2 text-gray-500' }, '加载中...')]
  )
}

const createEmptyView = (): VNodeChild => {
  return h('div', { class: 'text-center py-8 text-gray-400' }, '暂无数据')
}

const createDefaultColumns = (expandData: DataRecord[]): DataTableColumn[] => {
  if (!expandData.length) return []

  const firstItem = expandData[0]
  if (!firstItem || typeof firstItem !== 'object') return []

  const dataKeys = Object.keys(firstItem).filter(
    key => !['id', 'key'].includes(key)
  )

  return [
    {
      title: '序号',
      key: '_index',
      width: 60,
      align: 'center',
      titleAlign: 'center',
      render: (_: unknown, index: number) => index + 1,
    },
    ...dataKeys.map<DataTableColumn>(key => ({
      key,
      title: key.charAt(0).toUpperCase() + key.slice(1),
      width: 120,
      align: 'center',
      titleAlign: 'center',
      ellipsis: { tooltip: true },
    })),
  ]
}

const createDefaultTable = <T extends object, C>(
  key: DataTableRowKey,
  expandData: DataRecord[],
  checkedRowKeys: DataTableRowKey[],
  utils: ReturnType<typeof useDataUtils<T, C>>,
  childLogic: ReturnType<typeof useChildSelectionLogic<T, C>>,
  options: UseTableExpandOptions<T, C>
): VNodeChild => {
  const columns: DataTableColumn[] = []

  if (options.enableChildSelection) {
    columns.push({
      type: 'selection',
      multiple: true,
      disabled: (child: DataRecord) => {
        const parent = utils.findRow(key)
        return !parent || !utils.isChildRowCheckable(child as C, parent)
      },
    })
  }

  columns.push(...createDefaultColumns(expandData))

  return h('div', { class: 'p-4 bg-gray-50' }, [
    h(
      'div',
      { class: 'mb-2 text-sm text-gray-600' },
      `详细信息 (${expandData.length} 条)`
    ),
    h(TableSurface, {
      data: expandData,
      columns,
      size: 'small',
      striped: true,
      checkedRowKeys,
      rowKey: (row: DataRecord) => utils.getChildRowKey(row as C),
      'onUpdate:checked-row-keys': options.enableChildSelection
        ? (keys: DataTableRowKey[]) => {
            childLogic.handleChildSelectionChange(key, keys)
          }
        : undefined,
    }),
  ])
}

/* ================= 渲染逻辑 ================= */
const useRenderer = <T extends object, C>(
  state: ReturnType<typeof useExpandState<T, C>>,
  utils: ReturnType<typeof useDataUtils<T, C>>,
  childLogic: ReturnType<typeof useChildSelectionLogic<T, C>>,
  expandLogic: ReturnType<typeof useExpandLogic<T, C>>,
  options: UseTableExpandOptions<T, C>
) => {
  const { t } = useComponentLocale(() => options.locale)
  const renderExpandContent = (row: T): VNodeChild => {
    const key = utils.getRowKey(row)
    const expandData = state.expandDataMap.value.get(key) || []
    const loading = state.loadingMap.value.get(key) || false

    if (options.renderContent) {
      return options.renderContent(
        row,
        expandData as C[],
        loading,
        createChildSelectionState(key, state, utils, childLogic, options)
      )
    }

    if (loading) return createLoadingView(options.renderLoading)
    if (state.errorMap.value.has(key)) {
      return h('div', { class: 'c-table-expand-error', role: 'alert' }, [
        h('span', t('table.loadFailed')),
        h(
          ElButton,
          { size: 'small', onClick: () => expandLogic.retryExpand(key) },
          () => t('common.retry')
        ),
      ])
    }
    if (!expandData.length) return createEmptyView()

    return createDefaultTable(
      key,
      expandData as DataRecord[],
      options.enableChildSelection
        ? (state.childSelections.value.get(key) ?? [])
        : [],
      utils,
      childLogic,
      options
    )
  }

  const getTableColumns = (originalColumns: TableColumn<T>[]): unknown[] => {
    return mapTableColumnLeaves(originalColumns, (column): TableColumn<T> => {
      if (column.type === 'selection' && options.enableSelection) {
        const disabled = 'disabled' in column ? column.disabled : undefined
        const multiple = 'multiple' in column ? column.multiple : undefined
        return {
          ...column,
          type: 'selection',
          disabled: (row: T) =>
            Boolean(disabled?.(row)) || !utils.isRowCheckable(row),
          multiple: options.maxSelection === 1 ? false : (multiple ?? true),
        }
      }

      if (
        column.type === 'expand' &&
        (options.onLoadData || options.renderContent)
      ) {
        return {
          ...column,
          type: 'expand',
          expandable: (row: T) =>
            utils.isRowExpandable(row) &&
            (!('expandable' in column) || column.expandable?.(row) !== false),
          renderExpand: renderExpandContent,
        }
      }

      return column
    })
  }

  return {
    getTableColumns,
  } as const
}

/* ================= 主函数 ================= */
/**
 *
 */
export function useTableExpand<T extends object = DataRecord, C = DataRecord>(
  options: UseTableExpandOptions<T, C>
): UseTableExpandReturn<T, C> {
  const state = useExpandState(options)
  const utils = useDataUtils(options)
  const expandLogic = useExpandLogic(state, utils, options)
  const selectionLogic = useSelectionLogic(state, utils, options)
  const parentChildLink = useParentChildLink(state, options, selectionLogic)
  const childLogic = useChildSelectionLogic(
    state,
    utils,
    parentChildLink,
    selectionLogic,
    options
  )
  const renderer = useRenderer(state, utils, childLogic, expandLogic, options)

  const expandRow = async (key: DataTableRowKey): Promise<void> => {
    if (
      state.expandedKeys.value.includes(key) &&
      !state.loadingMap.value.get(key)
    )
      return

    const row = utils.findRow(key)
    if (!row) return

    await expandLogic.handleRowExpand(row, true)
  }

  const initializeData = async (): Promise<void> => {
    const keysToLoad = options.defaultExpandedKeys || []
    if (keysToLoad.length === 0) return

    const loadPromises = keysToLoad.map(async key => {
      const row = utils.findRow(key)
      if (row && !state.expandDataMap.value.has(key)) {
        await expandLogic.loadData(row)
      }
    })

    await Promise.allSettled(loadPromises)
  }

  if (options.defaultExpandedKeys?.length) {
    nextTick(initializeData)
  }

  return {
    expandedKeys: state.expandedKeys,
    checkedKeys: state.checkedKeys,
    childSelections: state.childSelections,

    selectedRowsCount: selectionLogic.selectedRowsCount,
    totalChildSelections: childLogic.totalChildSelections,

    expandAll: expandLogic.expandAll,
    collapseAll: expandLogic.collapseAll,
    expandRow,
    handleExpandChange: expandLogic.handleExpandChange,

    selectAll: selectionLogic.selectAll,
    clearSelection: selectionLogic.clearSelection,
    clearAllSelections: childLogic.clearAllSelections,
    handleSelectionChange: selectionLogic.handleSelectionChange,
    handleChildSelectionChange: childLogic.handleChildSelectionChange,

    getTableColumns: renderer.getTableColumns,

    expandDataMap: state.expandDataMap,
    loadingMap: state.loadingMap,
    errorMap: state.errorMap,
    retryExpand: expandLogic.retryExpand,
    invalidateExpand: expandLogic.invalidateExpand,
  }
}
