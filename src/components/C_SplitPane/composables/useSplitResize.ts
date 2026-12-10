import {
  ref,
  computed,
  nextTick,
  onDeactivated,
  onMounted,
  onUnmounted,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import {
  clampSplitSize,
  finiteSize,
  getSplitBounds,
  normalizeGutterSize,
} from '../constraints'
import type { CollapseTarget, SplitDirection } from '../types'
import { startSplitPointer } from './splitPointer'

interface UseSplitResizeOptions {
  containerRef: Ref<HTMLElement | null>
  direction: Ref<SplitDirection>
  size?: MaybeRefOrGetter<number | undefined>
  defaultSize: MaybeRefOrGetter<number>
  minSize: MaybeRefOrGetter<number>
  maxSize: MaybeRefOrGetter<number>
  minFirstSize?: MaybeRefOrGetter<number>
  minSecondSize?: MaybeRefOrGetter<number>
  gutterSize?: MaybeRefOrGetter<number>
  disabled: Ref<boolean>
  collapsible: Ref<boolean>
  step: MaybeRefOrGetter<number>
  interruptMotion?: () => number | undefined
  onUpdateSize?: (size: number) => void
  onResize?: (firstSize: number, secondSize: number) => void
  onCollapse?: (target: CollapseTarget) => void
  onExpand?: (target: CollapseTarget) => void
  onDragStart?: (size: number) => void
  onDragEnd?: (size: number) => void
}

function keySize(
  key: string,
  direction: SplitDirection,
  step: number,
  current: number,
  bounds: { min: number; max: number }
) {
  if (key === 'Home') return bounds.min
  if (key === 'End') return bounds.max
  const decrease = direction === 'horizontal' ? 'ArrowLeft' : 'ArrowUp'
  const increase = direction === 'horizontal' ? 'ArrowRight' : 'ArrowDown'
  if (key === decrease) return current - step
  if (key === increase) return current + step
  return undefined
}

/** Manage percentage state, physical panel limits and accessible resizing without table coupling. */
export function useSplitResize(options: UseSplitResizeOptions) {
  const { containerRef, direction, disabled, collapsible } = options
  const containerLength = ref(0)
  const gutterSize = computed(() =>
    normalizeGutterSize(toValue(options.gutterSize))
  )
  const availableLength = computed(() =>
    Math.max(0, containerLength.value - gutterSize.value)
  )
  const bounds = computed(() =>
    getSplitBounds({
      minSize: toValue(options.minSize),
      maxSize: toValue(options.maxSize),
      minFirstSize: toValue(options.minFirstSize) ?? 0,
      minSecondSize: toValue(options.minSecondSize) ?? 0,
      availableLength: availableLength.value,
    })
  )
  const internalSize = ref(
    clampSplitSize(
      toValue(options.defaultSize),
      bounds.value.min,
      bounds.value.max
    )
  )
  const controlled = computed(() => toValue(options.size) !== undefined)
  const rawSize = computed(() =>
    controlled.value
      ? finiteSize(toValue(options.size), 50)
      : internalSize.value
  )
  const collapsedTarget = computed<CollapseTarget | null>(() => {
    if (!collapsible.value) return null
    return rawSize.value === 0
      ? 'first'
      : rawSize.value === 100
        ? 'second'
        : null
  })
  const panelSize = computed(() =>
    collapsedTarget.value
      ? collapsedTarget.value === 'first'
        ? 0
        : 100
      : clampSplitSize(rawSize.value, bounds.value.min, bounds.value.max)
  )
  const isDragging = ref(false)
  const isFirstCollapsed = computed(() => collapsedTarget.value === 'first')
  const isSecondCollapsed = computed(() => collapsedTarget.value === 'second')
  const initialSize = panelSize.value
  const defaultRestoreSize = finiteSize(toValue(options.defaultSize), 50)
  let lastExpandedSize =
    initialSize > 0 && initialSize < 100
      ? initialSize
      : clampSplitSize(
          defaultRestoreSize > 0 && defaultRestoreSize < 100
            ? defaultRestoreSize
            : 50,
          bounds.value.min,
          bounds.value.max
        )
  let stopGesture: (() => void) | undefined
  let priorPressDragged = false
  let currentPressDragged = false
  let observer: ResizeObserver | undefined

  const applySize = (next: number) => {
    if (next === rawSize.value) return
    if (!controlled.value) internalSize.value = next
    options.onUpdateSize?.(next)
  }

  const requestSize = (size: number, allowCollapse = false) => {
    if (!Number.isFinite(size)) return
    applySize(
      allowCollapse
        ? size
        : clampSplitSize(size, bounds.value.min, bounds.value.max)
    )
  }

  watch(
    [panelSize, collapsedTarget],
    ([size, target], [previousSize, before]) => {
      // 禁用折叠时，0 和 100 也是普通尺寸，不能覆盖展开时的恢复比例。
      if (size > 0 && size < 100) lastExpandedSize = size
      if (before !== target) {
        if (before) options.onExpand?.(before)
        if (target) options.onCollapse?.(target)
      }
      if (size !== previousSize) options.onResize?.(size, 100 - size)
    },
    { flush: 'sync' }
  )

  watch(
    bounds,
    () => {
      if (!collapsedTarget.value) requestSize(panelSize.value)
    },
    { flush: 'sync' }
  )
  watch([disabled, direction], () => stopGesture?.(), { flush: 'sync' })
  watch(
    collapsible,
    () => {
      if (!collapsedTarget.value) requestSize(panelSize.value)
    },
    { flush: 'sync' }
  )

  const measure = () => {
    const element = containerRef.value
    if (!element) return
    const rect = element.getBoundingClientRect()
    containerLength.value =
      direction.value === 'horizontal' ? rect.width : rect.height
  }
  watch(direction, measure, { flush: 'post' })
  onMounted(() => {
    measure()
    if (typeof ResizeObserver !== 'undefined' && containerRef.value) {
      observer = new ResizeObserver(measure)
      observer.observe(containerRef.value)
    }
  })

  const collapse = (target: CollapseTarget = 'first') => {
    if (!collapsible.value || collapsedTarget.value === target) return
    requestSize(target === 'first' ? 0 : 100, true)
  }
  const expand = () => {
    if (collapsedTarget.value) requestSize(lastExpandedSize)
  }
  const toggle = (target: CollapseTarget = 'first') => {
    if (collapsedTarget.value === target) expand()
    else collapse(target)
  }
  const resetSize = () =>
    requestSize(finiteSize(toValue(options.defaultSize), 50))
  const setSize = (size: number) => requestSize(size)

  const handlePointerDown = (
    event: PointerEvent,
    target: HTMLElement | null
  ) => {
    if (
      !target ||
      disabled.value ||
      stopGesture ||
      event.button !== 0 ||
      !event.isPrimary
    )
      return
    measure()
    if (!availableLength.value) return
    priorPressDragged = currentPressDragged
    currentPressDragged = false
    const startSize = panelSize.value
    let dragOrigin = startSize
    let previousRequestedSize: number | undefined
    stopGesture = startSplitPointer(event, target, {
      direction: direction.value,
      onStart: () => {
        currentPressDragged = true
        isDragging.value = true
        options.onDragStart?.(startSize)
      },
      onDelta: delta => {
        const length = availableLength.value
        if (!length) return
        // 首帧从正在显示的位置接手，避免跳到折叠动画的终点。
        if (previousRequestedSize === undefined)
          dragOrigin = options.interruptMotion?.() ?? startSize
        const { min, max } = bounds.value
        const next = clampSplitSize(
          dragOrigin + (delta / length) * 100,
          min,
          max
        )
        // 受控方没有采纳尺寸时，相邻两个相同的请求只发一次。
        if (next === previousRequestedSize) return
        previousRequestedSize = next
        applySize(next)
      },
      onEnd: dragged => {
        isDragging.value = false
        stopGesture = undefined
        if (!dragged) return
        // 受控面板的最后一次回写要等父级更新后才能读取。
        const notify = () => options.onDragEnd?.(panelSize.value)
        if (controlled.value) void nextTick(notify)
        else notify()
      },
    })
  }

  const togglePrimary = () => {
    if (collapsedTarget.value) expand()
    else collapse('first')
  }
  const handleDoubleClick = () => {
    // 快速连续拖动也可能产生双击。只有两次点击都没有拖动才切换。
    if (!disabled.value && !priorPressDragged && !currentPressDragged)
      togglePrimary()
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if (disabled.value || event.target !== event.currentTarget) return
    if (event.key === 'Enter') {
      if (collapsible.value) {
        event.preventDefault()
        togglePrimary()
      }
      return
    }
    const step = Math.max(0, finiteSize(toValue(options.step), 2)) || 2
    const scale = event.shiftKey ? 10 : 1
    const next = keySize(
      event.key,
      direction.value,
      step * scale,
      panelSize.value,
      bounds.value
    )
    if (next === undefined) return
    event.preventDefault()
    requestSize(next)
  }
  const getPanelInfo = () => ({
    first: { size: panelSize.value, collapsed: isFirstCollapsed.value },
    second: { size: 100 - panelSize.value, collapsed: isSecondCollapsed.value },
  })
  // KeepAlive 只移除面板节点，当前拖动的 document 监听仍需显式释放。
  onDeactivated(() => stopGesture?.())
  onUnmounted(() => {
    stopGesture?.()
    observer?.disconnect()
  })

  return {
    panelSize,
    isDragging,
    collapsedTarget,
    isFirstCollapsed,
    isSecondCollapsed,
    bounds,
    gutterSize,
    handlePointerDown,
    handleDoubleClick,
    handleKeyDown,
    collapse,
    expand,
    toggle,
    resetSize,
    setSize,
    getPanelInfo,
  }
}
