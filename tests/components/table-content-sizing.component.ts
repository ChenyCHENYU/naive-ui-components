import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import TableSurface from '../../src/components/C_Table/components/TableSurface'
import { type TableResize } from '../../src/components/C_Table/tableSurfaceTypes'
import { h, ref } from 'vue'
import C_Table from '../../src/components/C_Table/index.vue'
import { allocateColumnWidths } from '../../src/components/C_Table/composables/columnLayout'
import { flattenTableColumns } from '../../src/components/C_Table/helpers'
import type {
  DataRecord,
  TableColumn,
} from '../../src/components/C_Table/types'

const rows = [{ id: 1, customer: '星海科技', grade: 'Q355B', amount: 12 }]
const columns: TableColumn[] = [
  { key: 'customer', title: '客户名称', resizable: true },
  { key: 'grade', title: '钢种', resizable: true },
  { key: 'amount', title: '计划量 (t)', width: 110 },
]
const baseConfig = { toolbar: { show: false }, pagination: false as const }
afterEach(() => vi.useRealTimers())

/** 检查实际交给 Naive 的叶列，而不是测宽中间结果。 */
const leaves = (wrapper: VueWrapper) =>
  flattenTableColumns(
    wrapper.getComponent(TableSurface).props('columns') as TableColumn[]
  )

function expectManagedWidths(wrapper: VueWrapper) {
  const widths = leaves(wrapper).map(column => column.width)
  expect(
    widths.every(width => typeof width === 'number' && Number.isFinite(width))
  ).toBe(true)
  const total = widths.reduce<number>((sum, width) => sum + Number(width), 0)
  expect(wrapper.getComponent(TableSurface).props('scrollX')).toBe(total)
  expect(wrapper.attributes('style')).toContain(
    `--c-table-native-width: ${total}px`
  )
  expect(wrapper.getComponent(TableSurface).props('tableLayout')).toBe('fixed')
  return widths
}

test('formatted text in an editable column leaves room for the edit handle', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ active: true, inactive: true }],
      rowNumber: false,
      columns: ['active', 'inactive'].map<TableColumn>(key => ({
        key,
        title: '状态',
        editable: key === 'active',
        formatter: { type: 'enum', mapping: { true: '已通过复核等待发运' } },
      })),
      config: { ...baseConfig, edit: { mode: 'cell' } },
    },
  })
  await flushPromises()
  const [editable, readOnly] = expectManagedWidths(wrapper)
  expect(Number(editable) - Number(readOnly)).toBe(28)
})

test('pixel declarations and index constraints cannot shrink below their titles', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns: [
        { type: 'index', title: '生产记录序号', width: 18, maxWidth: 24 },
        { key: 'customer', title: '业务客户名称', width: '20px' },
      ],
      config: baseConfig,
    },
  })
  await flushPromises()
  const [index, customer] = leaves(wrapper)
  expect(Number(index.width)).toBeGreaterThan(24)
  expect(index.minWidth).toBe(index.width)
  expect(index.maxWidth).toBe(index.width)
  expect(Number(customer.width)).toBeGreaterThan(20)
  expect(customer.minWidth).toBe(customer.width)
})

test('the active editor uses available width without reducing another content column below its measured width', () => {
  const columns = [
    { key: 'name', width: 96 },
    { key: 'note', width: 120 },
  ]
  const options = {
    automatic: new Set(['name', 'note']),
    pending: new Map(),
    editingKey: 'name',
  }
  expect(
    allocateColumnWidths(columns, { ...options, available: 355 }).map(
      column => column.width
    )
  ).toEqual([200, 155])
  expect(
    allocateColumnWidths(columns, { ...options, available: 265 }).map(
      column => column.width
    )
  ).toEqual([200, 120])
})

test.each(['cancel', 'save'])(
  'temporary editor width restores manual bounds on %s',
  async action => {
    const persistKey = `editor-width-${action}`
    localStorage.removeItem(`c_table_cols_${persistKey}`)
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: rows,
        rowNumber: false,
        columns: [
          { ...columns[0], width: 96, maxWidth: 110 },
          ...columns.slice(1),
        ],
        config: { ...baseConfig, persistKey, edit: { mode: 'cell' } },
      },
    })
    await flushPromises()
    const normal = expectManagedWidths(wrapper)
    await wrapper.get('tbody .cell-edit-icon').trigger('click')
    expect(expectManagedWidths(wrapper)).toEqual([200, ...normal.slice(1)])
    expect(leaves(wrapper)[0].maxWidth).toBe(200)
    await wrapper.get(`.cell-action-${action}`).trigger('click')
    await flushPromises()
    expect(expectManagedWidths(wrapper)).toEqual(normal)
    expect(leaves(wrapper)[0].maxWidth).toBe(110)
    expect(localStorage.getItem(`c_table_cols_${persistKey}`)).toBeNull()
    wrapper.unmount()
  }
)

test('opening an editor clears a stale native resize without writing its temporary width to preferences', async () => {
  vi.useFakeTimers()
  const persistKey = 'editor-width-after-drag'
  const storage = `c_table_cols_${persistKey}`
  localStorage.removeItem(storage)
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      rowNumber: false,
      columns,
      config: { ...baseConfig, persistKey, edit: { mode: 'cell' } },
    },
  })
  await flushPromises()
  const table = wrapper.getComponent(TableSurface)
  const resize = table.props('onUnstableColumnResize')!
  resize(
    105,
    105,
    leaves(wrapper)[0] as Parameters<typeof resize>[2],
    () => 105
  )
  await vi.advanceTimersByTimeAsync(150)
  await flushPromises()
  const normal = expectManagedWidths(wrapper)
  const saved = localStorage.getItem(storage)
  expect(normal[0]).toBe(105)
  expect(JSON.parse(saved!).columns).toEqual([{ key: 'customer', width: 105 }])

  await wrapper.get('tbody .cell-edit-icon').trigger('click')
  expect(expectManagedWidths(wrapper)).toEqual([200, ...normal.slice(1)])
  await wrapper.get('.cell-action-cancel').trigger('click')
  expect(expectManagedWidths(wrapper)).toEqual(normal)
  expect(localStorage.getItem(storage)).toBe(saved)
  wrapper.unmount()
})

for (const scrollX of [undefined, 1050]) {
  test(`content widths stay numeric and own the actual canvas with scrollX=${scrollX}`, async () => {
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: rows,
        columns,
        config: { ...baseConfig, display: { scrollX } },
      },
    })
    await flushPromises()
    const widths = expectManagedWidths(wrapper)
    expect(widths[1]).toBeLessThanOrEqual(360)
    expect(columns[0].width).toBeUndefined()
  })
}

for (const virtualScrollX of [false, true]) {
  test(`nested leaves share one numeric width budget with virtualScrollX=${virtualScrollX}`, async () => {
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: rows,
        virtualScrollX,
        columns: [
          {
            type: 'group',
            title: '订单信息',
            children: [
              columns[0],
              { type: 'group', title: '指标', children: columns.slice(1) },
            ],
          },
        ],
        config: { ...baseConfig, display: { scrollX: 1050 } },
      },
    })
    await flushPromises()
    expectManagedWidths(wrapper)
    expect(wrapper.getComponent(TableSurface).props('columns')).toHaveLength(2)
  })
}

test('no index and disabled content measuring retain numeric widths without native stretching', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      rowNumber: false,
      columns: columns
        .slice(0, 2)
        .map(column => ({ ...column, autoWidth: false })),
      config: baseConfig,
    },
  })
  await flushPromises()
  expect(expectManagedWidths(wrapper)).toEqual([180, 180])
})

test('pointer widths update the same canvas immediately and do not jump on the 150ms preference commit', async () => {
  vi.useFakeTimers()
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns,
      config: {
        ...baseConfig,
        persistKey: 'live-column-widths',
        display: { scrollX: 1050 },
      },
    },
  })
  await flushPromises()
  const initial = expectManagedWidths(wrapper)
  const target = leaves(wrapper)[1]
  const initialWidth = Number(target.width)
  const resize = wrapper
    .getComponent(TableSurface)
    .props('onUnstableColumnResize') as NonNullable<TableResize>
  await [initialWidth + 1, initialWidth + 40, initialWidth + 10].reduce(
    async (previous, width) => {
      await previous
      resize(width, width, target as Parameters<typeof resize>[2], () => width)
      // 同帧跟随原生 colgroup，不能等到保存偏好时才更新总宽。
      await flushPromises()
      const expected = initial.map((value, index) =>
        index === 1 ? width : value
      )
      expect(expectManagedWidths(wrapper)).toEqual(expected)
    },
    Promise.resolve()
  )
  await vi.advanceTimersByTimeAsync(149)
  expectManagedWidths(wrapper)
  await vi.advanceTimersByTimeAsync(1)
  await flushPromises()
  expect(expectManagedWidths(wrapper)).toEqual(
    initial.map((width, index) => (index === 1 ? initialWidth + 10 : width))
  )
  expect(leaves(wrapper)[2].width).toBe(initial[2])
  expect(columns[0].width).toBeUndefined()
})

test.each([
  { tableLayout: 'auto' as const },
  { 'table-layout': 'fixed' as const },
])('explicit native layout preserves its declared scrollX: %j', async attrs => {
  const wrapper = mount(C_Table<DataRecord>, {
    attrs,
    props: {
      data: rows,
      columns,
      config: { ...baseConfig, display: { scrollX: 1050 } },
    },
  })
  await flushPromises()
  expect(wrapper.getComponent(TableSurface).props('scrollX')).toBe(1050)
  expect(wrapper.attributes('style')).toContain('--c-table-native-width: 100%')
})

test('a native percentage column retains native scrollX and width metadata', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns: [{ ...columns[0], width: '25%' }, ...columns.slice(1)],
      config: { ...baseConfig, display: { scrollX: 1050 } },
    },
  })
  await flushPromises()
  expect(leaves(wrapper)[1].width).toBe('25%')
  expect(wrapper.getComponent(TableSurface).props('scrollX')).toBe(1050)
  expect(wrapper.attributes('style')).toContain('--c-table-native-width: 100%')
})

test('switching reports flushes the old pending width without carrying it into the new report', async () => {
  vi.useFakeTimers()
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns,
      config: { ...baseConfig, persistKey: 'width-report-a' },
    },
  })
  await flushPromises()
  const initial = expectManagedWidths(wrapper)
  const target = leaves(wrapper)[1]
  const resize = wrapper
    .getComponent(TableSurface)
    .props('onUnstableColumnResize')!
  resize(183, 183, target as Parameters<typeof resize>[2], () => 80)
  await flushPromises()
  expect(leaves(wrapper)[1].width).toBe(183)
  await wrapper.setProps({
    config: { ...baseConfig, persistKey: 'width-report-b' },
  })
  expect(expectManagedWidths(wrapper)).toEqual(initial)
  await vi.advanceTimersByTimeAsync(200)
  expect(expectManagedWidths(wrapper)).toEqual(initial)
  expect(
    JSON.parse(localStorage.getItem('c_table_cols_width-report-a')!).columns
  ).toEqual([{ key: 'customer', width: 183 }])
  expect(localStorage.getItem('c_table_cols_width-report-b')).toBeNull()
})

test('reset cancels pending width storage and returns the native cache to measured content widths', async () => {
  vi.useFakeTimers()
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns,
      config: { pagination: false, persistKey: 'width-reset' },
    },
  })
  await flushPromises()
  const initial = expectManagedWidths(wrapper)
  const target = leaves(wrapper)[1]
  const resize = wrapper
    .getComponent(TableSurface)
    .props('onUnstableColumnResize')!
  resize(183, 183, target as Parameters<typeof resize>[2], () => 80)
  await flushPromises()
  await wrapper.get('.column-settings-btn').trigger('click')
  await vi.dynamicImportSettled()
  await flushPromises()
  wrapper.getComponent({ name: 'ColumnSettings' }).vm.$emit('reset')
  await flushPromises()
  expect(expectManagedWidths(wrapper)).toEqual(initial)
  await vi.advanceTimersByTimeAsync(200)
  expect(expectManagedWidths(wrapper)).toEqual(initial)
  expect(localStorage.getItem('c_table_cols_width-reset')).toBeNull()
})

test('changing an explicit native layout switches width ownership without remounting the wrapper', async () => {
  const tableLayout = ref<'auto' | undefined>()
  const wrapper = mount({
    render: () =>
      h(C_Table<DataRecord>, {
        data: rows,
        columns,
        config: { ...baseConfig, display: { scrollX: 1050 } },
        ...(tableLayout.value === undefined
          ? {}
          : { tableLayout: tableLayout.value }),
      }),
  })
  await flushPromises()
  expectManagedWidths(wrapper)
  tableLayout.value = 'auto'
  await flushPromises()
  expect(wrapper.getComponent(TableSurface).props('tableLayout')).toBe('auto')
  expect(wrapper.getComponent(TableSurface).props('scrollX')).toBe(1050)
  expect(wrapper.attributes('style')).toContain('--c-table-native-width: 100%')
  tableLayout.value = undefined
  await flushPromises()
  expectManagedWidths(wrapper)
})

test('resizing does not resample offscreen values in untouched automatic columns', async () => {
  vi.useFakeTimers()
  let sampled = 0
  const data = Array.from({ length: 1000 }, (_, index) => ({
    id: index,
    customer: '星海科技',
    get grade() {
      if (index === 999) sampled++
      return 'Q355B'
    },
    amount: 12,
  }))
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data,
      columns,
      config: {
        ...baseConfig,
        virtualScroll: true,
        display: { maxHeight: 200 },
      },
    },
  })
  await flushPromises()
  expect(sampled).toBeGreaterThan(0)
  const initial = sampled
  const target = leaves(wrapper)[1]
  const resize = wrapper
    .getComponent(TableSurface)
    .props('onUnstableColumnResize')!
  await [120, 121, 160, 140].reduce(async (previous, width) => {
    await previous
    resize(width, width, target as Parameters<typeof resize>[2], () => 80)
    await flushPromises()
    expect(sampled).toBe(initial)
  }, Promise.resolve())
  await vi.advanceTimersByTimeAsync(150)
  await flushPromises()
  expect(sampled).toBe(initial)
})

test('saving a manual width never removes an automatic column single-line display or its baseline minimum', async () => {
  vi.useFakeTimers()
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns,
      config: { ...baseConfig, persistKey: 'display-policy' },
    },
  })
  await flushPromises()
  const target = leaves(wrapper)[2]
  expect(target.minWidth).toBe(80)
  expect(target.ellipsis).toEqual({ tooltip: true })
  const resize = wrapper
    .getComponent(TableSurface)
    .props('onUnstableColumnResize')!
  resize(112, 112, target as Parameters<typeof resize>[2], () =>
    Number(target.width)
  )
  await flushPromises()
  await vi.advanceTimersByTimeAsync(149)
  expect(leaves(wrapper)[2]).toMatchObject({
    minWidth: 80,
    ellipsis: { tooltip: true },
  })
  await vi.advanceTimersByTimeAsync(1)
  await flushPromises()
  expect(leaves(wrapper)[2]).toMatchObject({
    minWidth: 80,
    ellipsis: { tooltip: true },
  })
})

test('restoring a nested column preference preserves its display policy and lower bound on a second gesture', async () => {
  vi.useFakeTimers()
  localStorage.setItem(
    'c_table_cols_display-restore',
    JSON.stringify({ columns: [{ key: 'grade', width: 112 }] })
  )
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns: [{ type: 'group', title: '物料', children: columns }],
      config: { ...baseConfig, persistKey: 'display-restore' },
    },
  })
  await flushPromises()
  const target = leaves(wrapper)[2]
  expect(target).toMatchObject({
    width: 112,
    minWidth: 80,
    ellipsis: { tooltip: true },
  })
  const resize = wrapper
    .getComponent(TableSurface)
    .props('onUnstableColumnResize')!
  const limited = Math.max(40, Number(target.minWidth))
  resize(40, limited, target as Parameters<typeof resize>[2], () => 112)
  await flushPromises()
  await vi.advanceTimersByTimeAsync(150)
  await flushPromises()
  expect(leaves(wrapper)[2]).toMatchObject({
    width: 80,
    minWidth: 80,
    ellipsis: { tooltip: true },
  })
  wrapper.unmount()
  const restored = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns,
      config: { ...baseConfig, persistKey: 'display-restore' },
    },
  })
  await flushPromises()
  expect(leaves(restored)[2]).toMatchObject({
    width: 80,
    minWidth: 80,
    ellipsis: { tooltip: true },
  })
})

test.each([{ width: 110 }, { ellipsis: false }, { autoWidth: false }])(
  'manual preferences respect declared wrapping/display policy: %j',
  async declaration => {
    vi.useFakeTimers()
    const declared: TableColumn[] = [
      { key: 'grade', title: '钢种', ...declaration },
    ]
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: rows,
        columns: declared,
        config: { ...baseConfig, persistKey: 'explicit-display' },
      },
    })
    await flushPromises()
    const target = leaves(wrapper)[1]
    const policy = { minWidth: target.minWidth, ellipsis: target.ellipsis }
    const resize = wrapper
      .getComponent(TableSurface)
      .props('onUnstableColumnResize')!
    resize(140, 140, target as Parameters<typeof resize>[2], () =>
      Number(target.width)
    )
    await flushPromises()
    await vi.advanceTimersByTimeAsync(150)
    await flushPromises()
    expect({
      minWidth: leaves(wrapper)[1].minWidth,
      ellipsis: leaves(wrapper)[1].ellipsis,
    }).toEqual(policy)
  }
)

test('an explicit schema width can replace the automatic display policy without stale metadata', async () => {
  localStorage.setItem(
    'c_table_cols_schema-display',
    JSON.stringify({ columns: [{ key: 'grade', width: 112 }] })
  )
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: rows,
      columns,
      config: { ...baseConfig, persistKey: 'schema-display' },
    },
  })
  await flushPromises()
  expect(leaves(wrapper)[2].ellipsis).toEqual({ tooltip: true })
  await wrapper.setProps({
    columns: columns.map(column =>
      column.key === 'grade' ? { ...column, width: 120 } : column
    ),
  })
  expect(leaves(wrapper)[2].ellipsis).toBeUndefined()
  await wrapper.setProps({ columns })
  expect(leaves(wrapper)[2].ellipsis).toEqual({ tooltip: true })
})
