import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  type ComponentPublicInstance,
} from 'vue'
import type { DataTableRowKey } from '../tableSurfaceTypes'
import type { DataRecord } from '../types'
import { rowAtOffset, variableRowOffsets } from './tableGeometry'

export interface SurfaceRow {
  row: DataRecord
  key: DataTableRowKey
  level: number
  branch: boolean
}

interface WindowOptions {
  rows: () => SurfaceRow[]
  height: () => number
  headerHeight: () => number
  minRowHeight: () => number | undefined
  rowHeight: () => ((row: DataRecord, index: number) => number) | undefined
  enabled: () => boolean
  hasDetails: () => boolean
  detailVisible: (row: SurfaceRow) => boolean
}

/** Fixed-height rows use arithmetic; only variable rows need prefix positions. */
export function useSurfaceWindow(options: WindowOptions) {
  const scrollTop = ref(0)
  const measuredDetails = shallowRef(new Map<DataTableRowKey, number>())
  const detailElements = new Map<Element, DataTableRowKey>()
  let observer: ResizeObserver | undefined
  const rowHeight = computed(() => Math.max(20, options.minRowHeight() ?? 30))
  const windowing = computed(() => options.enabled() && options.height() > 0)

  function heightForEntry(entry: SurfaceRow, index: number) {
    const requested = options.rowHeight()?.(entry.row, index)
    return typeof requested === 'number' && Number.isFinite(requested)
      ? Math.max(rowHeight.value, requested)
      : rowHeight.value
  }

  const offsets = computed(() => {
    if (!windowing.value || (!options.rowHeight() && !options.hasDetails()))
      return undefined
    const rows = options.rows()
    return variableRowOffsets(rows.length, index => {
      const entry = rows[index]!
      const detailHeight = options.detailVisible(entry)
        ? (measuredDetails.value.get(entry.key) ?? rowHeight.value * 3)
        : 0
      return heightForEntry(entry, index) + detailHeight
    })
  })
  const offsetForRow = (index: number) =>
    offsets.value?.[index] ?? index * rowHeight.value
  const visibleRows = computed(() => {
    const count = options.rows().length
    if (!windowing.value) return { start: 0, end: count }
    const overscan = 6
    const offset = Math.max(0, scrollTop.value - options.headerHeight())
    const rowAt = (target: number) =>
      offsets.value
        ? rowAtOffset(offsets.value, target)
        : Math.floor(target / rowHeight.value)
    return {
      start: Math.min(count, Math.max(0, rowAt(offset) - overscan)),
      end: Math.min(count, rowAt(offset + options.height()) + overscan + 1),
    }
  })

  function measureDetails(entries: ResizeObserverEntry[]) {
    let heights: Map<DataTableRowKey, number> | undefined
    for (const { target, contentRect } of entries) {
      const key = detailElements.get(target)
      const { height } = contentRect
      if (
        key === undefined ||
        height <= 0 ||
        measuredDetails.value.get(key) === height
      )
        continue
      heights ??= new Map(measuredDetails.value)
      heights.set(key, height)
    }
    if (heights) measuredDetails.value = heights
  }

  function rememberExpansion(
    el: Element | ComponentPublicInstance | null,
    key: DataTableRowKey
  ) {
    if (!el) {
      for (const [node, owner] of detailElements) {
        if (owner !== key) continue
        observer?.unobserve?.(node)
        detailElements.delete(node)
      }
      return
    }
    if (!windowing.value || typeof ResizeObserver === 'undefined') return
    if (!(el instanceof Element) || detailElements.get(el) === key) return
    observer ??= new ResizeObserver(measureDetails)
    detailElements.set(el, key)
    observer.observe(el)
  }

  onBeforeUnmount(() => {
    observer?.disconnect()
    detailElements.clear()
  })

  return {
    windowing,
    visibleRows,
    offsetForRow,
    heightForEntry,
    rememberExpansion,
    setScrollTop: (top: number) => {
      scrollTop.value = top
    },
  }
}
