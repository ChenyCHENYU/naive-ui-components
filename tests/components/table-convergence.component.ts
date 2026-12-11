import { describe, expect, test, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import { ElSelect } from 'element-plus'
import C_Table from '../../src/components/C_Table/index.vue'
import type {
  DataRecord,
  TableInstance,
} from '../../src/components/C_Table/types'

const quiet = {
  success: () => undefined,
  warning: () => undefined,
  error: () => undefined,
}

const deferredBatch = () => {
  let resolve!: () => void
  const promise = new Promise<void>(done => {
    resolve = done
  })
  return { promise, resolve }
}

describe('C_Table combined feature contracts', () => {
  test('controlled active rows activate by mouse and keyboard while cell controls keep their own actions', async () => {
    const onRowClick = vi.fn()
    const onCellClick = vi.fn()
    const rows = [{ id: 1 }, { id: 2 }]
    const wrapper = mount(C_Table<{ id: number }>, {
      attrs: { rowProps: () => ({ onClick: onRowClick }) },
      props: {
        data: rows,
        activeRowKey: null,
        columns: [
          {
            key: 'id',
            title: 'ID',
            render: row => h('button', { onClick: onCellClick }, row.id),
          },
        ],
        config: { pagination: false, toolbar: { show: false } },
      },
    })
    const [first, second] = wrapper.findAll('tr[data-c-table-activatable]')
    expect(first!.attributes('aria-selected')).toBe('false')
    await first!.get('button').trigger('click')
    expect(onCellClick).toHaveBeenCalledOnce()
    expect(wrapper.emitted('row-activate')).toBeUndefined()
    await first!.trigger('click')
    await second!.trigger('keydown', { key: ' ' })
    expect(wrapper.emitted('row-activate')).toEqual([
      [rows[0], 1],
      [rows[1], 2],
    ])
    expect(wrapper.emitted('selection-change')).toBeUndefined()
    expect(onRowClick).toHaveBeenCalledTimes(2)
    await wrapper.setProps({ activeRowKey: 2 })
    expect(second!.attributes('aria-selected')).toBe('true')
    expect(first!.attributes('aria-selected')).toBe('false')
    wrapper.unmount()
  })

  test('inline actions use offline presets and lock only the matching row without firing row clicks', async () => {
    let finish!: () => void
    const work = new Promise<void>(resolve => {
      finish = resolve
    })
    const edit = vi.fn(() => work)
    const rowClick = vi.fn()
    const wrapper = mount(C_Table<{ id: number }>, {
      attrs: { rowProps: () => ({ onClick: rowClick }) },
      props: {
        data: [{ id: 1 }, { id: 2 }],
        columns: [
          { key: 'id', title: 'ID' },
          { key: '_actions', title: '操作', fixed: 'right' },
        ],
        config: {
          pagination: false,
          toolbar: { show: false },
          actions: {
            inline: [
              { key: 'edit', disabled: row => row.id === 2, onClick: edit },
            ],
          },
        },
      },
    })
    const [first, second] = wrapper
      .findAll('button')
      .filter(button => button.text() === '编辑')
    // 受限操作列仍允许自然换行，避免文本动作越过单元格右侧。
    expect(
      (first!.element.closest('.el-space') as HTMLElement).style.flexWrap
    ).toBe('wrap')
    expect(first!.find('svg[aria-hidden="true"] path').exists()).toBe(true)
    expect(second!.attributes('disabled')).toBeDefined()
    await first!.trigger('click')
    await first!.trigger('click')
    expect(edit).toHaveBeenCalledExactlyOnceWith({ id: 1 }, 0)
    expect(rowClick).not.toHaveBeenCalled()
    finish()
    await flushPromises()
    expect(first!.attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  test('remote pages retain selected rows and emit one event per user transition', async () => {
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: [{ id: 1, name: 'first' }],
        columns: [{ type: 'selection' }, { key: 'name', title: 'Name' }],
        config: {
          toolbar: { show: false },
          selection: true,
          crossPageSelection: true,
          pagination: { remote: true, total: 2, pageSize: 1 },
        },
      },
    })
    await flushPromises()
    await wrapper
      .findAll<HTMLInputElement>('.el-checkbox input')[1]
      .setValue(
        !wrapper.findAll<HTMLInputElement>('.el-checkbox input')[1].element
          .checked
      )
    await flushPromises()
    expect(wrapper.emitted('selection-change')).toHaveLength(1)
    await wrapper.setProps({ data: [{ id: 2, name: 'second' }] })
    await flushPromises()
    await wrapper
      .findAll<HTMLInputElement>('.el-checkbox input')[1]
      .setValue(
        !wrapper.findAll<HTMLInputElement>('.el-checkbox input')[1].element
          .checked
      )
    await flushPromises()
    expect(wrapper.emitted('selection-change')!.map(event => event[0])).toEqual(
      [[1], [1, 2]]
    )
    expect(wrapper.emitted('selection-change')!.at(-1)![0]).toEqual([1, 2])
    const instance = wrapper.vm as unknown as TableInstance<{
      id: number
      name: string
    }>
    expect(instance.getSelectedRows().map(row => row.name)).toEqual([
      'first',
      'second',
    ])
    expect(instance.crossPageSelection.enabled.value).toBe(true)
    expect(instance.crossPageSelection.selectedCount.value).toBe(2)
    expect([...instance.crossPageSelection.selectedKeys.value]).toEqual([1, 2])
    instance.clearSelection()
    await flushPromises()
    expect(wrapper.emitted('selection-change')).toHaveLength(3)
    expect(instance.getSelectedRows()).toEqual([])
    expect(instance.crossPageSelection.selectedCount.value).toBe(0)
  })

  test.each([
    { selection: { maxSelection: 1 }, multiple: undefined },
    { selection: true, multiple: false },
  ])(
    'remote single selection replaces the previous page selection ($selection, $multiple)',
    async ({ selection, multiple }) => {
      const wrapper = mount(C_Table<{ id: number }>, {
        props: {
          data: [{ id: 1 }],
          columns: [
            { type: 'selection', multiple },
            { key: 'id', title: 'ID' },
          ],
          config: {
            toolbar: { show: false },
            pagination: { remote: true, total: 2, pageSize: 1 },
            selection,
            crossPageSelection: true,
          },
        },
      })
      try {
        const instance = wrapper.vm as unknown as TableInstance<{ id: number }>
        await wrapper.get('input[type=radio]').setValue(true)
        expect(instance.getSelectedRows()).toEqual([{ id: 1 }])
        await wrapper.setProps({ data: [{ id: 2 }] })
        await wrapper.get('input[type=radio]').setValue(true)
        expect(instance.getSelectedRows()).toEqual([{ id: 2 }])
        expect(
          wrapper.emitted('selection-change')?.map(event => event[0])
        ).toEqual([[1], [2]])
      } finally {
        wrapper.unmount()
      }
    }
  )

  test.each([
    { selectionLimit: 2, crossPageLimit: 3 },
    { selectionLimit: 3, crossPageLimit: 2 },
  ])(
    'cross-page multi-selection respects both limits ($selectionLimit, $crossPageLimit)',
    ({ selectionLimit, crossPageLimit }) => {
      const data = [{ id: 1 }, { id: 2 }, { id: 3 }]
      const wrapper = mount(C_Table<{ id: number }>, {
        props: {
          data,
          columns: [{ type: 'selection' }, { key: 'id', title: 'ID' }],
          config: {
            toolbar: { show: false },
            pagination: false,
            selection: { maxSelection: selectionLimit },
            crossPageSelection: { enabled: true, maxSelection: crossPageLimit },
          },
        },
      })
      try {
        const instance = wrapper.vm as unknown as TableInstance<{ id: number }>
        expect(instance.selectRow(1)).toBe(true)
        expect(instance.selectRow(2)).toBe(true)
        expect(instance.selectRow(3)).toBe(false)
        expect(instance.getSelectedRows()).toEqual(data.slice(0, 2))
      } finally {
        wrapper.unmount()
      }
    }
  )

  test('failed expansion makes one request and offers an explicit retry', async () => {
    let calls = 0
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: [{ id: 1 }],
        columns: [{ type: 'expand' }, { key: 'id', title: 'ID' }],
        config: {
          toolbar: { show: false },
          pagination: false,
          feedback: quiet,
          expand: {
            defaultExpandedKeys: [1],
            onLoadData: async () => {
              calls++
              if (calls === 1) throw new Error('offline')
              return [{ id: 'child', name: 'loaded' }]
            },
          },
        },
      },
    })
    await flushPromises()
    await flushPromises()
    expect(calls).toBe(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('加载失败')
    const retry = wrapper
      .findAll('button')
      .find(button => button.text() === '重试')!
    await retry.trigger('click')
    await flushPromises()
    expect(calls).toBe(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('loaded')
  })

  test('custom cell editor receives row context and clearing remains null through save', async () => {
    const source = [{ id: 7, role: 'admin' }]
    const contexts: Array<[object, number]> = []
    const saved: DataRecord[] = []
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: source,
        columns: [
          {
            key: 'role',
            title: 'Role',
            render: (row: DataRecord) => h('span', String(row.role)),
            editRender: (
              value: unknown,
              row: DataRecord,
              index: number,
              { onUpdate }: { onUpdate: (value: unknown) => void }
            ) => {
              contexts.push([row, index])
              return h(ElSelect, {
                modelValue: value as string | null,
                clearable: true,
                valueOnClear: null,
                options: [{ label: 'Admin', value: 'admin' }],
                'onUpdate:modelValue': onUpdate,
              })
            },
          },
        ],
        config: {
          toolbar: { show: false },
          pagination: false,
          edit: {
            mode: 'cell',
            onSave: (row: DataRecord) => {
              saved.push(row)
            },
          },
        },
      },
    })
    const instance = wrapper.vm as unknown as TableInstance
    instance.startEdit(7, 'role')
    await flushPromises()
    expect(contexts.at(-1)).toEqual([source[0], 0])
    wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', null)
    await flushPromises()
    expect(wrapper.getComponent(ElSelect).props('modelValue')).toBeNull()
    expect(source[0].role).toBe('admin')
    await instance.saveEdit()
    expect(saved[0].role).toBeNull()
  })

  test('tree descendants can be selected and edited without changing the original tree', async () => {
    const source = [
      { id: 1, name: 'parent', children: [{ id: 2, name: 'child' }] },
    ]
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: source,
        columns: [{ type: 'selection' }, { key: 'name', title: 'Name' }],
        config: {
          toolbar: { show: false },
          pagination: false,
          tree: { defaultExpandAll: true },
          selection: true,
          edit: { mode: 'row' },
        },
      },
    })
    await flushPromises()
    const instance = wrapper.vm as unknown as TableInstance
    instance.selectRow(2)
    await flushPromises()
    expect(wrapper.emitted('selection-change')).toHaveLength(1)
    expect(wrapper.emitted('selection-change')![0][0]).toEqual([2])
    instance.startEdit(2)
    await flushPromises()
    const editing = instance.getEditingData()!
    editing.name = 'changed'
    await instance.saveEdit()
    const update = wrapper.emitted('update:data')!.at(-1)![0] as typeof source
    expect(update[0].children[0].name).toBe('changed')
    expect(source[0].children[0].name).toBe('child')
  })

  test('batch actions receive the selected tree child with its key', async () => {
    const child = { id: 2, name: 'child' }
    const onClick = vi.fn()
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: [{ id: 1, name: 'parent', children: [child] }],
        columns: [{ type: 'selection' }, { key: 'name', title: 'Name' }],
        config: {
          toolbar: { show: false },
          pagination: false,
          tree: { defaultExpandAll: true },
          selection: true,
          batchActions: {
            enabled: true,
            actions: [{ key: 'batch', label: '批量处理', onClick }],
          },
        },
      },
    })
    try {
      const instance = wrapper.vm as unknown as TableInstance
      instance.selectRow(2)
      await flushPromises()
      const button = wrapper
        .findAll('button')
        .find(item => item.text() === '批量处理')
      await button!.trigger('click')
      expect(onClick).toHaveBeenCalledExactlyOnceWith([2], [child])
    } finally {
      wrapper.unmount()
    }
  })

  test('batch completion preserves a reselected key and clears an unchanged selection after refreshing data', async () => {
    const first = deferredBatch()
    const second = deferredBatch()
    const onClick = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const data = [{ id: 1, name: 'first' }]
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data,
        columns: [{ type: 'selection' }, { key: 'name', title: 'Name' }],
        config: {
          toolbar: { show: false },
          pagination: false,
          selection: true,
          batchActions: {
            enabled: true,
            clearSelectionOnSuccess: true,
            actions: [{ key: 'batch', label: '批量处理', onClick }],
          },
        },
      },
    })
    try {
      const instance = wrapper.vm as unknown as TableInstance
      const clickRow = () =>
        wrapper
          .findAll<HTMLInputElement>('.el-checkbox input')[1]
          .setValue(
            !wrapper.findAll<HTMLInputElement>('.el-checkbox input')[1].element
              .checked
          )
      const clickBatch = () =>
        wrapper.get('.batch-actions-bar button').trigger('click')
      await clickRow()
      await clickBatch()
      expect(onClick).toHaveBeenNthCalledWith(1, [1], data)

      await clickRow()
      await clickRow()
      first.resolve()
      await flushPromises()
      expect(instance.getSelectedRows()).toEqual(data)

      await clickBatch()
      expect(onClick).toHaveBeenNthCalledWith(2, [1], data)
      const refreshed = [{ id: 1, name: 'refreshed' }]
      await wrapper.setProps({ data: refreshed })
      expect(instance.getSelectedRows()).toEqual(refreshed)
      second.resolve()
      await flushPromises()
      expect(instance.getSelectedRows()).toEqual([])
    } finally {
      first.resolve()
      second.resolve()
      wrapper.unmount()
    }
  })

  test('overlapping remote batch actions only clear their unchanged selection', async () => {
    const first = deferredBatch()
    const second = deferredBatch()
    const onFirst = vi.fn(() => first.promise)
    const onSecond = vi.fn(() => second.promise)
    const firstRow = { id: 1, name: 'first' }
    const secondRow = { id: 2, name: 'second' }
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: [firstRow],
        columns: [{ type: 'selection' }, { key: 'name', title: 'Name' }],
        config: {
          toolbar: { show: false },
          pagination: { remote: true, total: 2, pageSize: 1 },
          selection: true,
          crossPageSelection: true,
          batchActions: {
            enabled: true,
            clearSelectionOnSuccess: true,
            actions: [
              { key: 'first', label: '首次处理', onClick: onFirst },
              { key: 'second', label: '再次处理', onClick: onSecond },
            ],
          },
        },
      },
    })
    try {
      const instance = wrapper.vm as unknown as TableInstance
      await wrapper
        .findAll<HTMLInputElement>('.el-checkbox input')[1]
        .setValue(
          !wrapper.findAll<HTMLInputElement>('.el-checkbox input')[1].element
            .checked
        )
      await wrapper.findAll('.batch-actions-bar button')[0].trigger('click')
      expect(onFirst).toHaveBeenCalledExactlyOnceWith([1], [firstRow])
      await wrapper.setProps({ data: [secondRow] })
      await wrapper
        .findAll<HTMLInputElement>('.el-checkbox input')[1]
        .setValue(
          !wrapper.findAll<HTMLInputElement>('.el-checkbox input')[1].element
            .checked
        )
      await wrapper.findAll('.batch-actions-bar button')[1].trigger('click')
      expect(onSecond).toHaveBeenCalledExactlyOnceWith(
        [1, 2],
        [firstRow, secondRow]
      )

      first.resolve()
      await flushPromises()
      expect(instance.getSelectedRows()).toEqual([firstRow, secondRow])
      second.resolve()
      await flushPromises()
      expect(instance.getSelectedRows()).toEqual([])
      expect(
        wrapper.emitted('selection-change')!.map(event => event[0])
      ).toEqual([[1], [1, 2], []])
    } finally {
      first.resolve()
      second.resolve()
      wrapper.unmount()
    }
  })

  test('dynamic row insertion uses the table string row key', () => {
    const wrapper = mount(C_Table<DataRecord>, {
      props: {
        data: [{ uuid: 'existing', name: 'First' }],
        rowKey: 'uuid',
        columns: [{ key: 'name', title: 'Name' }],
        config: {
          toolbar: { show: false },
          pagination: false,
          feedback: quiet,
          dynamicRows: true,
        },
      },
    })
    ;(wrapper.vm as unknown as TableInstance).addRow()
    const update = wrapper.emitted('update:data')!.at(-1)![0] as DataRecord[]
    expect(typeof update[1].uuid).toBe('string')
    expect(update[1].uuid).not.toBe('existing')
  })
})
