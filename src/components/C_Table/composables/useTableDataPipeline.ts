import { computed, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type {
  DataTableBaseColumn,
  DataTableFilterState,
  DataTableSortState,
} from '../tableSurfaceTypes'
import type { DataRecord, TableColumn } from '../types'

type SortState = DataTableSortState | DataTableSortState[] | null
type DataColumn = DataTableBaseColumn<DataRecord>

function dataColumns(columns: readonly TableColumn[]): DataColumn[] {
  return columns.flatMap(column => {
    if (column.visible === false) return []
    if ('children' in column && Array.isArray(column.children)) {
      return dataColumns(column.children as TableColumn[])
    }
    return 'type' in column && column.type ? [] : [column as DataColumn]
  })
}

function defaultCompare(left: unknown, right: unknown): number {
  if (left == null) return right == null ? 0 : -1
  if (right == null) return 1
  if (typeof left === 'number' && typeof right === 'number') return left - right
  if (typeof left === 'string' && typeof right === 'string') {
    return left.localeCompare(right)
  }
  return 0
}

function columnComparator(column: DataColumn) {
  const { sorter } = column
  if (typeof sorter === 'function')
    return (left: DataRecord, right: DataRecord) => sorter(left, right)
  if (
    sorter &&
    typeof sorter === 'object' &&
    typeof sorter.compare === 'function'
  ) {
    const { compare } = sorter
    return (left: DataRecord, right: DataRecord) =>
      compare.call(sorter, left, right)
  }
  if (
    sorter === 'default' ||
    (typeof sorter === 'object' && sorter?.compare === 'default')
  ) {
    return (left: DataRecord, right: DataRecord) =>
      defaultCompare(left[column.key], right[column.key])
  }
}

function matchesFilter(
  column: DataColumn,
  value: DataTableFilterState[string],
  row: DataRecord
): boolean {
  const selected = Array.isArray(value) ? value : [value]
  if (value == null || selected.length === 0) return true
  const { filter } = column
  const match = (item: (typeof selected)[number]) => {
    if (item == null) return true
    if (typeof filter === 'function') return filter(item, row)
    return filter === 'default'
      ? String(row[column.key]).includes(String(item))
      : true
  }
  return column.filterMode === 'and'
    ? selected.every(match)
    : selected.some(match)
}

function filterValue(column: DataColumn, state: DataTableFilterState) {
  if (column.filterOptionValues !== undefined) return column.filterOptionValues
  if (column.filterOptionValue !== undefined) return column.filterOptionValue
  if (Object.prototype.hasOwnProperty.call(state, column.key))
    return state[column.key]
  return column.defaultFilterOptionValues ?? column.defaultFilterOptionValue
}

/** Local transforms precede pagination; remote results remain server-owned. */
export function useTableDataPipeline(options: {
  data: MaybeRefOrGetter<DataRecord[]>
  columns: MaybeRefOrGetter<TableColumn[]>
  remote: MaybeRefOrGetter<boolean>
}) {
  const sorter = shallowRef<SortState>()
  const filters = shallowRef<DataTableFilterState>({})
  const columns = computed(() => dataColumns(toValue(options.columns)))
  const columnsByKey = computed(() => {
    const index = new Map<DataColumn['key'], DataColumn>()
    for (const column of columns.value) {
      const { key } = column
      if (!index.has(key)) index.set(key, column)
    }
    return index
  })
  const activeFilters = computed(() =>
    columns.value.flatMap(column => {
      if (column.filter !== 'default' && typeof column.filter !== 'function')
        return []
      const value = filterValue(column, filters.value)
      if (value == null || (Array.isArray(value) && value.length === 0))
        return []
      return [{ column, value }]
    })
  )
  const filteredData = computed(() => {
    const source = toValue(options.data)
    if (toValue(options.remote)) return source
    const tasks = activeFilters.value
    if (!tasks.length) return source
    return source.filter(row =>
      tasks.every(({ column, value }) => matchesFilter(column, value, row))
    )
  })

  const activeSorters = computed(() => {
    const controlled = columns.value.filter(
      column =>
        column.sortOrder === false ||
        column.sortOrder === 'ascend' ||
        column.sortOrder === 'descend'
    )
    if (controlled.length) {
      return controlled.map(column => ({
        columnKey: column.key,
        order: column.sortOrder,
      }))
    }
    if (sorter.value !== undefined) {
      return sorter.value
        ? Array.isArray(sorter.value)
          ? sorter.value
          : [sorter.value]
        : []
    }
    return columns.value.flatMap(column => {
      const order = column.defaultSortOrder
      return order ? [{ columnKey: column.key, order }] : []
    })
  })

  const localSortTasks = computed(() => {
    if (toValue(options.remote)) return []
    return activeSorters.value
      .flatMap(state => {
        if (!state.order) return []
        const column = columnsByKey.value.get(state.columnKey)
        const compare = column ? columnComparator(column) : undefined
        if (!column || !compare) return []
        const priority =
          typeof column.sorter === 'object' ? (column.sorter.multiple ?? 0) : 0
        return [
          { compare, direction: state.order === 'ascend' ? 1 : -1, priority },
        ]
      })
      .sort((left, right) => right.priority - left.priority)
  })
  const processedData = computed(() => {
    const tasks = localSortTasks.value
    if (!tasks.length) return filteredData.value
    return filteredData.value.slice().sort((left, right) => {
      for (const task of tasks) {
        const result = task.compare(left, right) * task.direction
        if (result) return result
      }
      return 0
    })
  })

  return {
    processedData,
    hasLocalSort: computed(() => localSortTasks.value.length > 0),
    filteredRowCount: computed(() => filteredData.value.length),
    setSorter: (value: SortState | undefined) => {
      sorter.value = value
    },
    setFilters: (value: DataTableFilterState) => {
      filters.value = { ...value }
    },
    discardColumns(keys: ReadonlySet<string | number>) {
      const state = sorter.value
      if (Array.isArray(state))
        sorter.value = state.filter(item => !keys.has(item.columnKey))
      else if (state && keys.has(state.columnKey)) sorter.value = undefined
      const active = filters.value
      const filterKeys = new Set([...keys].map(String))
      if (
        [...filterKeys].some(key =>
          Object.prototype.hasOwnProperty.call(active, key)
        )
      )
        filters.value = Object.fromEntries(
          Object.entries(active).filter(([key]) => !filterKeys.has(key))
        )
    },
  }
}
