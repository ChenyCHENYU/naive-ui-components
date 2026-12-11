import {
  computed,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  type MaybeRefOrGetter,
} from 'vue'
import type { TableConfig } from './useTableConfig'
import type { PaginationConfig, TableColumn, TableRowKey } from '../types'
import { cloneData } from '../../../utils/data'
import { notifyObserver } from '../../../core/observer'

export interface TableQueryContext<Q> {
  page: number
  pageSize: number
  query: Readonly<Q>
  signal: AbortSignal
}

export interface TableQueryResult<T extends object> {
  data: readonly T[]
  total: number
}

export interface UseTableQueryOptions<T extends object, Q extends object> {
  request: (context: TableQueryContext<Q>) => Promise<TableQueryResult<T>>
  initialQuery: Q
  columns?: MaybeRefOrGetter<TableColumn<T>[] | undefined>
  config?: MaybeRefOrGetter<TableConfig<T> | undefined>
  rowKey?: TableRowKey<T>
  initialPage?: number
  pageSize?: number
  immediate?: boolean
  onError?: (error: unknown) => void
  onSuccess?: (result: TableQueryResult<T>) => void
}

interface TableQueryProps<T extends object> {
  data: T[]
  loading: boolean
  columns: TableColumn<T>[] | undefined
  rowKey: TableRowKey<T>
  config: Omit<TableConfig<T>, 'pagination'> & {
    pagination: PaginationConfig & {
      enabled: true
      remote: true
      page: number
      pageSize: number
      total: number
    }
  }
}

const positiveInteger = (
  value: number | undefined,
  fallback: number
): number =>
  Number.isFinite(value) ? Math.max(1, Math.floor(value!)) : fallback

/**
 * Remote table controller with latest-request-wins cancellation and ready-to-bind props.
 */
export function useTableQuery<
  T extends object,
  Q extends object = Record<string, unknown>,
>(options: UseTableQueryOptions<T, Q>) {
  const data = shallowRef<T[]>([])
  const loading = ref(false)
  const error = shallowRef<unknown>()
  const total = ref(0)
  const initialQuery = cloneData(options.initialQuery)
  const page = ref(positiveInteger(options.initialPage, 1))
  const pageSize = ref(positiveInteger(options.pageSize, 20))
  const query = shallowRef<Q>(cloneData(initialQuery))
  let requestVersion = 0
  let stopTransport: (() => void) | undefined
  let disposed = false

  // eslint-disable-next-line complexity -- Request version, abort and validation guards form one atomic transition.
  const execute = async (): Promise<boolean> => {
    if (disposed) return false
    const version = ++requestVersion
    const isCurrent = () => version === requestVersion
    const previous = stopTransport
    const request = new AbortController()
    // 同时结束调用方的等待并通知 transport；即使 transport 忽略 signal，旧结果也不会发布。
    const stopped = new Promise<void>(resolve => {
      stopTransport = () => {
        resolve()
        request.abort()
      }
    })
    try {
      previous?.()
      // abort 与公开状态的同步观察器均可重入；只允许当前请求继续发布状态。
      if (!isCurrent()) return false
      loading.value = true
      if (!isCurrent()) return false
      error.value = undefined
      if (!isCurrent()) return false
      const result = await Promise.race([
        stopped,
        options.request({
          page: page.value,
          pageSize: pageSize.value,
          query: cloneData(query.value),
          signal: request.signal,
        }),
      ])
      if (!isCurrent()) return false
      if (
        !result ||
        !Array.isArray(result.data) ||
        !Number.isFinite(result.total)
      ) {
        throw new TypeError(
          '[C_Table] request 必须返回 { data: T[], total: number }'
        )
      }
      data.value = cloneData([...result.data])
      if (!isCurrent()) return false
      total.value = Math.max(0, Math.floor(result.total))
      if (!isCurrent()) return false
      // 已确认没有记录时，直接复位刷新位置，无需再请求一次空页。
      if (total.value === 0 && data.value.length === 0 && page.value !== 1) {
        page.value = 1
        if (!isCurrent()) return false
      }
      notifyObserver(() =>
        options.onSuccess?.({ data: data.value, total: total.value })
      )
      return isCurrent()
    } catch (cause) {
      if (!isCurrent()) return false
      error.value = cause
      if (isCurrent()) notifyObserver(() => options.onError?.(cause))
      return false
    } finally {
      if (isCurrent()) {
        stopTransport = undefined
        loading.value = false
      }
    }
  }

  const setQuery = async (
    next: Partial<Q> | ((current: Readonly<Q>) => Q),
    reload = true
  ): Promise<boolean> => {
    if (disposed) return false
    const version = requestVersion
    const updated = cloneData(
      typeof next === 'function'
        ? next(query.value)
        : ({ ...query.value, ...next } as Q)
    )
    if (version !== requestVersion) return false
    query.value = updated
    if (version !== requestVersion) return false
    page.value = 1
    if (version !== requestVersion) return false
    if (reload) return execute()
    cancel()
    return true
  }

  const handlePaginationChange = async (
    nextPage: number,
    nextPageSize: number
  ): Promise<boolean> => {
    if (disposed) return false
    const version = requestVersion
    page.value = positiveInteger(nextPage, page.value)
    if (version !== requestVersion) return false
    pageSize.value = positiveInteger(nextPageSize, pageSize.value)
    if (version !== requestVersion) return false
    return execute()
  }

  const resetQuery = (reload = true) => setQuery(() => initialQuery, reload)

  const tableProps = computed<TableQueryProps<T>>(() => {
    const base = toValue(options.config) ?? {}
    const basePagination =
      typeof base.pagination === 'object' ? base.pagination : {}
    return {
      data: data.value,
      loading: loading.value,
      columns: toValue(options.columns),
      rowKey: options.rowKey ?? ('id' as TableRowKey<T>),
      config: {
        ...base,
        pagination: {
          ...basePagination,
          enabled: true,
          remote: true,
          page: page.value,
          pageSize: pageSize.value,
          total: total.value,
        },
      },
    }
  })

  const bindings = computed<
    TableQueryProps<T> & { onPaginationChange: typeof handlePaginationChange }
  >(() => ({
    ...tableProps.value,
    onPaginationChange: handlePaginationChange,
  }))

  const cancel = () => {
    const version = ++requestVersion
    const previous = stopTransport
    stopTransport = undefined
    previous?.()
    if (version === requestVersion) loading.value = false
  }

  if (options.immediate !== false) onMounted(() => void execute())
  onScopeDispose(() => {
    disposed = true
    cancel()
  })

  return {
    data,
    loading,
    error,
    total,
    page,
    pageSize,
    query,
    tableProps,
    execute,
    reload: execute,
    setQuery,
    resetQuery,
    handlePaginationChange,
    bindings,
    cancel,
  }
}
