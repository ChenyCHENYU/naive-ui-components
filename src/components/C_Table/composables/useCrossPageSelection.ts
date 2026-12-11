/*
 * @Description: Local/remote cross-page selection with one key and row-cache owner.
 */
import {
  ref,
  shallowReactive,
  computed,
  watch,
  toValue,
  type Ref,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue'
import type { DataTableRowKey } from '../tableSurfaceTypes'
import type { DataRecord } from '../types'
import { flattenTableRows } from '../helpers'

export interface CrossPageSelectionConfig {
  /** Set true to activate cross-page selection. An optional limit alone does not enable it. */
  enabled?: boolean
  /** Maximum selected rows, including previously visited remote pages. */
  maxSelection?: number
}

export interface UseCrossPageSelectionOptions<T extends object = DataRecord> {
  /** All local rows, or the loaded page when remote is enabled. */
  allData: Ref<T[]> | ComputedRef<T[]>
  rowKey: (row: T) => DataTableRowKey
  config: MaybeRefOrGetter<CrossPageSelectionConfig | undefined>
  remote?: MaybeRefOrGetter<boolean>
  childrenKey?: MaybeRefOrGetter<string | undefined>
  rowCheckable?: (row: T) => boolean
  onSelectionChange?: (keys: DataTableRowKey[], rows: T[]) => void
}

export interface UseCrossPageSelectionReturn<T extends object = DataRecord> {
  selectedKeys: Ref<Set<DataTableRowKey>>
  selectedCount: ComputedRef<number>
  getPageCheckedKeys: (pageData: T[]) => DataTableRowKey[]
  handlePageSelectionChange: (
    keys: DataTableRowKey[],
    pageData: T[],
    single?: boolean
  ) => void
  /** In remote mode, adds the currently loaded page; never claims to select unseen server rows. */
  selectAll: () => void
  select: (key: DataTableRowKey) => boolean
  unselect: (key: DataTableRowKey) => void
  clearAll: () => void
  getSelectedRows: () => T[]
  isSelected: (key: DataTableRowKey) => boolean
}

/** Keep the component and its cross-page state on the same limit rules. */
export function normalizeSelectionLimit(limit?: number): number | undefined {
  if (limit === undefined || !Number.isFinite(limit) || limit < 1) return
  return Math.trunc(limit)
}

/** Preserve selected identities and loaded row snapshots across local or remote pages. */
export function useCrossPageSelection<T extends object = DataRecord>(
  options: UseCrossPageSelectionOptions<T>
): UseCrossPageSelectionReturn<T> {
  const selectedKeys = ref<Set<DataTableRowKey>>(new Set())
  const selectedRows = shallowReactive(new Map<DataTableRowKey, T>())
  const enabled = () => toValue(options.config)?.enabled === true
  const rows = (data = options.allData.value) =>
    flattenTableRows(data, toValue(options.childrenKey))
  // Programmatic selection may add many keys in sequence; index once per
  // dataset instead of walking the full local/tree dataset for each key.
  const indexedRows = computed(() => {
    const index = new Map<DataTableRowKey, T>()
    const duplicates = new Map<DataTableRowKey, T[]>()
    for (const row of rows()) {
      const key = options.rowKey(row)
      const first = index.get(key)
      if (!first) index.set(key, row)
      else {
        const candidates = duplicates.get(key)
        if (candidates) candidates.push(row)
        else duplicates.set(key, [first, row])
      }
    }
    return { index, duplicates }
  })
  const selectable = (row: T) => options.rowCheckable?.(row) !== false
  function findSelectableRow(key: DataTableRowKey, fallback?: T) {
    const { index, duplicates } = indexedRows.value
    const candidates = duplicates.get(key)
    if (candidates) return candidates.find(selectable)
    const row =
      index.get(key) ??
      (fallback && options.rowKey(fallback) === key ? fallback : undefined)
    return row && selectable(row) ? row : undefined
  }
  const getMaxSelection = () =>
    normalizeSelectionLimit(toValue(options.config)?.maxSelection)
  const selectedCount = computed(() => selectedKeys.value.size)
  // Immediate reads and deferred cache reconciliation share the same row lookup.
  const selectedEntries = computed(() => {
    if (!enabled() || selectedKeys.value.size === 0) return []
    const remote = toValue(options.remote)
    return [...selectedKeys.value].flatMap(key => {
      const row = findSelectableRow(
        key,
        remote ? selectedRows.get(key) : undefined
      )
      return row ? [{ key, row }] : []
    })
  })
  const getSelectedRows = () => selectedEntries.value.map(({ row }) => row)

  const limitKeys = (keys: Iterable<DataTableRowKey>) => {
    const max = getMaxSelection()
    const next = new Set<DataTableRowKey>()
    for (const key of keys) {
      if (max && next.size >= max) break
      next.add(key)
    }
    return next
  }
  const syncSelectedRows = (
    next: Set<DataTableRowKey>,
    availableRows: readonly T[]
  ) => {
    const refreshed = new Set<DataTableRowKey>()
    for (const row of availableRows) {
      const key = options.rowKey(row)
      if (next.has(key) && !refreshed.has(key)) {
        // Page clicks and programmatic selection resolve duplicates identically.
        const eligible = findSelectableRow(key, row)
        if (eligible) {
          selectedRows.set(key, eligible)
          refreshed.add(key)
        }
      }
    }
    for (const key of selectedRows.keys()) {
      if (!next.has(key)) selectedRows.delete(key)
    }
  }
  const commit = (
    keys: Iterable<DataTableRowKey>,
    availableRows: readonly T[] = []
  ) => {
    const next = limitKeys(keys)
    syncSelectedRows(next, availableRows)
    const previous = selectedKeys.value
    if (
      previous.size === next.size &&
      [...previous].every(key => next.has(key))
    )
      return
    selectedKeys.value = next
    options.onSelectionChange?.([...next], getSelectedRows())
  }

  const getPageCheckedKeys = (pageData: T[]) => {
    if (!selectedKeys.value.size) return []
    const checked = new Set<DataTableRowKey>()
    for (const row of rows(pageData)) {
      const key = options.rowKey(row)
      if (selectedKeys.value.has(key) && selectable(row)) checked.add(key)
    }
    return [...checked]
  }

  const handlePageSelectionChange = (
    keys: DataTableRowKey[],
    pageData: T[],
    single = false
  ) => {
    if (!enabled()) return
    const currentRows = rows(pageData)
    const available = new Set(
      currentRows.filter(selectable).map(options.rowKey)
    )
    if (single) {
      const key = keys.find(key => available.has(key))
      if (key !== undefined) {
        commit([key], currentRows)
        return
      }
    }
    const next = new Set(selectedKeys.value)
    currentRows.forEach(row => next.delete(options.rowKey(row)))
    keys.forEach(key => {
      if (available.has(key)) next.add(key)
    })
    commit(next, currentRows)
  }

  const selectAll = () => {
    if (!enabled()) return
    const available = rows().filter(selectable)
    const keys = available.map(options.rowKey)
    commit(
      toValue(options.remote) ? [...selectedKeys.value, ...keys] : keys,
      available
    )
  }
  const select = (key: DataTableRowKey) => {
    if (!enabled()) return false
    const row = findSelectableRow(
      key,
      toValue(options.remote) ? selectedRows.get(key) : undefined
    )
    if (!row) return false
    if (selectedKeys.value.has(key)) return true
    const max = getMaxSelection()
    if (max && selectedKeys.value.size >= max) return false
    commit([...selectedKeys.value, key], [row])
    return true
  }
  const unselect = (key: DataTableRowKey) => {
    if (!selectedKeys.value.has(key)) return
    const next = new Set(selectedKeys.value)
    next.delete(key)
    commit(next)
  }
  const clearAll = () => commit([])

  watch(selectedEntries, entries => {
    commit(
      entries.map(({ key }) => key),
      entries.map(({ row }) => row)
    )
  })
  watch(getMaxSelection, () => commit(selectedKeys.value))

  return {
    selectedKeys,
    selectedCount,
    getPageCheckedKeys,
    handlePageSelectionChange,
    selectAll,
    select,
    unselect,
    clearAll,
    getSelectedRows,
    isSelected: key => selectedKeys.value.has(key),
  }
}
