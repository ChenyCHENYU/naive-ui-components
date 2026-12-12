import {
  computed,
  defineComponent,
  h,
  mergeProps,
  onBeforeUnmount,
  ref,
  shallowRef,
  type HTMLAttributes,
  type PropType,
  type VNode,
  type VNodeChild,
} from 'vue'
import {
  ElButton,
  ElCheckbox,
  ElEmpty,
  ElPopover,
  ElRadio,
  type PopoverInstance,
} from 'element-plus'
import type { DataRecord } from '../types'
import { isRowClick } from '../composables/rowActivation'
import type {
  DataTableBaseColumn,
  DataTableColumn,
  DataTableCreateSummary,
  DataTableFilterState,
  DataTableRowKey,
  DataTableSortState,
  PaginationProps,
  SortOrder,
  TableLayout,
  TableResize,
  TableScrollOptions,
  TableThemeOverrides,
} from '../tableSurfaceTypes'
import {
  columnWidth,
  rowAtOffset,
  tableGeometry,
  type TableColumnCell,
} from './tableGeometry'
import TablePagination from './TablePagination'
import {
  useSurfaceWindow,
  type SurfaceRow as RowEntry,
} from './useSurfaceWindow'

type FilterValue = string | number
type SortState = DataTableSortState | DataTableSortState[] | null

function fixedValue(value: DataTableFilterState[string]) {
  return Array.isArray(value) ? value : value == null ? [] : [value]
}

function nextSortOrder(
  column: DataTableBaseColumn,
  order: SortOrder
): SortOrder {
  return column.customNextSortOrder
    ? column.customNextSortOrder(order)
    : order === 'ascend'
      ? 'descend'
      : order === 'descend'
        ? false
        : 'ascend'
}

function tableEvent<Args extends unknown[]>(): (...args: Args) => true {
  return () => true
}

// WebKit does not expose a layout box for <col>. Measure a native track within
// its own row group (isolated from body rowspans), only at merged-header drag start.
function measureColumnTrack(table: HTMLTableElement, index: number) {
  const group = table.ownerDocument.createElement('tbody')
  const row = group.insertRow()
  for (let left = index; left > 0; left -= 1000)
    row.insertCell().colSpan = Math.min(1000, left)
  const track = row.insertCell()
  table.appendChild(group)
  try {
    return track.getBoundingClientRect().width
  } finally {
    group.remove()
  }
}

function resizeStartWidth(event: PointerEvent, cell: TableColumnCell) {
  const heading = (event.currentTarget as HTMLElement).parentElement
  if (cell.end - cell.start === 1)
    return heading?.getBoundingClientRect().width || cell.width
  const table = heading?.closest('table')
  if (!table) return cell.width
  const track = table.querySelector('colgroup')?.children[cell.start]
  return (
    track?.getBoundingClientRect().width ||
    measureColumnTrack(table, cell.start) ||
    cell.width
  )
}

function markOccupiedColumns(
  until: Map<number, number>,
  start: number,
  end: number,
  nextRow: number
) {
  for (let column = start; column < end; column++) until.set(column, nextRow)
}

function cellSpan(
  column: DataTableColumn & Pick<DataTableBaseColumn, 'colSpan' | 'rowSpan'>,
  span: 'rowSpan' | 'colSpan',
  entry: RowEntry,
  index: number
) {
  return column[span]?.(entry.row, index) ?? 1
}

function columnTitle<
  C extends { title?: string | ((column: C) => VNodeChild) },
>(column: C) {
  return typeof column.title === 'function'
    ? column.title(column)
    : column.title
}

const labels = {
  expand: '展开',
  collapse: '收起',
  select: '选择当前行',
  selectAll: '选择当前页',
  resize: '调整列宽',
  filter: '筛选',
}

export default defineComponent({
  name: 'TableSurface',
  inheritAttrs: false,
  props: {
    columns: { type: Array as PropType<DataTableColumn[]>, required: true },
    data: { type: Array as PropType<DataRecord[]>, required: true },
    rowKey: {
      type: Function as PropType<(row: DataRecord) => DataTableRowKey>,
      required: true,
    },
    rowProps: Function as PropType<
      (row: DataRecord, index: number) => HTMLAttributes | undefined
    >,
    rowClassName: [String, Function] as PropType<
      string | ((row: DataRecord, index: number) => string)
    >,
    renderCell: Function as PropType<
      (
        value: unknown,
        row: DataRecord,
        column: DataTableBaseColumn
      ) => VNodeChild
    >,
    tableLayout: { type: String as PropType<TableLayout>, default: 'auto' },
    themeOverrides: Object as PropType<TableThemeOverrides>,
    onUnstableColumnResize: Function as PropType<TableResize>,
    bordered: Boolean,
    striped: Boolean,
    singleLine: { type: Boolean, default: true },
    size: { type: String, default: 'medium' },
    flexHeight: Boolean,
    loading: Boolean,
    showHeader: { type: Boolean, default: true },
    maxHeight: [Number, String],
    minHeight: [Number, String],
    scrollX: [Number, String],
    virtualScroll: Boolean,
    virtualScrollX: Boolean,
    minRowHeight: Number,
    viewportSize: Object as PropType<{ width: number; height: number }>,
    emptyDescription: String,
    heightForRow: Function as PropType<
      (row: DataRecord, index: number) => number
    >,
    checkedRowKeys: {
      type: Array as PropType<DataTableRowKey[]>,
      default: () => [],
    },
    expandedRowKeys: {
      type: Array as PropType<DataTableRowKey[]>,
      default: () => [],
    },
    childrenKey: String,
    indent: { type: Number, default: 16 },
    renderExpandIcon: Function as PropType<
      (state: { expanded: boolean; rowData: DataRecord }) => VNodeChild
    >,
    expandOnClick: Boolean,
    summary: Function as PropType<DataTableCreateSummary>,
    summaryPlacement: {
      type: String as PropType<'top' | 'bottom'>,
      default: 'bottom',
    },
    pagination: [Object, Boolean] as PropType<PaginationProps | false>,
  },
  emits: {
    'update:sorter': tableEvent<[state: SortState]>(),
    'update:filters':
      tableEvent<[state: DataTableFilterState, column?: DataTableBaseColumn]>(),
    'update:checked-row-keys': tableEvent<
      [
        keys: DataTableRowKey[],
        rows: DataRecord[],
        metadata: {
          row?: DataRecord
          action: 'check' | 'uncheck' | 'checkAll' | 'uncheckAll'
        },
      ]
    >(),
    'update:expanded-row-keys': tableEvent<[keys: DataTableRowKey[]]>(),
    'update:page': tableEvent<[page: number]>(),
    'update:page-size': tableEvent<[size: number]>(),
  },
  setup(props, { emit, attrs, slots, expose }) {
    const body = ref<HTMLElement>()
    const header = ref<HTMLElement>()
    const scrollLeft = ref(0)
    const viewportHeight = computed(
      () =>
        props.viewportSize?.height ||
        (typeof props.maxHeight === 'number' ? props.maxHeight : 600)
    )
    const viewportWidth = computed(() => props.viewportSize?.width ?? 0)
    const resizing = shallowRef<{ key: DataTableRowKey; width: number }>()
    const geometry = computed(() =>
      tableGeometry(props.columns, resizing.value)
    )
    const canvasWidth = computed(() => {
      const width = props.scrollX
      if (typeof width !== 'number' || !resizing.value) return width
      const cell = geometry.value.leaves.find(
        leaf => leaf.key === resizing.value?.key
      )
      const original =
        typeof cell?.column.width === 'number'
          ? cell.column.width
          : resizing.value.width
      return width + resizing.value.width - original
    })
    const checked = computed(() => new Set(props.checkedRowKeys))
    const expanded = computed(() => new Set(props.expandedRowKeys))
    const order = shallowRef<SortState>()
    const filters = shallowRef<DataTableFilterState>({})
    const openFilter = shallowRef<DataTableRowKey>()
    let releaseResize: (() => void) | undefined
    const entries = computed(() => {
      const result: RowEntry[] = []
      const visit = (rows: DataRecord[], level: number) => {
        for (const row of rows) {
          const key = props.rowKey(row)
          const children = props.childrenKey
            ? row[props.childrenKey]
            : undefined
          const branch = Array.isArray(children) && children.length > 0
          result.push({ row, key, level, branch })
          if (branch && expanded.value.has(key)) visit(children, level + 1)
        }
      }
      visit(props.data, 0)
      return result
    })
    const treeColumn = computed(() => {
      const { leaves } = geometry.value
      return (
        leaves.find(({ column }) => 'tree' in column && column.tree)?.key ??
        leaves.find(({ column }) => !column.type)?.key
      )
    })
    const expandColumn = computed(
      () =>
        geometry.value.leaves.find(({ column }) => column.type === 'expand')
          ?.column
    )
    const selectableRows = computed(() => {
      const selection = geometry.value.leaves.find(
        ({ column }) => column.type === 'selection'
      )?.column
      return selection?.type === 'selection'
        ? entries.value.filter(({ row }) => !selection.disabled?.(row))
        : []
    })

    const selectionCount = computed(() => {
      const keys = checked.value
      if (!keys.size) return 0
      return selectableRows.value.reduce(
        (count, row) => count + Number(keys.has(row.key)),
        0
      )
    })

    function canShowDetail(entry: RowEntry) {
      const column = expandColumn.value
      return (
        column?.type === 'expand' && column.expandable?.(entry.row) !== false
      )
    }

    function showsDetail(entry: RowEntry) {
      return expanded.value.has(entry.key) && canShowDetail(entry)
    }

    const {
      windowing,
      visibleRows,
      offsetForRow,
      heightForEntry,
      rememberExpansion,
      setScrollTop,
    } = useSurfaceWindow({
      rows: () => entries.value,
      height: () => viewportHeight.value,
      headerHeight: () => header.value?.offsetHeight ?? 0,
      minRowHeight: () => props.minRowHeight,
      rowHeight: () => props.heightForRow,
      enabled: () =>
        props.virtualScroll &&
        !geometry.value.leaves.some(
          ({ column }) => 'rowSpan' in column && column.rowSpan
        ),
      hasDetails: () => Boolean(expandColumn.value && expanded.value.size),
      detailVisible: showsDetail,
    })

    const summaries = computed(() => {
      const result = props.summary?.(props.data)
      return result ? (Array.isArray(result) ? result : [result]) : []
    })

    onBeforeUnmount(() => releaseResize?.())

    function onScroll(event: Event) {
      const el = event.currentTarget as HTMLElement
      // Disabled windows do not subscribe to the offsets; re-enabling uses the current position.
      setScrollTop(el.scrollTop)
      scrollLeft.value = el.scrollLeft
    }

    function updateOrder(value: SortState) {
      order.value = value
      emit('update:sorter', value)
    }
    function currentOrder(column: DataTableBaseColumn): SortOrder {
      if (column.sortOrder !== undefined) return column.sortOrder
      if (order.value === undefined) return column.defaultSortOrder ?? false
      const states = Array.isArray(order.value) ? order.value : [order.value]
      return (
        states.find(state => state?.columnKey === column.key)?.order ?? false
      )
    }
    function sort(key: DataTableRowKey, next: SortOrder) {
      const cell = geometry.value.leaves.find(item => item.key === key)
      if (!cell || cell.column.type || 'children' in cell.column) return
      const { sorter } = cell.column
      const state = { columnKey: key, order: next, sorter }
      if (sorter && typeof sorter === 'object') {
        const states = geometry.value.leaves.flatMap(({ column }) =>
          !column.type &&
          !('children' in column) &&
          column.key !== key &&
          column.sorter &&
          typeof column.sorter === 'object' &&
          currentOrder(column)
            ? [
                {
                  columnKey: column.key,
                  order: currentOrder(column),
                  sorter: column.sorter,
                },
              ]
            : []
        )
        updateOrder(next ? [...states, state] : states)
      } else updateOrder(next ? state : null)
    }
    function filter(
      value: DataTableFilterState | null,
      column?: DataTableBaseColumn
    ) {
      filters.value = value ?? {}
      emit('update:filters', filters.value, column)
    }
    function currentFilters(column: DataTableBaseColumn) {
      for (const value of [column.filterOptionValues, column.filterOptionValue])
        if (value !== undefined) return fixedValue(value)
      return fixedValue(
        Object.prototype.hasOwnProperty.call(filters.value, column.key)
          ? filters.value[column.key]
          : (column.defaultFilterOptionValues ??
              column.defaultFilterOptionValue)
      )
    }
    function page(value: number) {
      const { pagination } = props
      if (pagination) {
        const callback = pagination['onUpdate:page'] ?? pagination.onUpdatePage
        callback?.(value)
        emit('update:page', value)
      }
    }
    function changePageSize(value: number) {
      const { pagination } = props
      if (!pagination) return
      const callback =
        pagination['onUpdate:pageSize'] ?? pagination.onUpdatePageSize
      callback?.(value)
      emit('update:page-size', value)
    }
    function scrollTopForRow(el: HTMLElement, index: number) {
      if (windowing.value) return offsetForRow(index)
      const row = el.querySelector<HTMLElement>(
        `tr[data-row-position="${index}"]`
      )
      if (!row) return offsetForRow(index)
      return (
        el.scrollTop +
        row.getBoundingClientRect().top -
        el.getBoundingClientRect().top -
        (header.value?.offsetHeight ?? 0)
      )
    }
    function scrollTo(options: TableScrollOptions) {
      const el = body.value
      if (!el) return
      const index =
        options.key === undefined
          ? options.index
          : entries.value.findIndex(row => row.key === options.key)
      let { top } = options
      if (index !== undefined && index >= 0) top = scrollTopForRow(el, index)
      if (options.position)
        top = options.position === 'top' ? 0 : el.scrollHeight
      el.scrollTo({ top, left: options.left, behavior: options.behavior })
    }
    expose({
      page,
      sort,
      filter,
      clearFilters: () => filter(null),
      clearSorter: () => updateOrder(null),
      scrollTo,
    })

    function toggleSelection(
      entry: RowEntry,
      selected: boolean,
      multiple: boolean
    ) {
      const keys = new Set(multiple ? checked.value : [])
      if (selected) keys.add(entry.key)
      else keys.delete(entry.key)
      emit(
        'update:checked-row-keys',
        [...keys],
        entries.value.filter(({ key }) => keys.has(key)).map(({ row }) => row),
        { row: entry.row, action: selected ? 'check' : 'uncheck' }
      )
    }
    function selectPage(selected: boolean) {
      const keys = new Set(checked.value)
      for (const entry of selectableRows.value) {
        if (selected) keys.add(entry.key)
        else keys.delete(entry.key)
      }
      emit(
        'update:checked-row-keys',
        [...keys],
        entries.value.filter(({ key }) => keys.has(key)).map(({ row }) => row),
        { action: selected ? 'checkAll' : 'uncheckAll' }
      )
    }
    function expand(key: DataTableRowKey) {
      const keys = new Set(expanded.value)
      if (keys.has(key)) keys.delete(key)
      else keys.add(key)
      emit('update:expanded-row-keys', [...keys])
    }

    function beginResize(
      event: PointerEvent,
      column: DataTableBaseColumn,
      cell: TableColumnCell
    ) {
      if (event.button !== 0 || releaseResize) return
      event.preventDefault()
      event.stopPropagation()
      const { pointerId } = event
      const origin = event.clientX
      const width = resizeStartWidth(event, cell) ?? 0
      if (!width) return
      const min = Number.parseFloat(String(column.minWidth ?? 24))
      const max = Number.parseFloat(String(column.maxWidth ?? Infinity))
      function update(event: PointerEvent) {
        const next = width + event.clientX - origin
        const limited = Math.min(max, Math.max(min, next))
        resizing.value = { key: cell.key, width: limited }
        return { next, limited }
      }
      function move(event: PointerEvent) {
        if (event.pointerId === pointerId) update(event)
      }
      function cancel(event: PointerEvent) {
        if (event.pointerId === pointerId) cleanup()
      }
      function cleanup() {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', finish)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('blur', cleanup)
        resizing.value = undefined
        releaseResize = undefined
      }
      function finish(event: PointerEvent) {
        if (event.pointerId !== pointerId) return
        const { next, limited } = update(event)
        try {
          props.onUnstableColumnResize?.(next, limited, column, key =>
            key === cell.key ? limited : geometry.value.widthByKey.get(key)
          )
        } finally {
          cleanup()
        }
      }
      releaseResize = cleanup
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', finish)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('blur', cleanup)
    }

    function renderFilter(column: DataTableBaseColumn) {
      const values = currentFilters(column)
      const active = values.length > 0
      const choose = (value: FilterValue, selected: boolean) => {
        const next = new Set(column.filterMultiple === false ? [] : values)
        if (selected) next.add(value)
        else next.delete(value)
        filter(
          {
            ...filters.value,
            [column.key]:
              column.filterMultiple === false
                ? ([...next][0] ?? null)
                : [...next],
          },
          column
        )
      }
      const show = openFilter.value === column.key
      let popover: PopoverInstance | null = null
      const hide = () => popover?.hide()
      return h(
        ElPopover,
        {
          trigger: 'click',
          role: 'dialog',
          title: labels.filter,
          placement: 'bottom-start',
          ref: instance => {
            popover = instance as PopoverInstance | null
          },
          onBeforeEnter: () => {
            openFilter.value = column.key
          },
          onBeforeLeave: () => {
            if (openFilter.value === column.key) openFilter.value = undefined
          },
        },
        {
          reference: () =>
            h(
              'button',
              {
                type: 'button',
                class: ['c-table-surface__icon', { 'is-active': active }],
                'aria-label': labels.filter,
              },
              column.renderFilter?.({ active, show }) ??
                column.renderFilterIcon?.({ active, show }) ??
                '▿'
            ),
          default: () =>
            column.renderFilterMenu
              ? column.renderFilterMenu({ hide })
              : h(
                  'div',
                  {
                    class: 'c-table-surface__filter-options',
                    style: {
                      display: 'flex',
                      flexDirection: 'column',
                      maxHeight: 'min(320px, 50vh)',
                      overflow: 'auto',
                    },
                  },
                  [
                    ...(column.filterOptions?.map(({ label, value }) =>
                      column.filterMultiple === false
                        ? h(
                            ElRadio,
                            {
                              key: value,
                              modelValue: values[0],
                              value,
                              'onUpdate:modelValue': () => {
                                choose(value, true)
                                hide()
                              },
                            },
                            { default: () => label }
                          )
                        : h(
                            ElCheckbox,
                            {
                              key: value,
                              modelValue: values.includes(value),
                              'onUpdate:modelValue': checked =>
                                choose(value, Boolean(checked)),
                            },
                            { default: () => label }
                          )
                    ) ?? []),
                    values.length
                      ? h(
                          ElButton,
                          {
                            size: 'small',
                            text: true,
                            onClick: () =>
                              filter(
                                { ...filters.value, [column.key]: null },
                                column
                              ),
                          },
                          { default: () => '清空' }
                        )
                      : null,
                  ]
                ),
        }
      )
    }

    function selectAllCheckbox() {
      const rows = selectableRows.value
      const count = selectionCount.value
      return h(ElCheckbox, {
        modelValue: rows.length > 0 && count === rows.length,
        indeterminate: count > 0 && count < rows.length,
        disabled: rows.length === 0,
        ariaLabel: labels.selectAll,
        'onUpdate:modelValue': value => selectPage(Boolean(value)),
      })
    }

    function sortButton(
      column: DataTableBaseColumn,
      title: VNodeChild,
      state: SortOrder
    ) {
      return h(
        'button',
        {
          type: 'button',
          class: ['c-table-surface__sort', { 'is-active': state }],
          onClick: () => sort(column.key, nextSortOrder(column, state)),
        },
        [
          title,
          column.renderSorter?.({ order: state }) ??
            column.renderSorterIcon?.({ order: state }) ??
            h(
              'span',
              { 'aria-hidden': true },
              state === 'ascend' ? '↑' : state === 'descend' ? '↓' : '↕'
            ),
        ]
      )
    }

    function renderHeader(cell: TableColumnCell, order: SortOrder | undefined) {
      const { column } = cell
      if (column.type === 'selection')
        return column.multiple === false ? '' : selectAllCheckbox()
      if (column.type === 'expand') return columnTitle(column)
      if ('children' in column) return columnTitle(column)
      const title = columnTitle(column)
      return [
        order === undefined ? title : sortButton(column, title, order),
        column.filterOptions?.length || column.renderFilterMenu
          ? renderFilter(column)
          : null,
        column.resizable
          ? h('span', {
              class: 'c-table-surface__resize',
              role: 'separator',
              'aria-label': labels.resize,
              'aria-orientation': 'vertical',
              onPointerdown: (event: PointerEvent) =>
                beginResize(event, column, cell),
            })
          : null,
      ]
    }

    function expandButton(entry: RowEntry) {
      const isExpanded = expanded.value.has(entry.key)
      return h(
        'button',
        {
          type: 'button',
          class: 'c-table-surface__icon c-table-surface__expand-button',
          'aria-expanded': isExpanded,
          'aria-label': isExpanded ? labels.collapse : labels.expand,
          onClick: (event: MouseEvent) => {
            event.stopPropagation()
            expand(entry.key)
          },
        },
        [
          props.renderExpandIcon?.({
            expanded: isExpanded,
            rowData: entry.row,
          }) ?? (isExpanded ? '−' : '+'),
        ]
      )
    }

    function selectionControl(
      column: Extract<DataTableColumn, { type: 'selection' }>,
      entry: RowEntry
    ) {
      const current = checked.value.has(entry.key)
      const common = {
        disabled: column.disabled?.(entry.row),
        ariaLabel: labels.select,
        onClick: (event: MouseEvent) => event.stopPropagation(),
      }
      return column.multiple === false
        ? h(ElRadio, {
            ...common,
            modelValue: current,
            value: true,
            'onUpdate:modelValue': () => toggleSelection(entry, true, false),
          })
        : h(ElCheckbox, {
            ...common,
            modelValue: current,
            'onUpdate:modelValue': value =>
              toggleSelection(entry, Boolean(value), true),
          })
    }

    function renderDataValue(
      column: DataTableBaseColumn,
      entry: RowEntry,
      index: number
    ) {
      const value = column.render
        ? column.render(entry.row, index)
        : renderRawValue(column, entry.row)

      return column.ellipsis
        ? h(
            'span',
            {
              class: 'c-table-surface__ellipsis',
              title:
                typeof value === 'string' &&
                (typeof column.ellipsis === 'boolean' ||
                  column.ellipsis.tooltip !== false)
                  ? value
                  : undefined,
            },
            [value]
          )
        : value
    }

    function bodyCell(cell: TableColumnCell, entry: RowEntry, index: number) {
      const { column } = cell
      if (column.type === 'selection') return selectionControl(column, entry)
      if (column.type === 'expand')
        return column.expandable?.(entry.row) === false
          ? null
          : expandButton(entry)
      if ('children' in column) return null
      const contents = renderDataValue(column, entry, index)
      if (!props.childrenKey || cell.key !== treeColumn.value) return contents
      return [
        h(
          'span',
          {
            class: 'c-table-surface__tree',
            style: { marginInlineStart: `${entry.level * props.indent}px` },
          },
          [entry.branch ? expandButton(entry) : null]
        ),
        contents,
      ]
    }

    function renderRawValue(column: DataTableBaseColumn, row: DataRecord) {
      const value = row[column.key]
      return props.renderCell
        ? props.renderCell(value, row, column)
        : String(value ?? '')
    }

    function renderSummary() {
      if (!summaries.value.length) return null
      const occupied = new Map<number, number>()
      const summaryRows = summaries.value.map((row, index) => {
        const cells = geometry.value.leaves.flatMap((cell, position) => {
          if ((occupied.get(position) ?? 0) > index) return []
          const summary = row[cell.key]
          const colspan = summary?.colSpan ?? 1
          const rowspan = summary?.rowSpan ?? 1
          if (colspan < 1 || rowspan < 1) return []
          markOccupiedColumns(
            occupied,
            position,
            position + colspan,
            index + rowspan
          )
          return h(
            'td',
            {
              'data-col-key': cell.key,
              colspan,
              rowspan,
              style: geometry.value.sticky(cell),
            },
            [summary?.value]
          )
        })
        return h('tr', { key: index, class: 'c-table-surface__summary' }, cells)
      })
      return h(
        props.summaryPlacement === 'top' ? 'tbody' : 'tfoot',
        { class: 'c-table-surface__foot' },
        summaryRows
      )
    }

    // Browser-resolved tracks (percentages or auto layout) cannot be located by numeric offsets.
    const hasExactTracks = computed(() => {
      const { leaves, offsets } = geometry.value
      return (
        props.tableLayout === 'fixed' &&
        canvasWidth.value === offsets[offsets.length - 1] &&
        leaves.every(
          ({ column, width }) => column.width != null && (width ?? 0) > 0
        )
      )
    })

    // Keep the same range object as long as a scroll does not cross a column.
    const columnWindow = computed<{ start: number; end: number } | undefined>(
      previous => {
        if (
          !props.virtualScrollX ||
          !viewportWidth.value ||
          !hasExactTracks.value
        )
          return
        const { offsets } = geometry.value
        const start = rowAtOffset(offsets, scrollLeft.value - 120)
        const right = scrollLeft.value + viewportWidth.value + 120
        const last = rowAtOffset(offsets, right)
        const end =
          last < offsets.length - 1 && offsets[last]! < right ? last + 1 : last
        return previous?.start === start && previous.end === end
          ? previous
          : { start, end }
      }
    )
    function isColumnVisible(cell: TableColumnCell) {
      const range = columnWindow.value
      return (
        !range ||
        !cell.width ||
        cell.fixed ||
        (cell.end > range.start && cell.start < range.end)
      )
    }

    const hasBodySpans = computed(() =>
      geometry.value.leaves.some(
        ({ column }) =>
          ('colSpan' in column && column.colSpan) ||
          ('rowSpan' in column && column.rowSpan)
      )
    )
    const bodyTracks = computed(() => {
      const { leaves } = geometry.value
      const range = columnWindow.value
      if (
        !range ||
        (range.start === 0 && range.end === leaves.length) ||
        hasBodySpans.value
      )
        return leaves
      // Full colgroup and header retain native sizing. A spacer covers each run
      // of omitted cells, respecting the HTML limit of 1000 columns per span.
      const tracks: (TableColumnCell | number)[] = []
      for (const cell of leaves) {
        if (isColumnVisible(cell)) tracks.push(cell)
        else {
          const gap = tracks[tracks.length - 1]
          if (typeof gap === 'number' && gap < 1000)
            tracks[tracks.length - 1] = gap + 1
          else tracks.push(1)
        }
      }
      return tracks
    })

    function renderTableCell(
      cell: TableColumnCell,
      entry: RowEntry,
      index: number,
      colspan: number,
      rowspan: number,
      ariaIndex: number | undefined
    ) {
      const { column } = cell
      return h(
        'td',
        mergeProps(
          {
            key: cell.key,
            colspan,
            rowspan,
            'data-col-key': 'key' in column ? column.key : undefined,
            'aria-colindex': ariaIndex,
            class: [
              'c-table-surface__cell',
              column.className,
              slotCellClass(column),
            ],
            style: { ...geometry.value.sticky(cell), textAlign: column.align },
          },
          { ...column.cellProps?.(entry.row, index) }
        ),
        [
          colspan > 1 || rowspan > 1 || isColumnVisible(cell)
            ? bodyCell(cell, entry, index)
            : null,
        ]
      )
    }

    function renderRowCells(
      entry: RowEntry,
      index: number,
      spanUntil: Map<number, number>
    ) {
      const tracks = bodyTracks.value
      const virtualColumns = tracks !== geometry.value.leaves
      const cells: VNode[] = []
      let coveredThrough = 0
      for (const cell of tracks) {
        if (typeof cell === 'number') {
          cells.push(
            h('td', {
              colspan: cell,
              'aria-hidden': 'true',
              class: 'c-table-surface__cell',
            })
          )
          continue
        }
        const position = cell.start
        if (position < coveredThrough || (spanUntil.get(position) ?? 0) > index)
          continue
        const colspan = cellSpan(cell.column, 'colSpan', entry, index)
        const rowspan = cellSpan(cell.column, 'rowSpan', entry, index)
        if (colspan <= 0 || rowspan <= 0) continue
        coveredThrough = position + colspan
        if (rowspan > 1)
          markOccupiedColumns(
            spanUntil,
            position,
            coveredThrough,
            index + rowspan
          )
        cells.push(
          renderTableCell(
            cell,
            entry,
            index,
            colspan,
            rowspan,
            virtualColumns ? position + 1 : undefined
          )
        )
      }
      return cells
    }

    function renderDataRow(entry: RowEntry, index: number, cells: VNode[]) {
      return h(
        'tr',
        mergeProps(
          {
            key: entry.key,
            'data-row-position': index,
            'aria-rowindex':
              index +
              (props.showHeader ? geometry.value.headers.length : 0) +
              1,
            onClick:
              props.expandOnClick && (entry.branch || expandColumn.value)
                ? (event: MouseEvent) => {
                    if (
                      isRowClick(event) &&
                      (entry.branch || canShowDetail(entry))
                    )
                      expand(entry.key)
                  }
                : undefined,
            class: [
              'c-table-surface__row',
              {
                'is-selected': checked.value.has(entry.key),
                'is-striped': props.striped && index % 2 === 1,
              },
              typeof props.rowClassName === 'function'
                ? props.rowClassName(entry.row, index)
                : props.rowClassName,
            ],
            style:
              windowing.value || props.heightForRow
                ? { height: `${heightForEntry(entry, index)}px` }
                : undefined,
          },
          { ...props.rowProps?.(entry.row, index) }
        ),
        cells
      )
    }

    function renderRows() {
      const { start, end } = visibleRows.value
      const { leaves } = geometry.value
      const rows = []
      const spanUntil = new Map<number, number>()
      const virtualSpace = (height: number, key: string) =>
        height > 0
          ? h(
              'tr',
              { key, class: 'c-table-surface__space', 'aria-hidden': 'true' },
              [
                h('td', {
                  colspan: leaves.length,
                  style: { height: `${height}px` },
                }),
              ]
            )
          : null
      rows.push(virtualSpace(offsetForRow(start), 'leading-space'))
      for (let index = start; index < end; index++) {
        const entry = entries.value[index]!
        rows.push(
          renderDataRow(entry, index, renderRowCells(entry, index, spanUntil))
        )
        if (expandColumn.value?.type === 'expand' && showsDetail(entry)) {
          rows.push(
            h(
              'tr',
              {
                key: `expanded/${typeof entry.key}/${String(entry.key)}`,
                class: 'c-table-surface__expanded',
                ref: el => rememberExpansion(el, entry.key),
              },
              [
                h('td', { colspan: leaves.length }, [
                  expandColumn.value.renderExpand(entry.row, index),
                ]),
              ]
            )
          )
        }
      }
      rows.push(
        virtualSpace(
          offsetForRow(entries.value.length) - offsetForRow(end),
          'trailing-space'
        )
      )
      return rows
    }

    function slotCellClass(column: DataTableColumn) {
      return column.type ? `c-table-surface__cell--${column.type}` : undefined
    }

    function renderBody() {
      return h(
        'tbody',
        { class: 'c-table-surface__body' },
        entries.value.length
          ? renderRows()
          : h('tr', [
              h(
                'td',
                {
                  colspan: geometry.value.leaves.length,
                  class: 'c-table-surface__empty',
                },
                [
                  !props.loading
                    ? (slots.empty?.() ??
                      h(ElEmpty, {
                        imageSize: 48,
                        description: props.emptyDescription,
                      }))
                    : null,
                ]
              ),
            ])
      )
    }

    function renderTable() {
      const { headers, leaves, sticky } = geometry.value
      return h(
        'table',
        {
          class: 'c-table-surface__table',
          'aria-colcount': props.virtualScrollX ? leaves.length : undefined,
          'aria-rowcount':
            entries.value.length + (props.showHeader ? headers.length : 0),
          style: {
            tableLayout: props.tableLayout,
            width: columnWidth(canvasWidth.value) ?? '100%',
            minWidth: '100%',
          },
        },
        [
          h(
            'colgroup',
            leaves.map(cell =>
              h('col', {
                key: cell.key,
                style: {
                  width: columnWidth(
                    resizing.value?.key === cell.key
                      ? resizing.value.width
                      : cell.column.width
                  ),
                },
              })
            )
          ),
          props.showHeader
            ? h(
                'thead',
                { ref: header, class: 'c-table-surface__head' },
                headers.map((cells, index) =>
                  h(
                    'tr',
                    { key: index },
                    cells.map(cell => {
                      const order =
                        'sorter' in cell.column && cell.column.sorter
                          ? currentOrder(cell.column)
                          : undefined
                      return h(
                        'th',
                        {
                          key: cell.key,
                          'data-col-key':
                            'key' in cell.column ? cell.key : undefined,
                          class: [
                            'c-table-surface__heading',
                            cell.column.className,
                            slotCellClass(cell.column),
                          ],
                          scope: cell.end - cell.start > 1 ? 'colgroup' : 'col',
                          rowspan: cell.rowSpan,
                          colspan: cell.end - cell.start,
                          'aria-sort':
                            order === 'ascend'
                              ? 'ascending'
                              : order === 'descend'
                                ? 'descending'
                                : order === false
                                  ? 'none'
                                  : undefined,
                          style: {
                            ...sticky(cell),
                            textAlign:
                              cell.column.titleAlign ?? cell.column.align,
                          },
                        },
                        [renderHeader(cell, order)]
                      )
                    })
                  )
                )
              )
            : null,
          props.summaryPlacement === 'top' ? renderSummary() : null,
          renderBody(),
          props.summaryPlacement === 'bottom' ? renderSummary() : null,
        ]
      )
    }

    const surfaceStyle = computed(() => {
      const theme = props.themeOverrides ?? {}
      const variant = props.size.charAt(0).toUpperCase() + props.size.slice(1)
      return {
        '--c-table-cell-padding':
          theme[`tdPadding${variant}`] ??
          (props.size === 'large'
            ? '9px 12px'
            : props.size === 'small'
              ? '3px 8px'
              : '6px 10px'),
        '--c-table-header-padding':
          theme[`thPadding${variant}`] ??
          (props.size === 'large'
            ? '9px 12px'
            : props.size === 'small'
              ? '5px 8px'
              : '7px 10px'),
        '--c-table-header-bg': theme.thColor,
        '--c-table-body-bg': theme.tdColor,
      }
    })

    return () => {
      const pageOptions = props.pagination
      return h(
        'div',
        mergeProps(
          {
            class: [
              'c-table-surface',
              `c-table-surface--${props.size}`,
              {
                'is-flex': props.flexHeight,
                'is-bordered': props.bordered,
                'is-single-line': props.singleLine,
              },
            ],
            style: surfaceStyle.value,
          },
          attrs
        ),
        [
          h(
            'div',
            {
              ref: body,
              class: 'c-table-surface__viewport',
              style: {
                maxHeight: columnWidth(props.maxHeight),
                minHeight: columnWidth(props.minHeight),
              },
              onScroll,
            },
            [renderTable()]
          ),
          props.loading
            ? h(
                'div',
                { class: 'c-table-surface__loading', role: 'status' },
                slots.loading?.() ??
                  h(ElButton, { loading: true, text: true, disabled: true })
              )
            : null,
          pageOptions
            ? h(TablePagination, {
                pagination: {
                  ...pageOptions,
                  'onUpdate:page': page,
                  'onUpdate:pageSize': changePageSize,
                },
              })
            : null,
        ]
      )
    }
  },
})
