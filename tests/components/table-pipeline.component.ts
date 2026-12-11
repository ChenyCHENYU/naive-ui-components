import { describe, expect, test, vi } from 'vitest'
import { DOMWrapper, mount, flushPromises } from '@vue/test-utils'
import TableSurface from '../../src/components/C_Table/components/TableSurface'
import TablePagination from '../../src/components/C_Table/components/TablePagination'
import { type PaginationProps } from '../../src/components/C_Table/tableSurfaceTypes'
import { ElPagination, ElSelectV2 } from 'element-plus'
import C_Table from '../../src/components/C_Table/index.vue'
import type {
  DataRecord,
  TableInstance,
} from '../../src/components/C_Table/types'
import type { UseRowDragOptions } from '../../src/components/C_Table/composables/useRowDrag'

const drag = vi.hoisted(() => ({
  options: undefined as UseRowDragOptions | undefined,
}))
vi.mock('../../src/components/C_Table/composables/useRowDrag', () => ({
  useRowDrag: (options: UseRowDragOptions) => {
    drag.options = options
    return {
      initRowDrag: () => undefined,
      destroyRowDrag: () => undefined,
      isDragging: { value: false },
    }
  },
}))

function moveDisplayedRow(from: number, to: number) {
  const options = drag.options!
  const next = [...options.data.value]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row)
  options.onReorder?.(next)
  options.onSort?.(row, from, to)
}

const data = [
  { id: 4, name: '4' },
  { id: 3, name: '3' },
  { id: 2, name: '2' },
  { id: 1, name: '1' },
]
const config = {
  toolbar: { show: false },
  pagination: { page: 1, pageSize: 2 },
}

describe('table sorting, filtering and pagination integration', () => {
  test('sorts before paging and computes the filtered total', async () => {
    const wrapper = mount(C_Table, {
      props: {
        data,
        columns: [
          {
            key: 'name',
            title: 'Name',
            sorter: 'default',
            defaultSortOrder: 'ascend',
            filter: 'default',
            filterOptions: [{ label: 'One', value: '1' }],
          },
        ],
        config,
      },
    })
    const rows = () =>
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    await flushPromises()
    expect(rows()).toEqual(['1', '2'])
    wrapper.getComponent(ElPagination).vm.$emit('update:current-page', 2)
    await flushPromises()
    expect(rows()).toEqual(['3', '4'])
    wrapper
      .getComponent(TableSurface)
      .vm.$emit('update:filters', { name: ['1'] })
    await flushPromises()
    expect(rows()).toEqual(['1'])
    expect(
      wrapper.getComponent(TablePagination).props('pagination').itemCount
    ).toBe(1)
    expect(wrapper.getComponent(TablePagination).props('pagination').page).toBe(
      1
    )
  })

  test('keeps server order and total in remote mode', async () => {
    const wrapper = mount(C_Table, {
      props: {
        data,
        columns: [
          {
            key: 'name',
            title: 'Name',
            sorter: 'default',
            defaultSortOrder: 'ascend',
            filter: 'default',
            filterOptionValue: 'missing',
          },
        ],
        config: {
          ...config,
          pagination: { page: 1, pageSize: 2, remote: true, total: 100 },
        },
      },
    })
    await flushPromises()
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['4', '3', '2', '1'])
    expect(
      wrapper.getComponent(TablePagination).props('pagination').itemCount
    ).toBe(100)
  })

  test('native pagination owns exactly one pager without extra configuration', async () => {
    const wrapper = mount(C_Table, {
      props: {
        data,
        columns: [
          {
            key: 'name',
            title: 'Name',
            sorter: 'default',
            defaultSortOrder: 'ascend',
          },
        ],
        pagination: { page: 1, pageSize: 1, pageSlot: 5 },
        config: {
          toolbar: { show: false },
          pagination: { variant: 'numbered' },
        },
      },
    })
    await flushPromises()
    expect(wrapper.findAllComponents(TablePagination)).toHaveLength(1)
    expect(
      wrapper.getComponent(TablePagination).props('pagination').pageSlot
    ).toBe(5)
    expect(wrapper.find('.pagination-wrapper').exists()).toBe(false)
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['1'])
  })

  test('native local row numbers reuse the sort pass and clamp to the last filtered page', async () => {
    const source = Array.from({ length: 32 }, (_, index) => ({
      id: ((index * 13) % 32) + 1,
    }))
    const sorter = vi.fn(
      (left: DataRecord, right: DataRecord) =>
        Number(left.id) - Number(right.id)
    )
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: source,
        rowNumber: false,
        columns: [
          {
            key: 'id',
            title: 'ID',
            sorter,
            defaultSortOrder: 'ascend',
            filter: (_value, row) => Number(row.id) <= 11,
            defaultFilterOptionValues: ['keep'],
          },
        ],
        pagination: { page: 9, pageSize: 5, pageCount: 50 },
        config: { toolbar: { show: false } },
      },
    })
    try {
      await flushPromises()
      sorter.mockClear()
      await wrapper.setProps({ data: source.map(row => ({ ...row })) })
      await flushPromises()
      const nativeSortCalls = sorter.mock.calls.length
      expect(nativeSortCalls).toBeGreaterThan(0)
      const updatedRows = source.map(row => ({ ...row }))
      sorter.mockClear()
      await wrapper.setProps({ data: updatedRows, rowNumber: true })
      await flushPromises()
      expect(sorter).toHaveBeenCalledTimes(nativeSortCalls)
      const last = wrapper.get('tbody tr')
      expect(last.get('td[data-col-key="_index"]').text()).toBe('11')
      expect(last.get('td[data-col-key="id"]').text()).toBe('11')
    } finally {
      wrapper.unmount()
    }
  })

  test('native pagination methods follow uncontrolled page and page-size updates', async () => {
    const wrapper = mount(C_Table, {
      props: {
        data: Array.from({ length: 25 }, (_, index) => ({ id: index + 1 })),
        columns: [{ key: 'id', title: 'ID' }],
        pagination: {
          defaultPage: 2,
          defaultPageSize: 10,
          showSizePicker: true,
          pageSizes: [5, 10],
        },
        config: { toolbar: { show: false } },
      },
    })
    await flushPromises()
    const api = wrapper.vm as unknown as TableInstance
    const table = wrapper.getComponent(TableSurface)
    expect(api.getTotalPages()).toBe(3)
    api.resetToFirstPage()
    await flushPromises()
    expect(table.props('data')[0].id).toBe(1)
    wrapper.getComponent(ElSelectV2).vm.$emit('update:modelValue', 5)
    await flushPromises()
    expect(table.props('data')).toHaveLength(5)
    expect(api.getTotalPages()).toBe(5)
  })

  test('native remote pagination respects server pageCount and controlled itemCount', async () => {
    const wrapper = mount(C_Table, {
      props: {
        data: [{ id: 1 }, { id: 2 }],
        columns: [{ key: 'id', title: 'ID' }],
        pagination: { page: 1, pageSize: 2, pageCount: 50 },
        remote: true,
        config: { toolbar: { show: false } },
      },
    })
    await flushPromises()
    const api = wrapper.vm as unknown as TableInstance
    expect(api.getTotalPages()).toBe(50)
    await wrapper.setProps({
      pagination: { page: 1, pageSize: 2, pageCount: 50, itemCount: 6 },
    })
    expect(api.getTotalPages()).toBe(3)
  })

  test('native remote row numbers follow the loaded page while total changes', async () => {
    const wrapper = mount(C_Table, {
      props: {
        data: [{ id: 41 }, { id: 42 }],
        columns: [{ key: 'id', title: 'ID' }],
        pagination: { page: 3, pageSize: 20, itemCount: 30 },
        remote: true,
        config: { toolbar: { show: false } },
      },
    })
    try {
      await flushPromises()
      const numbers = () =>
        wrapper
          .findAll('tbody td[data-col-key="_index"]')
          .map(cell => cell.text())
      expect(numbers()).toEqual(['41', '42'])
      expect((wrapper.vm as unknown as TableInstance).getTotalPages()).toBe(2)
      await wrapper.setProps({
        data: [{ id: 21 }],
        pagination: { page: 2, pageSize: 20, itemCount: 30 },
      })
      expect(numbers()).toEqual(['21'])
    } finally {
      wrapper.unmount()
    }
  })

  const pageSizeCases: [string, NonNullable<PaginationProps['pageSizes']>][] = [
    ['numeric', [5, 10]],
    [
      'object',
      [
        { label: 'Five', value: 5 },
        { label: 'Ten', value: 10 },
      ],
    ],
  ]
  test.each(pageSizeCases)(
    'native initial page size follows %s page-size options',
    async (_name, pageSizes) => {
      const wrapper = mount(C_Table, {
        props: {
          data: Array.from({ length: 25 }, (_, index) => ({ id: index + 1 })),
          columns: [{ key: 'id', title: 'ID' }],
          pagination: { showSizePicker: true, pageSizes },
          config: { toolbar: { show: false } },
        },
      })
      await flushPromises()
      expect(wrapper.getComponent(TableSurface).props('data')).toHaveLength(5)
      expect((wrapper.vm as unknown as TableInstance).getTotalPages()).toBe(5)
    }
  )

  test('hidden columns release filtering both from props and column settings', async () => {
    const columns = [
      {
        key: 'name',
        title: 'Name',
        filter: 'default' as const,
        filterOptionValue: 'one',
      },
      { key: 'id', title: 'ID' },
    ]
    const wrapper = mount(C_Table, {
      props: {
        data: [
          { id: 1, name: 'one' },
          { id: 2, name: 'two' },
        ],
        columns,
        config: { pagination: false },
      },
    })
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    const hiddenColumns = columns.map(column => ({
      ...column,
      visible: column.key !== 'name',
    }))
    await wrapper.setProps({ columns: hiddenColumns })
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    await wrapper.setProps({ columns })
    await wrapper
      .get('.column-settings-btn[aria-label="mdi:cog"]')
      .trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    wrapper
      .getComponent({ name: 'ColumnSettings' })
      .vm.$emit('change', hiddenColumns)
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  })

  test('filtered row drag preserves hidden rows and reports source indexes', async () => {
    const source = [
      { id: 1, name: 'visible-a' },
      { id: 2, name: 'hidden' },
      { id: 3, name: 'visible-b' },
    ]
    const wrapper = mount(C_Table, {
      props: {
        data: source,
        columns: [
          {
            key: 'name',
            title: 'Name',
            filter: 'default',
            filterOptionValue: 'visible',
          },
        ],
        config: { toolbar: { show: false }, pagination: false, rowDrag: true },
      },
    })
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    moveDisplayedRow(0, 1)
    const update = wrapper.emitted('update:data')!.at(-1)![0] as DataRecord[]
    expect(update.map(row => row.id)).toEqual([3, 2, 1])
    expect(wrapper.emitted('row-move')!.at(-1)).toEqual([source[0], 0, 2])
    expect(source.map(row => row.id)).toEqual([1, 2, 3])
  })

  test('native page drag shares its displayed page with source updates and move events', async () => {
    const source = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]
    const wrapper = mount(C_Table, {
      props: {
        data: source,
        columns: [{ key: 'id', title: 'ID' }],
        pagination: { defaultPage: 2, pageSize: 2 },
        config: { toolbar: { show: false }, pagination: false, rowDrag: true },
      },
    })
    await flushPromises()
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['3', '4'])
    moveDisplayedRow(0, 1)
    const update = wrapper.emitted('update:data')!.at(-1)![0] as DataRecord[]
    expect(update.map(row => row.id)).toEqual([1, 2, 4, 3])
    expect(wrapper.emitted('row-move')!.at(-1)).toEqual([source[2], 2, 3])
  })

  test('native local pagination drags only the uncontrolled second page', async () => {
    const source = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]
    const wrapper = mount(C_Table, {
      props: {
        data: source,
        columns: [{ key: 'id', title: 'ID' }],
        pagination: { defaultPage: 2, pageSize: 2 },
        config: { toolbar: { show: false }, pagination: false, rowDrag: true },
      },
    })
    await wrapper.setProps({ data: [...source] })
    await flushPromises()
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['3', '4'])
    expect(drag.options!.data.value.map(row => row.id)).toEqual([3, 4])
    moveDisplayedRow(0, 1)
    const update = wrapper.emitted('update:data')!.at(-1)![0] as DataRecord[]
    expect(update.map(row => row.id)).toEqual([1, 2, 4, 3])
    expect(wrapper.emitted('row-move')!.at(-1)).toEqual([source[2], 2, 3])
    expect(source.map(row => row.id)).toEqual([1, 2, 3, 4])
  })

  test('native local pagination follows UI filters, sorting, page size and reset', async () => {
    const source = [
      { id: 1, name: 'keep-a' },
      { id: 2, name: 'drop-a' },
      { id: 3, name: 'keep-b' },
      { id: 4, name: 'keep-c' },
      { id: 5, name: 'drop-b' },
      { id: 6, name: 'keep-d' },
    ]
    const wrapper = mount(C_Table, {
      props: {
        data: source,
        columns: [
          { key: 'name', title: 'Name', sorter: 'default', filter: 'default' },
        ],
        pagination: {
          defaultPage: 2,
          defaultPageSize: 2,
          showSizePicker: true,
          pageSizes: [1, 2],
        },
        config: { toolbar: { show: false }, rowDrag: true },
      },
    })
    const table = wrapper.getComponent(TableSurface)
    await wrapper.setProps({ data: [...source] })
    await flushPromises()
    const api = wrapper.vm as unknown as TableInstance
    expect(api.getTotalPages()).toBe(3)
    const exposed = table.vm.$
      .exposed as import('../../src/components/C_Table/tableSurfaceTypes').DataTableInst
    exposed.filter({ name: ['keep'] })
    await flushPromises()
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['keep-c', 'keep-d'])
    expect(drag.options!.data.value.map(row => row.id)).toEqual([4, 6])
    expect(api.getTotalPages()).toBe(2)
    api.resetToFirstPage()
    await flushPromises()
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['keep-a', 'keep-b'])
    expect(drag.options!.data.value.map(row => row.id)).toEqual([1, 3])
    wrapper.getComponent(ElSelectV2).vm.$emit('update:modelValue', 1)
    await flushPromises()
    expect(api.getTotalPages()).toBe(4)
    exposed.sort('name', 'descend')
    await flushPromises()
    expect(
      wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
    ).toEqual(['keep-d'])
    expect(drag.options!.data.value.map(row => row.id)).toEqual([6])
  })
})

test('Element filter popover and sortable header update the same paged data pipeline', async () => {
  const wrapper = mount(C_Table<{ id: number; name: string }>, {
    attachTo: document.body,
    props: {
      data: [
        { id: 1, name: 'C' },
        { id: 2, name: 'A' },
        { id: 3, name: 'B' },
      ],
      columns: [
        {
          key: 'name',
          title: 'Name',
          sorter: 'default',
          filter: 'default',
          filterOptions: [{ value: 'B', label: 'Only B' }],
        },
      ],
      config,
    },
  })
  const values = () =>
    wrapper.findAll('tbody tr').map(row => row.get('td:last-child').text())
  try {
    expect(values()).toEqual(['C', 'A'])
    await wrapper.get('.c-table-surface__sort').trigger('click')
    expect(values()).toEqual(['A', 'B'])
    const filter = wrapper.get('button[aria-label="筛选"]')
    await filter.trigger('click', { button: 0 })
    await vi.waitFor(() =>
      expect(filter.attributes('aria-expanded')).toBe('true')
    )
    const option = document.querySelector<HTMLInputElement>(
      '.c-table-surface__filter-options input'
    )
    expect(option).not.toBeNull()
    await new DOMWrapper(option!).setValue(true)
    expect(values()).toEqual(['B'])
  } finally {
    wrapper.unmount()
  }
})
