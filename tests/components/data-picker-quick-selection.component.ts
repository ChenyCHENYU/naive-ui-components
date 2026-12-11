import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { effectScope, h, nextTick } from 'vue'
import { ElButton, ElPopover } from 'element-plus'
import TableSurface from '../../src/components/C_Table/components/TableSurface'
import Picker from '../../src/components/C_DataPicker/index.vue'
import Panel from '../../src/components/C_DataPicker/PickerPanel.vue'
import { usePickerKeyboard } from '../../src/components/C_DataPicker/usePickerKeyboard'
import type {
  DataPickerProps,
  DataPickerSourceInput,
} from '../../src/components/C_DataPicker/types'

interface Row {
  id: number
  name: string
  enabled: boolean
}
const rows: Row[] = [
  { id: 0, name: '零', enabled: true },
  { id: 1, name: '禁选', enabled: false },
  { id: 2, name: '二', enabled: true },
]
const source = (): DataPickerSourceInput<Row> => ({
  rowKey: 'id',
  label: row => row.name,
  request: vi.fn(async () => ({ rows, total: rows.length })),
  resolve: vi.fn(async values => rows.filter(row => values.includes(row.id))),
})
const setup = (props: Partial<DataPickerProps<Row>> = {}) =>
  mount(Picker<Row>, {
    props: {
      source: source(),
      columns: [{ key: 'name', title: '名称' }],
      presentation: 'popover',
      rowCheckable: row => row.enabled,
      ...props,
    },
    attachTo: document.body,
  })
const open = async (wrapper: ReturnType<typeof setup>) => {
  wrapper.get<HTMLInputElement>('.c-data-picker__trigger input').element.focus()
  await flushPromises()
  await vi.waitFor(() =>
    expect(wrapper.getComponent(Panel).findAll('tbody tr')).toHaveLength(3)
  )
}
const confirm = (wrapper: ReturnType<typeof setup>) =>
  wrapper.findAllComponents(ElButton).find(button => button.text() === '确定')!

test('single selection keeps the existing confirmation by default', async () => {
  const normal = setup()
  await open(normal)
  await normal
    .getComponent(Panel)
    .findAll('tbody tr')[0]
    .get('input[type=radio]')
    .setValue(true)
  expect(normal.emitted('update:modelValue')).toBeUndefined()
  await confirm(normal).trigger('click')
  await flushPromises()
  expect(normal.emitted('update:modelValue')).toEqual([[0]])
  normal.unmount()
})

test.each([false, true])(
  'quick selection confirms once (radio=%s)',
  async radio => {
    const adapter = source()
    const wrapper = setup({ source: adapter, commitOnSelect: true })
    await open(wrapper)
    await wrapper.getComponent(Panel).findAll('tbody tr')[1].trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    const row = wrapper.getComponent(Panel).findAll('tbody tr')[2]
    await (radio
      ? row.get('input[type=radio]').setValue(true)
      : row.trigger('click'))
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toEqual([[2]])
    expect(adapter.resolve).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('cancel')).toBeUndefined()
    expect(document.activeElement).toBe(
      wrapper.get('.c-data-picker__trigger input').element
    )
    wrapper.unmount()
  }
)

test('candidate arrows skip disabled rows; Enter selects a draft and Escape restores focus', async () => {
  const wrapper = setup()
  await open(wrapper)
  const scroll = vi.spyOn(
    wrapper.getComponent(TableSurface).vm.$.exposed!,
    'scrollTo'
  )
  const input = wrapper.get('.c-data-picker__trigger input')
  expect(
    wrapper.getComponent(Panel).findAll('input[type="text"]')
  ).toHaveLength(0)
  await input.trigger('keydown', { key: 'ArrowDown' })
  await flushPromises()
  const first = wrapper.getComponent(Panel).findAll('tbody tr')[0]
  expect(document.activeElement).toBe(first.element)
  await first.trigger('keydown', { key: 'ArrowDown' })
  await flushPromises()
  const last = wrapper.getComponent(Panel).findAll('tbody tr')[2]
  expect(document.activeElement).toBe(last.element)
  expect(scroll).not.toHaveBeenCalled()
  await last.trigger('keydown', { key: 'Enter' })
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(
    last.get<HTMLInputElement>('input[type="radio"]').element.checked
  ).toBe(true)
  await last.trigger('keydown', { key: 'Escape' })
  await flushPromises()
  expect(document.activeElement).toBe(input.element)
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  wrapper.unmount()
})

test.each([false, true])(
  'pending remote results respect focus after ArrowDown (moved=%s)',
  async moved => {
    let finish!: (result: { rows: Row[]; total: number }) => void
    const adapter = source()
    adapter.request = vi.fn(
      () =>
        new Promise<{ rows: Row[]; total: number }>(resolve => {
          finish = resolve
        })
    )
    const wrapper = setup({ source: adapter })
    const input = wrapper.get<HTMLInputElement>('.c-data-picker__trigger input')
    const more = wrapper.get<HTMLButtonElement>('.c-data-picker__more')
    try {
      input.element.focus()
      await vi.waitFor(() => expect(adapter.request).toHaveBeenCalledOnce())
      await input.trigger('keydown', { key: 'ArrowDown' })
      if (moved) more.element.focus()

      finish({ rows, total: rows.length })
      const panel = wrapper.getComponent(Panel)
      await vi.waitFor(() => expect(panel.findAll('tbody tr')).toHaveLength(3))
      await flushPromises()
      expect(document.activeElement).toBe(
        moved ? more.element : panel.findAll('tbody tr')[0].element
      )
    } finally {
      wrapper.unmount()
    }
  }
)

test('a settled empty result cannot transfer a prior ArrowDown to the next search', async () => {
  let finish!: (result: { rows: Row[]; total: number }) => void
  const adapter = source()
  const request = vi
    .fn(async () => ({ rows, total: rows.length }))
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve
        })
    )
  adapter.request = request
  const wrapper = setup({ source: adapter })
  const input = wrapper.get<HTMLInputElement>('.c-data-picker__trigger input')
  try {
    input.element.focus()
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce())
    await input.trigger('keydown', { key: 'ArrowDown' })
    finish({ rows: [], total: 0 })
    await flushPromises()
    expect(document.activeElement).toBe(input.element)

    await input.setValue('零')
    await input.trigger('keydown', { key: 'Enter' })
    const panel = wrapper.getComponent(Panel)
    await vi.waitFor(() => expect(panel.findAll('tbody tr')).toHaveLength(3))
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(2)
    expect(document.activeElement).toBe(input.element)
  } finally {
    wrapper.unmount()
  }
})

test.each([false, true])(
  'a virtual candidate takes focus only when keyboard navigation still owns it (moved=%s)',
  async moved => {
    const scope = effectScope()
    const fixture = document.createElement('div')
    const first = document.createElement('button')
    const otherControl = document.createElement('button')
    const target = document.createElement('button')
    fixture.append(first, otherControl)
    document.body.append(fixture)
    const firstRow = rows[0]
    const targetRow = rows[2]
    const reveal = vi.fn()
    const keyboard = scope.run(() =>
      usePickerKeyboard({
        rows: () => rows,
        loading: () => false,
        enabled: () => true,
        key: row => row.id,
        selectable: row => row.enabled,
        selected: () => false,
        choose: vi.fn(),
        reveal,
        immediate: () => false,
      })
    )!
    try {
      const firstProps = keyboard.rowProps(firstRow)
      firstProps.ref?.(first)
      if (firstProps.onFocus)
        first.addEventListener('focus', firstProps.onFocus)
      first.focus()
      // 虚拟窗口先卸载当前行，再挂载目标行。
      expect(keyboard.navigate(1, first)).toBe(true)
      expect(reveal).toHaveBeenCalledWith(targetRow)
      await nextTick()
      if (moved) otherControl.focus()
      else first.blur()
      first.remove()
      fixture.append(target)
      keyboard.rowProps(targetRow).ref?.(target)
      await nextTick()

      expect(document.activeElement).toBe(moved ? otherControl : target)
    } finally {
      scope.stop()
      fixture.remove()
    }
  }
)

test('readonly and dismissed quick search leave host keyboard events available', async () => {
  const adapter = source()
  const wrapper = setup({ source: adapter, readonly: true })
  const trigger = wrapper.get<HTMLInputElement>('.c-data-picker__trigger input')
  const hostKeys = vi.fn()
  wrapper.element.addEventListener('keydown', hostKeys)
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    })
    trigger.element.dispatchEvent(event)
    return event.defaultPrevented
  }
  try {
    expect([press('Escape'), press('Enter'), press('ArrowDown')]).toEqual([
      false,
      false,
      false,
    ])
    expect(hostKeys).toHaveBeenCalledTimes(3)
    expect(adapter.request).not.toHaveBeenCalled()

    await wrapper.setProps({ readonly: false })
    await open(wrapper)
    expect(press('Escape')).toBe(true)
    await flushPromises()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(hostKeys).toHaveBeenCalledTimes(3)
    expect(press('Escape')).toBe(false)
    expect(hostKeys).toHaveBeenCalledTimes(4)
  } finally {
    wrapper.unmount()
  }
})

test.each([true, false])(
  'pending confirmation cannot publish after cancellation/scope change (cancel=%s)',
  async cancel => {
    let finish!: (rows: readonly Row[]) => void
    const adapter = source()
    adapter.resolve = vi.fn(
      () =>
        new Promise<readonly Row[]>(resolve => {
          finish = resolve
        })
    )
    const wrapper = setup({ source: adapter, commitOnSelect: true, scope: 'A' })
    await open(wrapper)
    await wrapper.getComponent(Panel).findAll('tbody tr')[0].trigger('click')
    await wrapper.getComponent(Panel).findAll('tbody tr')[2].trigger('click')
    expect(adapter.resolve).toHaveBeenCalledTimes(1)
    if (cancel)
      await wrapper
        .get('.c-data-picker__trigger input')
        .trigger('keydown', { key: 'Escape' })
    else await wrapper.setProps({ scope: 'B' })
    finish([rows[0]])
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  }
)

test('popup options reach the surface; custom query and full modal retain their own search', async () => {
  const wrapper = setup({
    popup: {
      width: 'trigger',
      maxHeight: 180,
      placement: 'top-start',
      to: false,
    },
  })
  await open(wrapper)
  expect(wrapper.getComponent(ElPopover).props()).toMatchObject({
    width: 640,
    placement: 'top-start',
    teleported: false,
  })
  expect(wrapper.getComponent(TableSurface).props('maxHeight')).toBe(180)
  await wrapper.get('.c-data-picker__more').trigger('click')
  await flushPromises()
  expect(
    wrapper
      .getComponent(Panel)
      .find('input[aria-label="搜索候选数据"]')
      .exists()
  ).toBe(true)
  wrapper.unmount()
  const custom = mount(Picker<Row>, {
    props: { source: source(), columns: [], presentation: 'popover' },
    slots: { query: () => h('input', { 'aria-label': '业务筛选' }) },
    attachTo: document.body,
  })
  custom.get<HTMLInputElement>('.c-data-picker__trigger input').element.focus()
  await flushPromises()
  expect(
    custom.getComponent(Panel).find('[aria-label="业务筛选"]').exists()
  ).toBe(true)
  custom.unmount()
})

test('opt-in closed tags remove one identity, preserve unresolved values and respect readonly', async () => {
  const wrapper = setup({
    multiple: true,
    modelValue: [0, 2, 99],
    maxTagCount: 1,
  })
  await flushPromises()
  expect(wrapper.findAll('.c-data-picker__value-tag')).toHaveLength(1)
  expect(wrapper.get('.c-data-picker__tag-count').text()).toBe('+2')
  const input = wrapper.get<HTMLInputElement>('.c-data-picker__trigger input')
  input.element.focus()
  await flushPromises()
  expect(wrapper.find('.c-data-picker__value-tag').exists()).toBe(false)
  expect(document.activeElement).toBe(input.element)
  await input.trigger('keydown', { key: 'Escape' })
  await flushPromises()
  expect(wrapper.get('.c-data-picker__trigger input').element).toBe(
    input.element
  )
  await wrapper.get('.c-data-picker__value-tag .el-tag__close').trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([[[2, 99]]])
  expect(wrapper.emitted('select')).toEqual([[[rows[2]]]])
  await wrapper.setProps({ readonly: true })
  expect(
    wrapper.find('.c-data-picker__value-tag .el-tag__close').exists()
  ).toBe(false)
  wrapper.unmount()
})

test('a custom popover trigger retains the default search field', async () => {
  const wrapper = mount(Picker<Row>, {
    props: { source: source(), columns: [], presentation: 'popover' },
    slots: { trigger: ({ open }) => h('button', { onClick: open }, '选择') },
    attachTo: document.body,
  })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(
    wrapper
      .getComponent(Panel)
      .find('input[aria-label="搜索候选数据"]')
      .exists()
  ).toBe(true)
  wrapper.unmount()
})

test('failed eligibility keeps the draft open and retrying the same row revalidates', async () => {
  let valid = false
  const adapter = source()
  adapter.resolve = vi.fn(async () => (valid ? [rows[2]] : []))
  const wrapper = setup({ source: adapter, commitOnSelect: true })
  await open(wrapper)
  await wrapper.getComponent(Panel).findAll('tbody tr')[2].trigger('click')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(wrapper.getComponent(Panel).get('[role="alert"]').text()).toContain(
    '已失效'
  )
  valid = true
  await wrapper.getComponent(Panel).findAll('tbody tr')[2].trigger('click')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toEqual([[2]])
  expect(adapter.resolve).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})

test('nested cell actions remain independent of immediate row selection', async () => {
  const clicked = vi.fn()
  const wrapper = setup({
    commitOnSelect: true,
    columns: [
      {
        key: 'name',
        title: '名称',
        render: row => h('button', { onClick: clicked }, row.name),
      },
    ],
  })
  await open(wrapper)
  await wrapper
    .getComponent(Panel)
    .findAll('tbody tr')[0]
    .get('button')
    .trigger('click')
  expect(clicked).toHaveBeenCalledOnce()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  wrapper.unmount()
})

test('ArrowUp starts at the last candidate and keyboard confirmation respects composition', async () => {
  const wrapper = setup({ commitOnSelect: true })
  await open(wrapper)
  const input = wrapper.get('.c-data-picker__trigger input')
  await input.trigger('keydown', { key: 'ArrowUp', isComposing: true })
  expect(document.activeElement).toBe(input.element)
  await input.trigger('keydown', { key: 'ArrowUp' })
  await flushPromises()
  const last = wrapper.getComponent(Panel).findAll('tbody tr')[2]
  expect(document.activeElement).toBe(last.element)
  await last.trigger('keydown', { key: 'Enter' })
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toEqual([[2]])
  wrapper.unmount()
})

test.each(['modal', 'multiple'] as const)(
  'immediate selection leaves %s confirmation unchanged',
  async mode => {
    const wrapper = setup({
      presentation: mode === 'modal' ? 'modal' : 'popover',
      multiple: mode === 'multiple',
      commitOnSelect: true,
    })
    if (mode === 'modal') {
      await wrapper.get('.c-data-picker__open').trigger('click')
      await flushPromises()
    } else await open(wrapper)
    const candidate = wrapper.getComponent(Panel).findAll('tbody tr')[0]
    await candidate
      .get(mode === 'modal' ? 'input[type=radio]' : 'input[type=checkbox]')
      .setValue(true)
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  }
)

test('when every candidate is disabled the empty navigation target stays in the panel', async () => {
  const wrapper = setup({ rowCheckable: () => false })
  await open(wrapper)
  await wrapper
    .get('.c-data-picker__trigger input')
    .trigger('keydown', { key: 'ArrowDown' })
  await flushPromises()
  expect(document.activeElement).toBe(
    wrapper.getComponent(Panel).get('.c-data-picker__content').element
  )
  await wrapper
    .getComponent(Panel)
    .get('.c-data-picker__content')
    .trigger('keydown', { key: 'Escape' })
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  wrapper.unmount()
})
