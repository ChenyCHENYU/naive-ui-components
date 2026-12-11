import { computed, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import type {
  DataTableFilterState,
  DataTableInst,
  PaginationProps,
} from '../tableSurfaceTypes'
import type { DataRecord, PaginationConfig, TableColumn } from '../types'
import { usePagination, type UsePaginationOptions } from './usePagination'
import { useTableDataPipeline } from './useTableDataPipeline'

interface TableViewportOptions {
  table: Ref<DataTableInst | null>
  data: MaybeRefOrGetter<DataRecord[]>
  columns: MaybeRefOrGetter<TableColumn[]>
  pagination: MaybeRefOrGetter<PaginationConfig | null>
  nativePagination: MaybeRefOrGetter<PaginationProps | false | undefined>
  nativeRemote: MaybeRefOrGetter<boolean | undefined>
  emit?: UsePaginationOptions['emit']
}

function defaultPageSize(pagination: PaginationProps | false | undefined) {
  if (!pagination) return 10
  const firstSize = pagination.pageSizes?.[0]
  return (
    pagination.defaultPageSize ??
    (typeof firstSize === 'number' ? firstSize : firstSize?.value || 10)
  )
}

/** 分页归属在这里决定，序号、拖拽、跨页选择和导出使用同一个可见页。 */
export function useTableViewport(options: TableViewportOptions) {
  const native = computed(() => toValue(options.nativePagination))
  const usesNative = computed(() => native.value !== undefined)
  const remote = computed(() => {
    const managedRemote = toValue(options.pagination)?.remote ?? false
    return usesNative.value
      ? (toValue(options.nativeRemote) ?? managedRemote)
      : managedRemote
  })
  const nativePage = ref(native.value ? (native.value.defaultPage ?? 1) : 1)
  const nativePageSize = ref(defaultPageSize(native.value))
  const pipeline = useTableDataPipeline({
    data: options.data,
    columns: options.columns,
    remote,
  })
  const managed = usePagination({
    data: () => pipeline.processedData.value,
    config: computed(() =>
      usesNative.value ? null : toValue(options.pagination)
    ),
    emit: options.emit,
  })
  const localCount = () => pipeline.filteredRowCount.value

  const pageSize = computed(() =>
    native.value
      ? Math.max(1, native.value.pageSize ?? nativePageSize.value)
      : managed.currentPageSize.value
  )
  const currentPage = computed(() => {
    if (!usesNative.value) {
      return toValue(options.pagination)?.enabled
        ? managed.currentPage.value
        : 1
    }
    if (!native.value) return 1
    const requested = Math.max(1, native.value.page ?? nativePage.value)
    // 远程总数可能先于新页数据更新，序号仍按调用方提供的页码计算。
    if (remote.value || requested === 1) return requested
    return Math.max(
      1,
      Math.min(requested, Math.ceil(localCount() / pageSize.value))
    )
  })
  const rowNumberOffset = computed(() =>
    currentPage.value === 1 ? 0 : (currentPage.value - 1) * pageSize.value
  )
  const displayedRows = computed(() => {
    if (!usesNative.value) return managed.paginatedData.value
    const source = pipeline.processedData.value
    if (!native.value || remote.value) return source
    const start = rowNumberOffset.value
    return source.slice(start, start + pageSize.value)
  })
  const getMatchingRows = () => pipeline.processedData.value

  function handleNativePageChange(page: number) {
    nativePage.value = page
  }

  function handleNativePageSizeChange(size: number) {
    nativePageSize.value = size
  }

  const nativePagination = computed(() =>
    native.value
      ? {
          ...native.value,
          page: currentPage.value,
          pageSize: pageSize.value,
          itemCount:
            remote.value && native.value.pageCount !== undefined
              ? native.value.itemCount
              : remote.value
                ? (native.value.itemCount ?? toValue(options.data).length)
                : localCount(),
        }
      : false
  )

  function handleFilterChange(filters: DataTableFilterState) {
    pipeline.setFilters(filters)
    if (!usesNative.value && !remote.value) managed.resetToFirstPage()
  }

  function resetToFirstPage() {
    if (!usesNative.value) {
      managed.resetToFirstPage()
      return
    }
    nativePage.value = 1
    options.table.value?.page(1)
  }

  function getTotalPages() {
    if (!usesNative.value) return managed.getTotalPages()
    const pagination = native.value
    if (!pagination) return 1
    if (
      remote.value &&
      pagination.itemCount === undefined &&
      pagination.pageCount !== undefined
    )
      return Math.max(1, pagination.pageCount)
    const count = remote.value
      ? (pagination.itemCount ?? toValue(options.data).length)
      : localCount()
    return Math.max(1, Math.ceil(count / pageSize.value))
  }

  function resetReport() {
    nativePage.value = native.value ? (native.value.defaultPage ?? 1) : 1
    nativePageSize.value = defaultPageSize(native.value)
    pipeline.setSorter(undefined)
    pipeline.setFilters({})
  }

  return {
    currentPage,
    rowNumberOffset,
    displayedRows,
    hasLocalSort: pipeline.hasLocalSort,
    getMatchingRows,
    tableData: displayedRows,
    remote,
    nativePagination,
    managedPagination: managed.paginationConfig,
    handleNativePageChange,
    handleNativePageSizeChange,
    handleSorterChange: pipeline.setSorter,
    handleFilterChange,
    discardColumns: pipeline.discardColumns,
    resetReport,
    resetToFirstPage,
    getTotalPages,
  }
}
