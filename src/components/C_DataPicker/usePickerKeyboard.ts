import {
  nextTick,
  onScopeDispose,
  shallowRef,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import type { DataPickerValue } from './types'

type Navigation = {
  direction: 1 | -1
  ownsFocus: () => boolean
}

type PendingRow = {
  key: DataPickerValue
  ownsFocus: Navigation['ownsFocus']
}

/** 候选焦点归当前面板拥有；行节点来自公开 rowProps，虚拟滚动使用公开 scrollTo。 */
export function usePickerKeyboard<T extends object>(options: {
  rows: () => readonly T[]
  loading: () => boolean
  enabled: () => boolean
  key: (row: T) => DataPickerValue
  selectable: (row: T) => boolean
  selected: (row: T) => boolean
  choose: (row: T) => void
  reveal: (row: T) => void
  immediate: () => boolean
}) {
  const active = shallowRef<DataPickerValue>()
  const nodes = new Map<DataPickerValue, HTMLElement>()
  let disposed = false
  let pendingRow: PendingRow | undefined
  let pendingNavigation: Navigation | undefined
  const focus = (target: PendingRow, node: HTMLElement) => {
    if (pendingRow !== target || !node.isConnected || !options.enabled()) return
    pendingRow = undefined
    if (!target.ownsFocus()) {
      if (active.value === target.key) active.value = undefined
      return
    }
    node.focus({ preventScroll: true })
    node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  function move(navigation: Navigation): boolean | undefined {
    const { direction, ownsFocus } = navigation
    if (disposed || !options.enabled() || !ownsFocus()) return
    const candidates = options.rows().filter(options.selectable)
    if (!candidates.length) {
      pendingNavigation = options.loading() ? navigation : undefined
      return pendingNavigation !== undefined
    }
    pendingNavigation = undefined
    const current = candidates.findIndex(
      row => options.key(row) === active.value
    )
    const index =
      current < 0
        ? direction > 0
          ? 0
          : candidates.length - 1
        : Math.max(0, Math.min(candidates.length - 1, current + direction))
    const row = candidates[index]
    const key = options.key(row)
    const target = { key, ownsFocus }
    pendingRow = target
    active.value = key
    // 已挂载行只做 nearest 可见性调整；跨虚拟窗口才按身份请求挂载。
    if (!nodes.get(key)?.isConnected) options.reveal(row)
    void nextTick(() => {
      const node = nodes.get(key)
      if (node) focus(target, node)
    })
    return true
  }
  function navigate(direction: 1 | -1, origin: HTMLElement) {
    const root = origin.getRootNode()
    if (!('activeElement' in root) || root.activeElement !== origin) return
    const document = origin.ownerDocument
    return move({
      direction,
      // 虚拟滚动可能卸载原行。焦点自然落回 body 时，可继续到目标行。
      ownsFocus: () =>
        root.activeElement === origin ||
        (!origin.isConnected && document.activeElement === document.body),
    })
  }
  watch(
    [options.rows, options.enabled],
    () => {
      active.value = undefined
      pendingRow = undefined
      nodes.clear()
      if (!options.enabled()) pendingNavigation = undefined
      const navigation = pendingNavigation
      if (navigation && options.rows().length) {
        void nextTick(() => {
          if (pendingNavigation !== navigation) return
          pendingNavigation = undefined
          move(navigation)
        })
      }
    },
    { flush: 'pre' }
  )
  watch(
    options.loading,
    loading => {
      // 本轮查询结束时没有可导航结果，清除按键，避免下一次搜索跳走焦点。
      if (
        !loading &&
        pendingNavigation &&
        !options.rows().some(options.selectable)
      )
        pendingNavigation = undefined
    },
    { flush: 'sync' }
  )
  onScopeDispose(() => {
    disposed = true
    pendingRow = undefined
    pendingNavigation = undefined
    nodes.clear()
  })
  function rowProps(row: T) {
    if (!options.enabled()) return {}
    const key = options.key(row)
    return {
      tabindex: -1,
      'data-picker-active': active.value === key ? '' : undefined,
      'aria-selected': options.selected(row),
      'aria-disabled': !options.selectable(row),
      ref: (instance: Element | ComponentPublicInstance | null) => {
        if (!(instance instanceof HTMLElement)) {
          nodes.delete(key)
          return
        }
        nodes.set(key, instance)
        const target = pendingRow
        if (target?.key === key) void nextTick(() => focus(target, instance))
      },
      onFocus: (event: FocusEvent) => {
        if (event.target === event.currentTarget) active.value = key
      },
      onClick: (event: MouseEvent) => {
        if (
          !options.immediate() ||
          event.defaultPrevented ||
          !(event.target instanceof Element)
        )
          return
        // 单元格里的链接、按钮、单选框拥有自己的事件，不能触发第二次提交。
        if (
          event.target.closest(
            'a,button,input,select,textarea,label,[role="button"],[role="radio"],[role="checkbox"],[contenteditable="true"]'
          )
        )
          return
        options.choose(row)
      },
      onKeydown: (event: KeyboardEvent) => {
        if (
          event.target !== event.currentTarget ||
          !(event.target instanceof HTMLElement) ||
          event.isComposing ||
          event.defaultPrevented
        )
          return
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          event.stopPropagation()
          navigate(event.key === 'ArrowDown' ? 1 : -1, event.target)
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          event.stopPropagation()
          options.choose(row)
        }
      },
    }
  }
  return { rowProps, navigate }
}
