/*
 * @Description: 表格分页逻辑 Hook
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 */

import { computed, ref, toValue, watch, type ComputedRef, type Ref } from 'vue'
import { NPagination, type PaginationProps } from 'naive-ui'
import type { DataRecord, PaginationConfig } from '../types'

interface PaginationRenderInfo {
  itemCount?: number
  startIndex: number
  endIndex: number
}

export interface UsePaginationOptions<T extends object = DataRecord> {
  /** 数据源 - 支持函数、Ref 或 ComputedRef */
  data: (() => T[]) | Ref<T[]> | ComputedRef<T[]>
  /** 分页配置 */
  config: Ref<PaginationConfig | null> | ComputedRef<PaginationConfig | null>
  /** 事件触发器 */
  emit?: (event: 'pagination-change', page: number, pageSize: number) => void
}

export interface UsePaginationReturn<T extends object = DataRecord> {
  currentPage: Ref<number>
  currentPageSize: Ref<number>
  paginatedData: ComputedRef<T[]>
  paginationConfig: ComputedRef<PaginationProps | null>
  handlePageChange: (page: number) => void
  handlePageSizeChange: (pageSize: number) => void
  resetToFirstPage: () => void
  getTotalPages: () => number
}

const DEFAULT_PAGE_SIZE = 10
const DEFAULT_PAGE_SIZES = [10, 20, 50, 100]

// 旧版 Naive 会为省略区间生成全部选项，沿用其经典分页。
const supportsNumberedPager =
  'showQuickJumpDropdown' in (NPagination.props ?? {})

function normalizePositiveInteger(value: number | undefined, fallback: number) {
  if (!Number.isFinite(value) || (value ?? 0) <= 0) return fallback
  return Math.max(1, Math.trunc(value!))
}

function renderPageRange(info: PaginationRenderInfo) {
  return (info.itemCount ?? 0) > 0
    ? `第 ${info.startIndex + 1}-${info.endIndex + 1} 条`
    : '暂无数据'
}

function getPagerPresentation(
  pagination: PaginationConfig,
  numbered: boolean,
  hasMultiplePages: boolean
) {
  const appearance = {
    showSizePicker: pagination.showSizePicker ?? true,
    showQuickJumper: pagination.showQuickJumper ?? true,
    pageSizes: pagination.pageSizes ?? DEFAULT_PAGE_SIZES,
    simple: pagination.simple ?? false,
    size: pagination.size ?? ('medium' as const),
    suffix: renderPageRange,
  }
  if (!numbered) return appearance
  return {
    ...appearance,
    showQuickJumper: appearance.showQuickJumper && hasMultiplePages,
    simple: false,
    pageSlot: 7,
    showQuickJumpDropdown: false,
    suffix: undefined,
  }
}

/** Local and remote pagination with stable controlled-state synchronization. */
export function usePagination<T extends object = DataRecord>(
  options: UsePaginationOptions<T>
): UsePaginationReturn<T> {
  const { data, config, emit } = options
  const currentPage = ref(1)
  const currentPageSize = ref(DEFAULT_PAGE_SIZE)

  const dataSource = computed(() => {
    const source = toValue(data)
    return Array.isArray(source) ? source : []
  })

  const itemCount = computed(() => {
    const pagination = config.value
    if (pagination?.remote) {
      return Math.max(
        0,
        Math.trunc(pagination.total ?? dataSource.value.length)
      )
    }
    return dataSource.value.length
  })

  const getTotalPages = () => {
    if (!config.value?.enabled) return 1
    return Math.max(1, Math.ceil(itemCount.value / currentPageSize.value))
  }

  const handlePageChange = (page: number) => {
    const nextPage = Math.min(
      normalizePositiveInteger(page, 1),
      getTotalPages()
    )
    if (currentPage.value === nextPage) return
    currentPage.value = nextPage
    emit?.('pagination-change', nextPage, currentPageSize.value)
  }

  const handlePageSizeChange = (pageSize: number) => {
    const nextPageSize = normalizePositiveInteger(pageSize, DEFAULT_PAGE_SIZE)
    if (currentPageSize.value === nextPageSize) return
    currentPageSize.value = nextPageSize
    currentPage.value = 1
    emit?.('pagination-change', 1, nextPageSize)
  }

  const resetToFirstPage = () => handlePageChange(1)

  const paginatedData = computed(() => {
    const pagination = config.value
    if (!pagination?.enabled || pagination.remote) return dataSource.value

    const start = (currentPage.value - 1) * currentPageSize.value
    return dataSource.value.slice(start, start + currentPageSize.value)
  })

  const paginationConfig = computed<PaginationProps | null>(() => {
    const pagination = config.value
    if (!pagination?.enabled) return null
    const numbered = supportsNumberedPager && pagination.variant === 'numbered'
    const total = itemCount.value
    if (
      numbered &&
      total === 0 &&
      (!pagination.remote || pagination.total != null)
    )
      return null

    return {
      // 远程页可以先于总数恢复，分页条只展示当前总数能够表示的范围。
      page: Math.min(currentPage.value, getTotalPages()),
      pageSize: currentPageSize.value,
      itemCount: total,
      ...getPagerPresentation(
        pagination,
        numbered,
        total > currentPageSize.value
      ),
      prefix: (info: PaginationRenderInfo) => `共 ${info.itemCount ?? 0} 条`,
      'onUpdate:page': handlePageChange,
      'onUpdate:pageSize': handlePageSizeChange,
    }
  })

  watch(
    [() => config.value?.page, () => config.value?.pageSize],
    ([page, pageSize]) => {
      currentPageSize.value = normalizePositiveInteger(
        pageSize,
        DEFAULT_PAGE_SIZE
      )
      const requested = normalizePositiveInteger(page, 1)
      const pagination = config.value
      // 恢复远程页时，总数可能还没返回。当前页的数据条数不能用来推断总页数。
      currentPage.value =
        pagination?.enabled &&
        pagination.remote &&
        (pagination.total == null || itemCount.value === 0)
          ? requested
          : Math.min(requested, getTotalPages())
    },
    { immediate: true }
  )

  watch(
    [
      () => (config.value?.remote ? config.value.total : itemCount.value),
      currentPageSize,
    ],
    ([count], [previousCount]) => {
      // 仅在收到总数后纠正页码。已知总数缩减至零时仍回到第一页。
      if (
        config.value?.remote &&
        (count == null || (count === 0 && previousCount === 0))
      )
        return
      handlePageChange(currentPage.value)
    }
  )

  return {
    currentPage,
    currentPageSize,
    paginatedData,
    paginationConfig,
    handlePageChange,
    handlePageSizeChange,
    resetToFirstPage,
    getTotalPages,
  }
}
