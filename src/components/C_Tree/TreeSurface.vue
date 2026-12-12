<template>
  <div
    ref="root"
    class="c-tree-surface"
    :class="{ 'c-tree-surface--lines': props.showLine }"
    :style="{
      '--c-tree-row-height': rowCssHeight,
      '--c-tree-row-padding': props.themeOverrides?.nodeWrapperPadding,
    }"
    role="tree"
    :aria-multiselectable="props.multiple || undefined"
    @keydown="onKeydown"
  >
    <slot
      v-if="!visible.length"
      name="empty"
    >
      <div class="c-tree-empty">{{ t('transfer.empty') }}</div>
    </slot>
    <FixedSizeList
      v-else-if="props.virtualScroll"
      ref="list"
      :data="visible"
      :height="viewport"
      width="100%"
      :item-size="rowHeight"
      :total="visible.length"
      @item-rendered="keepKeyboardEntry"
    >
      <template #default="{ index, style }">
        <RenderRow
          :row="visible[index]"
          :row-style="style"
        />
      </template>
    </FixedSizeList>
    <template v-else>
      <RenderRow
        v-for="row in visible"
        :key="row.key"
        :row="row"
      />
    </template>
  </div>
</template>

<script setup lang="ts" generic="T extends object">
  import {
    computed,
    h,
    mergeProps,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    watch,
    type CSSProperties,
    type FunctionalComponent,
  } from 'vue'
  import { ElCheckbox, FixedSizeList } from 'element-plus'
  import C_Icon from '../C_Icon/index.vue'
  import { treePresetIcon } from './presetIcons'
  import { useComponentLocale } from '../../component-config'
  import type { DropInfo, TreeKey, TreeScrollTo, TreeUpdateMeta } from './types'
  import type { TreeSurfaceExpose, TreeSurfaceProps } from './surfaceTypes'
  import {
    buildTreeChecks,
    indexTreeRows,
    projectChecked,
    type TreeRow,
  } from './treeSurfaceModel'

  defineOptions({ name: 'TreeSurface' })
  const props = withDefaults(defineProps<TreeSurfaceProps<T>>(), {
    selectable: true,
    cancelable: true,
    keyboard: true,
    showIrrelevantNodes: true,
    expandOnDragenter: true,
    animated: true,
  })
  const emit = defineEmits<{
    'update:expandedKeys': [
      keys: TreeKey[],
      options: Array<T | null>,
      meta: TreeUpdateMeta<T, 'expand' | 'collapse' | 'filter'>,
    ]
    'update:selectedKeys': [
      keys: TreeKey[],
      options: Array<T | null>,
      meta: TreeUpdateMeta<T, 'select' | 'unselect'>,
    ]
    'update:checkedKeys': [
      keys: TreeKey[],
      options: Array<T | null>,
      meta: TreeUpdateMeta<T, 'check' | 'uncheck'>,
    ]
    'update:indeterminateKeys': [keys: TreeKey[], options: Array<T | null>]
  }>()
  const { t } = useComponentLocale()
  const root = ref<HTMLElement>()
  const list = shallowRef<InstanceType<typeof FixedSizeList>>()
  const viewport = ref(320)
  const rowCssHeight = computed(
    () => props.themeOverrides?.nodeHeight ?? '34px'
  )
  const rowHeight = computed(() => Number.parseFloat(rowCssHeight.value) || 34)
  let observer: ResizeObserver | undefined

  onMounted(() => {
    if (!root.value || typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(([entry]) => {
      viewport.value = Math.max(
        rowHeight.value,
        entry.contentRect.height || 320
      )
    })
    observer.observe(root.value)
  })
  onBeforeUnmount(() => observer?.disconnect())

  const index = computed(() => indexTreeRows(props))
  const expandSet = computed(() => new Set(props.expandedKeys))
  const selection = computed(() => new Set(props.selectedKeys))
  const checkState = computed(() =>
    buildTreeChecks(index.value.all, props.checkedKeys, Boolean(props.cascade))
  )
  const indeterminate = computed(
    () => new Set(props.indeterminateKeys ?? checkState.value.partial)
  )
  const loading = ref(new Set<TreeKey>())

  function call<A extends unknown[]>(
    handler: ((...args: A) => void) | ((...args: A) => void)[] | undefined,
    ...args: A
  ) {
    if (typeof handler === 'function') handler(...args)
    else handler?.forEach(callback => callback(...args))
  }

  const relevant = computed(() => {
    const matches = new Set<TreeKey>()
    const ancestors = new Set<TreeKey>()
    if (!props.pattern) return { matches, ancestors }
    const { pattern } = props
    const normalized = pattern.toLocaleLowerCase()
    for (const row of index.value.all) {
      const matched = props.filter
        ? props.filter(pattern, row.node)
        : String(Reflect.get(row.node, props.labelField) ?? '')
            .toLocaleLowerCase()
            .includes(normalized)
      if (!matched) continue
      matches.add(row.key)
      for (
        let { parent } = row;
        parent && !ancestors.has(parent.key);
        parent = parent.parent
      )
        ancestors.add(parent.key)
    }
    return { matches, ancestors }
  })

  const isExpanded = (row: TreeRow<T>) => expandSet.value.has(row.key)
  const visible = computed(() => {
    const rows: TreeRow<T>[] = []
    const pending = [...index.value.roots].reverse()
    const filtered = props.pattern && props.showIrrelevantNodes === false
    const { matches, ancestors } = relevant.value
    while (pending.length) {
      const row = pending.pop()!
      if (filtered && !matches.has(row.key) && !ancestors.has(row.key)) continue
      rows.push(row)
      if (isExpanded(row))
        for (let child = row.children.length - 1; child >= 0; child--)
          pending.push(row.children[child])
    }
    return rows
  })
  const visiblePositions = computed(
    () => new Map(visible.value.map((row, position) => [row.key, position]))
  )
  const optionsFor = (keys: readonly TreeKey[]) =>
    keys.map(key => index.value.rows.get(key)?.node ?? null)
  const expanding = new Map<TreeKey, object>()

  let beforeFilter: TreeKey[] | undefined
  watch(
    [() => props.pattern, relevant],
    ([pattern, { ancestors }]) => {
      if (!pattern && !beforeFilter) return
      if (pattern && !beforeFilter) beforeFilter = [...props.expandedKeys]
      const keys = [...new Set([...(beforeFilter ?? []), ...ancestors])]
      if (!pattern) beforeFilter = undefined
      if (
        keys.length === props.expandedKeys.length &&
        keys.every(key => expandSet.value.has(key))
      )
        return
      emit('update:expandedKeys', keys, optionsFor(keys), {
        action: 'filter',
        node: null,
      })
    },
    { immediate: true }
  )

  function updateExpanded(row: TreeRow<T>, opened: boolean) {
    let keys = props.expandedKeys.filter(key => key !== row.key)
    if (opened) {
      if (props.accordion)
        keys = keys.filter(
          key => index.value.rows.get(key)?.parent !== row.parent
        )
      keys.push(row.key)
    }
    const meta = {
      action: opened ? ('expand' as const) : ('collapse' as const),
      node: row.node,
    }
    emit('update:expandedKeys', keys, optionsFor(keys), meta)
  }

  async function setExpanded(row: TreeRow<T>, opened: boolean) {
    if (!row.expandable || row.disabled) return
    if (!opened || row.children.length || !props.onLoad) {
      expanding.delete(row.key)
      loading.value.delete(row.key)
      updateExpanded(row, opened)
      return
    }
    if (expanding.has(row.key)) return
    const ticket = {}
    expanding.set(row.key, ticket)
    loading.value.add(row.key)
    try {
      const result = await props.onLoad(row.node)
      const current = index.value.rows.get(row.key)
      if (result !== false && current && expanding.get(row.key) === ticket)
        updateExpanded(current, true)
    } finally {
      if (expanding.get(row.key) === ticket) {
        expanding.delete(row.key)
        loading.value.delete(row.key)
      }
    }
  }

  function select(row: TreeRow<T>) {
    if (
      row.disabled ||
      props.selectable === false ||
      Reflect.get(row.node, 'selectable') === false
    )
      return
    const selected = selection.value.has(row.key)
    if (selected && props.cancelable === false) return
    const keys = selected
      ? props.selectedKeys.filter(key => key !== row.key)
      : props.multiple
        ? [...props.selectedKeys, row.key]
        : [row.key]
    emit('update:selectedKeys', keys, optionsFor(keys), {
      action: selected ? 'unselect' : 'select',
      node: row.node,
    })
  }

  function check(row: TreeRow<T>) {
    if (
      !props.checkable ||
      row.checkDisabled ||
      (!props.allowCheckingNotLoaded &&
        row.expandable &&
        !row.children.length &&
        props.onLoad)
    )
      return
    const next = new Set(checkState.value.checked)
    const checked = !next.has(row.key)
    const pending = [row]
    while (pending.length) {
      const child = pending.pop()!
      if (child.checkDisabled) continue
      if (checked) next.add(child.key)
      else next.delete(child.key)
      if (props.cascade)
        for (let index = child.children.length - 1; index >= 0; index--)
          pending.push(child.children[index])
    }
    // Strip ancestors before normalization so an unchecked descendant stays unchecked.
    if (props.cascade)
      for (let { parent } = row; parent; parent = parent.parent)
        next.delete(parent.key)
    const updated = buildTreeChecks(
      index.value.all,
      [...next],
      Boolean(props.cascade)
    )
    const keys = projectChecked(
      updated.checked,
      index.value.rows,
      props.cascade ? (props.checkStrategy ?? 'all') : 'all'
    )
    const partialKeys = [...updated.partial]
    emit('update:checkedKeys', keys, optionsFor(keys), {
      action: checked ? 'check' : 'uncheck',
      node: row.node,
    })
    emit('update:indeterminateKeys', partialKeys, optionsFor(partialKeys))
  }

  const focused = ref<TreeKey>()
  const keyboardEntry = computed(() =>
    focused.value === undefined
      ? 0
      : (visiblePositions.value.get(focused.value) ?? 0)
  )
  function keepKeyboardEntry(start: number, end: number, firstVisible: number) {
    // 虚拟滚动回收焦点行后，给新窗口保留 Tab 入口，滚动本身不抢焦点。
    if (keyboardEntry.value < start || keyboardEntry.value > end)
      focused.value = visible.value[firstVisible]?.key
  }

  function activateRow(row: TreeRow<T>) {
    if (row.disabled) return
    focused.value = row.key
    const behavior =
      props.overrideDefaultNodeClickBehavior?.({ option: row.node }) ??
      'default'
    if (behavior === 'none') return
    if (behavior === 'toggleSelect') return select(row)
    if (behavior === 'toggleCheck') return check(row)
    if (behavior === 'toggleExpand')
      return void setExpanded(row, !isExpanded(row))
    select(row)
    if (props.expandOnClick) void setExpanded(row, !isExpanded(row))
    if (
      typeof props.checkOnClick === 'function'
        ? props.checkOnClick(row.node)
        : props.checkOnClick
    )
      check(row)
  }

  function onRowClick(row: TreeRow<T>, event: MouseEvent) {
    const { target } = event
    if (!(target instanceof Element)) return
    // 最近的交互边界决定点击归属；匹配行本身即可停止向外层祖先查找。
    const owner = target.closest(
      '.c-tree-row,[role="tree"],[role="treeitem"],button,input,textarea,select,a,label,[role="button"],[contenteditable]:not([contenteditable="false"]),[tabindex]'
    )
    if (owner !== event.currentTarget) return
    activateRow(row)
  }

  function ownsKeyboardRow(target: EventTarget | null): target is HTMLElement {
    return (
      target instanceof HTMLElement &&
      target.getAttribute('role') === 'treeitem' &&
      target.closest('[role="tree"]') === root.value
    )
  }

  function mountedRow(position: number) {
    // 普通树按可见顺序平铺，直接索引子元素即可；虚拟树只查当前渲染窗口。
    if (!props.virtualScroll) {
      const element = root.value?.children.item(position)
      return element instanceof HTMLElement ? element : undefined
    }
    const matches = root.value?.querySelectorAll<HTMLElement>(
      `[data-tree-position="${position}"]`
    )
    for (const element of matches ?? [])
      if (ownsKeyboardRow(element)) return element
  }

  function scrollToIndex(position: number, behavior?: ScrollBehavior) {
    if (position < 0 || position >= visible.value.length) return
    if (props.virtualScroll) list.value?.scrollToItem(position, 'smart')
    else mountedRow(position)?.scrollIntoView?.({ block: 'nearest', behavior })
  }

  function focusAt(position: number) {
    const row = visible.value[position]
    if (!row) return
    focused.value = row.key
    scrollToIndex(position)
    void nextTick(() => mountedRow(position)?.focus())
  }

  function moveAlongBranch(
    row: TreeRow<T>,
    position: number,
    forward: boolean
  ) {
    if (row.expandable && isExpanded(row) !== forward) {
      void setExpanded(row, forward)
      return
    }
    if (forward) {
      if (visible.value[position + 1]?.parent === row) focusAt(position + 1)
    } else if (row.parent) {
      const parent = visiblePositions.value.get(row.parent.key)
      if (parent !== undefined) focusAt(parent)
    }
  }

  const rowKeys = new Map<string, (row: TreeRow<T>, position: number) => void>([
    ['ArrowDown', (_, position) => focusAt(position + 1)],
    ['ArrowUp', (_, position) => focusAt(position - 1)],
    ['Home', () => focusAt(0)],
    ['End', () => focusAt(visible.value.length - 1)],
    ['ArrowRight', (row, position) => moveAlongBranch(row, position, true)],
    ['ArrowLeft', (row, position) => moveAlongBranch(row, position, false)],
    ['Enter', activateRow],
    [' ', row => (props.checkable ? check(row) : select(row))],
  ])

  function onKeydown(event: KeyboardEvent) {
    if (props.keyboard === false || event.defaultPrevented || event.isComposing)
      return
    const { target } = event
    if (!ownsKeyboardRow(target)) return
    const position = Number(target.dataset.treePosition)
    const row = visible.value[position]
    const action = rowKeys.get(event.key)
    if (!row || !action) return
    event.preventDefault()
    // 方向键可长按连续移动；单次按住 Enter 或空格只提交一次。
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) return
    action(row, position)
  }

  const drag = shallowRef<TreeRow<T>>()
  const drop = shallowRef<{
    key: TreeKey
    position: DropInfo['dropPosition']
  }>()
  function dropTarget(
    row: TreeRow<T>,
    event: DragEvent,
    phase: 'drag' | 'drop'
  ) {
    if (
      !drag.value ||
      row.disabled ||
      !(event.currentTarget instanceof HTMLElement)
    )
      return
    for (
      let parent: TreeRow<T> | undefined = row;
      parent;
      parent = parent.parent
    )
      if (parent.key === drag.value.key) return
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const fraction = height ? (event.clientY - top) / height : 0.5
    const position =
      fraction <= 0.25 ? 'before' : fraction >= 0.75 ? 'after' : 'inside'
    const allowed = props.allowDrop
      ? props.allowDrop({ dropPosition: position, node: row.node, phase })
      : position !== 'inside' ||
        row.expandable ||
        Array.isArray(props.getChildren(row.node))
    if (!allowed) return
    return { key: row.key, position } as const
  }

  function dragBindings(row: TreeRow<T>) {
    return {
      draggable: props.draggable && !row.disabled,
      onDragstart: (event: DragEvent) => {
        if (row.disabled) return
        drag.value = row
        event.dataTransfer?.setData('text/plain', String(row.key))
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
        call(props.onDragstart, { node: row.node, event })
      },
      onDragenter: (event: DragEvent) => {
        call(props.onDragenter, { node: row.node, event })
        if (
          props.expandOnDragenter !== false &&
          dropTarget(row, event, 'drag')?.position === 'inside' &&
          !isExpanded(row)
        )
          void setExpanded(row, true)
      },
      onDragover: (event: DragEvent) => {
        const target = dropTarget(row, event, 'drag')
        if (target) event.preventDefault()
        drop.value = target
        call(props.onDragover, { node: row.node, event })
      },
      onDragleave: (event: DragEvent) => {
        if (drop.value?.key === row.key) drop.value = undefined
        call(props.onDragleave, { node: row.node, event })
      },
      onDragend: (event: DragEvent) => {
        drag.value = drop.value = undefined
        call(props.onDragend, { node: row.node, event })
      },
      onDrop: (event: DragEvent) => {
        const target = dropTarget(row, event, 'drop')
        const source = drag.value
        drag.value = drop.value = undefined
        if (!target || !source) return
        event.preventDefault()
        call(props.onDrop, {
          node: row.node,
          dragNode: source.node,
          dropPosition: target.position,
          event,
        })
      },
    }
  }

  const RenderRow: FunctionalComponent<{
    row: TreeRow<T>
    rowStyle?: CSSProperties
  }> = ({ row, rowStyle }) => {
    const selected = selection.value.has(row.key)
    const checked = checkState.value.checked.has(row.key)
    const expanded = isExpanded(row)
    const partial = indeterminate.value.has(row.key)
    const position = visiblePositions.value.get(row.key)
    const context = { option: row.node, checked, selected }
    const label = String(Reflect.get(row.node, props.labelField) ?? '')
    const checkbox =
      props.checkable &&
      h(ElCheckbox, {
        modelValue: checked,
        tabindex: props.keyboard ? -1 : undefined,
        indeterminate: partial,
        disabled:
          row.checkDisabled ||
          Boolean(
            !props.allowCheckingNotLoaded &&
            row.expandable &&
            !row.children.length &&
            props.onLoad
          ),
        ariaLabel: label,
        'onUpdate:modelValue': () => check(row),
      })
    return h(
      'div',
      mergeProps(
        {
          class: [
            'c-tree-row',
            {
              'is-expanded': expanded,
              'is-selected': selected,
              'is-disabled': row.disabled,
              'is-matched': relevant.value.matches.has(row.key),
              'is-block': props.blockNode,
              'is-full-line': props.blockLine,
              'is-ellipsis': props.ellipsis,
              [`is-drop-${drop.value?.position}`]: drop.value?.key === row.key,
            },
          ],
          role: 'treeitem',
          'data-tree-position': position,
          'aria-level': row.level,
          'aria-expanded': row.expandable ? expanded : undefined,
          'aria-selected': props.selectable === false ? undefined : selected,
          'aria-checked': props.checkable
            ? partial
              ? 'mixed'
              : checked
            : undefined,
          'aria-disabled': row.disabled || undefined,
          tabindex:
            props.keyboard === false
              ? undefined
              : position === keyboardEntry.value
                ? 0
                : -1,
          style: {
            ...rowStyle,
            '--c-tree-indent': `${(row.level - 1) * (props.indent ?? 22)}px`,
          },
          onFocus: () => {
            focused.value = row.key
          },
          onClick: (event: MouseEvent) => onRowClick(row, event),
        },
        props.draggable ? dragBindings(row) : {},
        props.nodeProps?.({ option: row.node }) ?? {}
      ),
      [
        row.expandable
          ? h(
              'button',
              {
                type: 'button',
                class: 'c-tree-switcher',
                tabindex: -1,
                disabled: row.disabled || loading.value.has(row.key),
                'aria-label': expanded
                  ? t('tree.collapseAll')
                  : t('tree.expandAll'),
                onClick: (event: MouseEvent) => {
                  event.stopPropagation()
                  void setExpanded(row, !expanded)
                },
              },
              [
                props.renderSwitcherIcon?.({
                  expanded,
                  selected,
                  option: row.node,
                }) ??
                  h(C_Icon, {
                    ...treePresetIcon('mdi:chevron-right'),
                    size: 16,
                    class: [
                      'c-tree-chevron',
                      {
                        'is-open': expanded,
                        'is-animated': props.animated !== false,
                      },
                    ],
                  }),
              ]
            )
          : h('span', {
              class: 'c-tree-switcher-spacer',
              'aria-hidden': 'true',
            }),
        props.checkboxPlacement !== 'right' && checkbox,
        props.renderPrefix(context),
        h('span', { class: 'c-tree-content' }, [props.renderLabel(context)]),
        props.renderSuffix(context),
        props.checkboxPlacement === 'right' && checkbox,
      ]
    )
  }
  RenderRow.props = ['row', 'rowStyle']

  watch(
    () => props.pattern,
    () => {
      focused.value = undefined
    }
  )
  const scrollTo: TreeScrollTo = (
    value: Parameters<TreeScrollTo>[0] | number,
    y?: number
  ) => {
    const element = root.value?.parentElement
    if (typeof value === 'number') {
      if (props.virtualScroll) list.value?.scrollTo(y ?? 0)
      else element?.scrollTo?.(value, y ?? 0)
    } else if ('key' in value)
      scrollToIndex(visiblePositions.value.get(value.key) ?? -1, value.behavior)
    else if ('index' in value) scrollToIndex(value.index, value.behavior)
    else if ('position' in value)
      scrollToIndex(
        value.position === 'top' ? 0 : visible.value.length - 1,
        value.behavior
      )
    else if (props.virtualScroll) list.value?.scrollTo(value.top ?? 0)
    else element?.scrollTo?.(value)
  }
  const expose: TreeSurfaceExpose<T> = {
    getCheckedData: () => {
      const keys = [...checkState.value.checked]
      return { keys, options: optionsFor(keys) }
    },
    getIndeterminateData: () => {
      const keys = [...indeterminate.value]
      return { keys, options: optionsFor(keys) }
    },
    scrollTo,
  }
  defineExpose(expose)
</script>

<style scoped>
  .c-tree-surface {
    min-width: 0;
  }
  .c-tree-row {
    display: flex;
    box-sizing: border-box;
    align-items: center;
    gap: 5px;
    min-width: 0;
    min-height: var(--c-tree-row-height, 34px);
    padding: var(--c-tree-row-padding, 0);
    padding-inline: calc(4px + var(--c-tree-indent)) 6px;
    border-radius: var(--c-theme-radius);
    color: var(--c-theme-text-1);
    cursor: pointer;
  }
  .c-tree-row:not(.is-full-line) {
    width: max-content;
    max-width: 100%;
  }
  .c-tree-row:not(.is-block) .c-tree-content {
    flex: 0 1 auto;
  }
  .c-tree-row:hover {
    background: var(--c-theme-bg-hover);
  }
  .c-tree-row.is-selected,
  .c-tree-row.is-drop-inside {
    background: var(--el-color-primary-light-9);
  }
  .c-tree-row.is-drop-before {
    box-shadow: inset 0 2px var(--el-color-primary);
  }
  .c-tree-row.is-drop-after {
    box-shadow: inset 0 -2px var(--el-color-primary);
  }
  .c-tree-row.is-disabled {
    opacity: 0.55;
    cursor: default;
  }
  .c-tree-row:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }
  .c-tree-row.is-matched .c-tree-content {
    color: var(--el-color-primary);
  }
  .c-tree-row .el-checkbox {
    margin: 0;
    height: auto;
    flex-shrink: 0;
  }
  .c-tree-content {
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .c-tree-switcher,
  .c-tree-switcher-spacer {
    display: inline-grid;
    place-items: center;
    flex: 0 0 20px;
    width: 20px;
    height: 22px;
  }
  .c-tree-switcher {
    padding: 0;
    border: 0;
    border-radius: var(--c-theme-radius-sm);
    background: transparent;
    color: currentColor;
    cursor: pointer;
  }
  .c-tree-switcher:hover {
    background: var(--c-theme-bg-active);
  }
  .c-tree-chevron.is-animated {
    transition: transform 140ms ease;
  }
  .c-tree-chevron.is-open {
    transform: rotate(90deg);
  }
  .c-tree-surface--lines .c-tree-row {
    background-image: linear-gradient(
      var(--c-theme-border),
      var(--c-theme-border)
    );
    background-size: 1px 100%;
    background-repeat: no-repeat;
    background-position: var(--c-tree-indent) 0;
  }
  .c-tree-surface--lines .c-tree-row[aria-level='1'] {
    background-image: none;
  }
  .c-tree-empty {
    padding: 20px;
    text-align: center;
    color: var(--c-theme-text-3);
  }
  @media (prefers-reduced-motion: reduce) {
    .c-tree-chevron.is-animated {
      transition: none;
    }
  }
</style>
