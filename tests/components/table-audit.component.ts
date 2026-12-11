/*
 * @Description: 表格状态展示及列拖拽的辅助列与会话隔离回归
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
 */
import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ElTag } from 'element-plus'
import { h } from 'vue'
import Sortable, { type SortableEvent } from 'sortablejs'
import C_Table from '../../src/components/C_Table/index.vue'
import type {
  DataRecord,
  TableColumn,
} from '../../src/components/C_Table/types'

test('editable status cells share the read-only formatter and status presentation', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1, state: 'S1C' }],
      columns: [
        {
          key: 'state',
          title: '状态',
          status: true,
          formatter: {
            type: 'enum',
            fn: value => (value === 'S1C' ? '已完成' : String(value ?? '')),
          },
        },
      ],
      config: { toolbar: { show: false }, pagination: false, edit: 'cell' },
    },
  })
  await flushPromises()
  expect(wrapper.getComponent(ElTag).text()).toBe('已完成')
  expect(wrapper.getComponent(ElTag).props('type')).toBe('success')
  expect(wrapper.find('.cell-edit-icon').exists()).toBe(true)
  await wrapper.setProps({
    columns: [
      {
        key: 'state',
        title: '状态',
        status: true,
        render: () => h('mark', '业务渲染'),
      },
    ],
  })
  expect(wrapper.findComponent(ElTag).exists()).toBe(false)
  expect(wrapper.get('mark').text()).toBe('业务渲染')
})

test('auxiliary headers cannot start or receive a drag and error recovery reconnects the current header', async () => {
  const config = {
    toolbar: { show: false },
    pagination: false as const,
    columnDrag: true,
    actions: { detail: () => undefined },
  }
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1, a: 'a', b: 'b' }],
      columns: [
        { type: 'selection' },
        { type: 'index' },
        { key: 'a', title: 'A' },
        { key: 'b', title: 'B' },
      ],
      config,
    },
  })
  await flushPromises()
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  await vi.waitFor(() => expect(Sortable.get(header)).toBeTruthy())
  const sortable = Sortable.get(header)!
  const cells = [...header.children] as HTMLElement[]
  const filter = sortable.option('filter') as (
    event: Event,
    target: HTMLElement,
    instance: Sortable
  ) => boolean
  expect(cells).toHaveLength(5)
  expect(
    cells.map(cell => filter(new Event('mousedown'), cell, sortable))
  ).toEqual([true, true, false, false, true])
  const move = sortable.option('onMove')!
  expect(
    move(
      { related: cells[0], dragged: cells[2] } as never,
      new Event('mousemove')
    )
  ).toBe(false)
  expect(
    move(
      { related: cells[3], dragged: cells[2] } as never,
      new Event('mousemove')
    )
  ).toBe(true)
  await wrapper.setProps({ config: { ...config, error: { show: true } } })
  await flushPromises()
  expect(Sortable.get(header)).toBeFalsy()
  await wrapper.setProps({ config })
  await flushPromises()
  const current = wrapper.get('.c-table-surface__head tr')
    .element as HTMLElement
  expect(current).not.toBe(header)
  await vi.waitFor(() => expect(Sortable.get(current)).toBeTruthy())
  wrapper.unmount()
  expect(Sortable.get(current)).toBeFalsy()
})

test('a replaced column configuration cancels the old gesture without rolling back the new header order', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1, a: 'a', b: 'b', c: 'c' }],
      columns: [
        { key: 'a', title: 'A' },
        { key: 'b', title: 'B' },
        { key: 'c', title: 'C' },
      ],
      config: { toolbar: { show: false }, pagination: false, columnDrag: true },
    },
  })
  await flushPromises()
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  await vi.waitFor(() => expect(Sortable.get(header)).toBeTruthy())
  const sortable = Sortable.get(header)!
  const cells = [...header.children] as HTMLElement[]
  const event = {
    item: cells[3],
    from: header,
    to: header,
    oldIndex: 3,
    newIndex: 1,
  } as SortableEvent
  sortable.option('onStart')?.(event)
  header.insertBefore(event.item, cells[1])
  await wrapper.setProps({
    columns: [
      { key: 'b', title: 'B' },
      { key: 'c', title: 'C' },
      { key: 'a', title: 'A' },
    ],
  })
  const updated = [...header.children]
  sortable.option('onEnd')?.(event)
  expect([...header.children]).toEqual(updated)
  expect([...header.children].map(cell => cell.textContent)).toEqual([
    '序号',
    'B',
    'C',
    'A',
  ])
  expect(wrapper.emitted('column-change')).toBeUndefined()
})

test('dragging a business header cannot move an auxiliary column placed between business fields', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1, a: 'a', b: 'b' }],
      columns: [
        { key: 'a', title: 'A' },
        { type: 'selection' },
        { key: 'b', title: 'B' },
      ],
      config: { toolbar: { show: false }, pagination: false, columnDrag: true },
    },
  })
  await flushPromises()
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  await vi.waitFor(() => expect(Sortable.get(header)).toBeTruthy())
  const sortable = Sortable.get(header)!
  const original = [...header.children] as HTMLElement[]
  const event = {
    item: original[2],
    from: header,
    to: header,
    oldIndex: 2,
    newIndex: 0,
  } as SortableEvent
  sortable.option('onStart')?.(event)
  expect(
    sortable.option('onMove')?.(
      { dragged: original[2], related: original[0] } as never,
      new Event('mousemove')
    )
  ).toBe(false)
  header.insertBefore(event.item, original[0])
  sortable.option('onEnd')?.(event)
  expect([...header.children]).toEqual(original)
  expect(wrapper.emitted('column-change')).toBeUndefined()
})

test('column drag keeps its instance for content updates and applies animation and handle changes', async () => {
  const config = {
    toolbar: { show: false },
    pagination: false as const,
    columnDrag: { animationDuration: 120 },
  }
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1, name: '短' }],
      columns: [{ key: 'name', title: '名称' }],
      config,
    },
  })
  await flushPromises()
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  await vi.waitFor(() => expect(Sortable.get(header)).toBeTruthy())
  const first = Sortable.get(header)!
  expect(first.option('animation')).toBe(120)
  await wrapper.setProps({
    data: [{ id: 1, name: '内容变化仅重新测量列宽，无需重建拖拽实例' }],
  })
  await flushPromises()
  expect(Sortable.get(header)).toBe(first)
  await wrapper.setProps({
    config: {
      ...config,
      columnDrag: {
        animationDuration: 240,
        handleClass: 'business-drag-handle',
      },
    },
  })
  await flushPromises()
  const updated = Sortable.get(header)!
  expect(updated).not.toBe(first)
  expect(updated.option('animation')).toBe(240)
  expect(updated.option('handle')).toBe('.business-drag-handle')
  await wrapper.setProps({ config: { ...config, columnDrag: false } })
  await flushPromises()
  expect(Sortable.get(header)).toBeFalsy()
})

test('unmount before queued column initialization leaves no sortable instance', async () => {
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1 }],
      columns: [{ key: 'id', title: '编号' }],
      config: { toolbar: { show: false }, pagination: false, columnDrag: true },
    },
  })
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  wrapper.unmount()
  await flushPromises()
  expect(Sortable.get(header)).toBeFalsy()
})

test('column drag maps actual headers to business columns and restores DOM before the Vue update', async () => {
  const columns: TableColumn[] = [
    { key: 'a', title: 'A' },
    { key: 'hidden', title: 'Hidden', visible: false },
    { key: 'b', title: 'B' },
    { key: 'c', title: 'C' },
  ]
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      data: [{ id: 1, a: 'a', b: 'b', c: 'c' }],
      columns,
      config: {
        toolbar: { show: false },
        pagination: false,
        columnDrag: true,
        dynamicRows: { enableRadioSelection: true, enablePrint: false },
      },
    },
  })
  await flushPromises()
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  await vi.waitFor(() => expect(Sortable.get(header)).toBeTruthy())
  const sortable = Sortable.get(header)!
  const original = [...header.children] as HTMLElement[]
  expect(original.map(cell => cell.textContent)).toEqual([
    '选择',
    '序号',
    'A',
    'B',
    'C',
  ])
  const event = {
    item: original[4],
    from: header,
    to: header,
    oldIndex: 4,
    newIndex: 2,
  } as SortableEvent
  sortable.option('onStart')?.(event)
  header.insertBefore(event.item, original[2])
  sortable.option('onEnd')?.(event)
  expect([...header.children]).toEqual(original)
  const moved = wrapper.emitted('column-change')!.at(-1)![0] as TableColumn[]
  expect(moved.map(column => column.key)).toEqual(['c', 'a', 'hidden', 'b'])
  expect(columns.map(column => column.key)).toEqual(['a', 'hidden', 'b', 'c'])
  await flushPromises()
  expect(wrapper.findAll('thead th').map(cell => cell.text())).toEqual([
    '选择',
    '序号',
    'C',
    'A',
    'B',
  ])
})

test('decorative canvas gap cannot be dragged or corrupt a business drop before the fixed-right region', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, 900, 200)
  )
  const columns: TableColumn[] = [
    { key: 'a', title: 'A', width: 100 },
    { key: 'b', title: 'B', width: 100 },
    { key: 'c', title: 'C', width: 100 },
    { key: '_actions', title: '操作', width: 124 },
  ]
  const wrapper = mount(C_Table<DataRecord>, {
    props: {
      columns,
      rowNumber: false,
      data: [{ id: 1, a: 'A', b: 'B', c: 'C' }],
      config: {
        toolbar: { show: false },
        pagination: false,
        columnDrag: true,
        actions: { detail: () => undefined },
      },
    },
  })
  await flushPromises()
  const header = wrapper.get('.c-table-surface__head tr').element as HTMLElement
  await vi.waitFor(() => expect(Sortable.get(header)).toBeTruthy())
  const sortable = Sortable.get(header)!
  const gap = wrapper.get('th.c-table-layout-gap').element as HTMLElement
  const cells = [...header.children] as HTMLElement[]
  const filter = sortable.option('filter') as (
    event: Event,
    target: HTMLElement,
    instance: Sortable
  ) => boolean
  expect(filter(new Event('mousedown'), gap, sortable)).toBe(true)
  const event = {
    item: cells[0],
    from: header,
    to: header,
    oldIndex: 0,
    newIndex: 2,
  } as SortableEvent
  sortable.option('onStart')?.(event)
  header.insertBefore(event.item, gap)
  sortable.option('onEnd')?.(event)
  expect([...header.children]).toEqual(cells)
  const moved = wrapper.emitted('column-change')!.at(-1)![0] as TableColumn[]
  expect(moved.map(column => column.key)).toEqual(['b', 'c', 'a', '_actions'])
  expect(moved).not.toContainEqual(
    expect.objectContaining({ className: 'c-table-layout-gap' })
  )
  expect(columns.map(column => column.key)).toEqual(['a', 'b', 'c', '_actions'])
})
