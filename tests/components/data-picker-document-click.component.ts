import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { NModal, NSelect } from 'naive-ui'
import { defineComponent, h, ref } from 'vue'
import C_DataPicker from '../../src/components/C_DataPicker/index.vue'
import C_Table from '../../src/components/C_Table/index.vue'
import C_Tree from '../../src/components/C_Tree/index.vue'
import type {
  DataPickerExpose,
  DataPickerSourceInput,
} from '../../src/components/C_DataPicker/types'
import type { TableInstance } from '../../src/components/C_Table/types'

function clickWithDocumentCapture(element: Element): void {
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  ;(element as HTMLElement).click()
}

test('a teleported query option belongs to its picker while selecting it', async () => {
  const request = vi.fn(async () => ({ rows: [], total: 0 }))
  const wrapper = mount(C_DataPicker<{ id: number }, { group?: string }>, {
    attachTo: document.body,
    props: {
      source: { rowKey: 'id', label: row => String(row.id), request },
      columns: [],
      presentation: 'popover',
    },
    slots: {
      query: ({ submit }) =>
        h(NSelect, {
          virtualScroll: false,
          options: [{ label: 'Materials', value: 'materials' }],
          'onUpdate:value': (group: string) => submit({ group }),
        }),
    },
  })
  wrapper.vm.open()
  await flushPromises()
  const select = wrapper.getComponent(NSelect)
  await select.get('.n-base-selection').trigger('click')
  await flushPromises()
  const option = document.querySelector<HTMLElement>('.n-base-select-option')!
  expect(option.textContent).toContain('Materials')
  expect(option.closest('.c-data-picker__panel')).toBeNull()
  clickWithDocumentCapture(option)
  await flushPromises()
  expect(wrapper.emitted('cancel')).toBeUndefined()
  expect(request).toHaveBeenLastCalledWith(
    expect.objectContaining({
      filters: { group: 'materials' },
    })
  )
  expect(wrapper.get('input').attributes('aria-expanded')).toBe('true')
})

test.each(['modal', 'inline'] as const)(
  'Escape cancels composition before it dismisses the %s picker',
  async presentation => {
    const wrapper = mount(C_DataPicker<{ id: number }>, {
      attachTo: document.body,
      props: {
        presentation,
        source: {
          rowKey: 'id',
          label: row => String(row.id),
          request: async () => ({ rows: [], total: 0 }),
        },
        columns: [],
      },
    })
    wrapper.vm.open()
    await flushPromises()
    const input = wrapper.getComponent({ name: 'PickerPanel' }).get('input')
    const escape = (isComposing: boolean) =>
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
        isComposing,
      })
    const composition = escape(true)
    input.element.dispatchEvent(composition)
    await flushPromises()
    expect(composition.defaultPrevented).toBe(false)
    expect(wrapper.emitted('cancel')).toBeUndefined()
    input.element.dispatchEvent(escape(false))
    await flushPromises()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  }
)

test('clicking outside closes a quick picker without stealing focus', async () => {
  const wrapper = mount(C_DataPicker<{ id: number }>, {
    props: {
      source: {
        rowKey: 'id',
        label: row => String(row.id),
        request: async () => ({ rows: [], total: 0 }),
      },
      columns: [],
      presentation: 'popover',
    },
    attachTo: document.body,
  })
  const outside = document.createElement('button')
  document.body.append(outside)
  const input = wrapper.get<HTMLInputElement>('.c-data-picker__trigger input')
  input.element.focus()
  await flushPromises()
  expect(input.attributes('aria-expanded')).toBe('true')

  outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  outside.focus()
  outside.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  await flushPromises()
  expect(wrapper.emitted('cancel')).toHaveLength(1)
  expect(input.attributes('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(outside)
})

test('successful confirmation leaves a selection session opened from its callback intact', async () => {
  const picker = ref<DataPickerExpose>()
  const value = ref<number | null>(null)
  const row = { id: 1 }
  const source: DataPickerSourceInput<typeof row, object, number> = {
    rowKey: 'id',
    label: row => String(row.id),
    request: async () => ({ rows: [row], total: 1 }),
  }
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(C_DataPicker<typeof row, object, false, number>, {
          ref: picker,
          source,
          columns: [],
          modelValue: value.value,
          'onUpdate:modelValue': next => (value.value = next),
          onSelect: () => picker.value?.open(),
        })
    )
  )
  const instance = picker.value!
  const table = () =>
    wrapper.getComponent(C_Table).vm as unknown as TableInstance<typeof row>
  instance.open()
  await flushPromises()
  await vi.dynamicImportSettled()
  expect(table().selectRow(row.id)).toBe(true)
  expect(await instance.confirm()).toBe(true)
  await flushPromises()
  expect(value.value).toBe(row.id)
  expect(wrapper.getComponent(NModal).props('show')).toBe(true)
  expect(table().getSelectedRows()).toEqual([row])
  expect(wrapper.getComponent(C_DataPicker).emitted('cancel')).toBeUndefined()
})

test('a real document-captured trigger click keeps keyword, category and checked rows when switching to the full modal', async () => {
  interface Row {
    id: number
    name: string
  }
  interface Filters {
    factory?: string
    category?: string
  }
  const records: Row[] = [{ id: 0, name: '合金零' }]
  const source: DataPickerSourceInput<Row, Filters> = {
    rowKey: 'id',
    label: row => row.name,
    request: vi.fn(async () => ({ rows: records, total: records.length })),
  }
  const wrapper = mount(C_DataPicker<Row, Filters>, {
    props: {
      source,
      columns: [{ key: 'name', title: '名称' }],
      multiple: true,
      presentation: 'popover',
      fixedFilters: { factory: 'A' },
      navigation: {
        field: 'category',
        options: [{ key: 'metal', label: '合金' }],
      },
    },
    attachTo: document.body,
  })
  const input = wrapper.get<HTMLInputElement>('.c-data-picker__trigger input')
  input.element.focus()
  await flushPromises()
  await input.setValue('合金')
  await input.trigger('keydown', { key: 'Enter' })
  await flushPromises()
  await wrapper
    .getComponent(C_Tree)
    .get('.n-tree-node-content')
    .trigger('click')
  await flushPromises()
  const nativeTable = wrapper.getComponent(C_Table)
  await nativeTable.get('.n-checkbox').trigger('click')
  await flushPromises()
  expect(
    (nativeTable.vm as unknown as TableInstance<Row>).getSelectedRows()
  ).toEqual([records[0]])
  const lastQuery = vi.mocked(source.request).mock.calls.at(-1)![0]
  expect(lastQuery).toMatchObject({
    search: '合金',
    filters: { factory: 'A', category: 'metal' },
  })
  const calls = vi.mocked(source.request).mock.calls.length

  const captured = vi.fn()
  document.addEventListener('mouseup', captured, true)
  try {
    const more = wrapper.get('.c-data-picker__more').element
    clickWithDocumentCapture(more)
    await flushPromises()
    expect(captured).toHaveBeenCalledOnce()
    expect(captured.mock.calls[0][0].target).toBe(more)
    expect(wrapper.getComponent(NModal).props('show')).toBe(true)
    const modalTable = wrapper.getComponent(C_Table)
      .vm as unknown as TableInstance<Row>
    expect(modalTable.getSelectedRows()).toEqual([records[0]])
    expect(vi.mocked(source.request).mock.calls).toHaveLength(calls)
    for (const [query] of vi.mocked(source.request).mock.calls.slice(calls)) {
      expect(query).toMatchObject({
        search: '合金',
        filters: { factory: 'A', category: 'metal' },
      })
    }
    const panel = wrapper.getComponent({ name: 'PickerPanel' })
    expect(
      panel.get('input[aria-label="搜索候选数据"]').element
    ).toHaveProperty('value', '合金')
    expect(
      panel.getComponent({ name: 'C_Tree' }).props('selectedKeys')
    ).toEqual(['metal'])
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  } finally {
    document.removeEventListener('mouseup', captured, true)
    wrapper.unmount()
  }
})
