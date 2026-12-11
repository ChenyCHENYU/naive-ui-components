import { afterEach, expect, test, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { h, nextTick } from 'vue'
import {
  ElButton,
  ElDatePicker,
  ElForm,
  ElInput,
  ElInputNumber,
  ElSelectV2,
} from 'element-plus'
import { C_Select } from '../../src/components/C_Select'
import FormSearchComponent from '../../src/components/C_FormSearch/index.vue'
import type {
  SearchFieldContext,
  SearchFormParams,
} from '../../src/components/C_FormSearch/types'

const Search = FormSearchComponent<SearchFormParams>

test('presets update only editable configured conditions and never execute or forge an applied snapshot', async () => {
  const onSearch = vi.fn().mockResolvedValue(undefined)
  const wrapper = mount(Search, {
    props: {
      modelValue: {
        org: 'A',
        keyword: 'old',
        quantity: 2,
        enabled: true,
        hidden: 'secret',
        locked: 'stay',
        pageNum: 7,
      },
      formItemList: [
        { type: 'input', prop: 'org', fixed: true },
        { type: 'input', prop: 'keyword' },
        { type: 'number', prop: 'quantity' },
        {
          type: 'select',
          prop: 'enabled',
          list: [
            { value: false, label: 'No' },
            { value: true, label: 'Yes' },
          ],
        },
        { type: 'input', prop: 'hidden', show: false },
        { type: 'input', prop: 'locked', readonly: true },
      ],
      config: { onSearch },
    },
  })
  expect(
    wrapper.vm.applyPreset({
      org: 'B',
      keyword: 'new',
      quantity: 0,
      enabled: false,
      hidden: 'wrong',
      locked: 'wrong',
      pageNum: 99,
      extra: 'wrong',
    })
  ).toBe(true)
  await flushPromises()
  expect(wrapper.vm.formParams).toEqual({
    org: 'A',
    keyword: 'new',
    quantity: 0,
    enabled: false,
    hidden: 'secret',
    locked: 'stay',
    pageNum: 7,
  })
  expect(onSearch).not.toHaveBeenCalled()
  expect(wrapper.vm.appliedParams).toBeNull()
  expect(wrapper.emitted('update:modelValue')).toHaveLength(1)
  expect(
    wrapper.vm.applyPreset({ keyword: 'new', quantity: 0, enabled: false })
  ).toBe(true)
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toHaveLength(1)
  expect(await wrapper.vm.searchFn()).toBe(true)
  expect(wrapper.vm.appliedParams?.quantity).toBe(0)
  wrapper.unmount()
  expect(wrapper.vm.applyPreset({ keyword: 'late' })).toBe(false)
})

test('an explicit false task result does not advance the successful query snapshot', async () => {
  const onSearch = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(false)
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'first' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { onSearch },
    },
  })
  expect(await wrapper.vm.searchFn()).toBe(true)
  await wrapper.get('input').setValue('second')
  expect(await wrapper.vm.searchFn()).toBe(false)
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'first' })
  expect(wrapper.emitted('applied')).toHaveLength(1)
  wrapper.unmount()
})
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((accept, decline) => {
    resolve = accept
    reject = decline
  })
  return { promise, resolve, reject }
}
afterEach(() => vi.unstubAllGlobals())

test('reset-and-search replaces the running query once and ignores its stale result', async () => {
  const oldRequest = deferred<boolean>()
  const resetRequest = deferred<boolean>()
  const onSearch = vi
    .fn()
    .mockReturnValueOnce(oldRequest.promise)
    .mockReturnValueOnce(resetRequest.promise)
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'old' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { onSearch, searchOnReset: true },
    },
  })
  const pending = wrapper.vm.searchFn()
  await flushPromises()
  await wrapper.setProps({ loading: true })
  await wrapper.get('button[aria-label="重置"]').trigger('click')
  await flushPromises()
  await wrapper.get('input').setValue('another draft')
  await wrapper.get('button[aria-label="重置"]').trigger('click')
  await flushPromises()

  expect(onSearch.mock.calls).toEqual([[{ keyword: 'old' }], [{ keyword: '' }]])
  expect(wrapper.vm.formParams).toEqual({ keyword: '' })
  expect(wrapper.emitted('reset')).toEqual([
    [{ keyword: '' }],
    [{ keyword: '' }],
  ])
  resetRequest.resolve(true)
  await flushPromises()
  oldRequest.resolve(true)
  expect(await pending).toBe(false)
  expect(wrapper.vm.appliedParams).toEqual({ keyword: '' })
  expect(wrapper.emitted('applied')).toEqual([[{ keyword: '' }]])
  wrapper.unmount()
})

test('reset-and-search observes external loading and retains the last successful result on failure', async () => {
  const onSearch = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false)
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'old' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { onSearch, searchOnReset: true },
    },
  })
  expect(await wrapper.vm.searchFn()).toBe(true)
  await wrapper.setProps({ loading: true })
  expect(
    wrapper.get('button[aria-label="重置"]').attributes('disabled')
  ).toBeDefined()
  wrapper.vm.cleanFn()
  expect(wrapper.vm.formParams).toEqual({ keyword: 'old' })
  expect(onSearch).toHaveBeenCalledTimes(1)

  await wrapper.setProps({ loading: false })
  wrapper.vm.cleanFn()
  await flushPromises()
  expect(wrapper.vm.formParams).toEqual({ keyword: '' })
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'old' })
  expect(wrapper.vm.hasUnappliedChanges).toBe(true)
  expect(onSearch).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})

test('an event-only search slot can refresh after reset without marking a result applied', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'old' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { searchOnReset: true },
    },
  })
  wrapper.vm.cleanFn()
  await flushPromises()
  expect(wrapper.emitted('reset')).toEqual([[{ keyword: '' }]])
  expect(wrapper.emitted('search')).toEqual([[{ keyword: '' }]])
  expect(wrapper.vm.appliedParams).toBeNull()
  wrapper.unmount()
})

test('updating one select preserves the option array of another select', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { line: 1, available: false },
      formItemList: [
        {
          type: 'select',
          prop: 'line',
          list: [
            { label: 'Line A', value: 1 },
            { label: 'Line B', value: 2 },
          ],
        },
        {
          type: 'select',
          prop: 'available',
          list: [{ label: 'Offline', value: false }],
        },
      ],
    },
  })
  const [line, available] = wrapper.findAllComponents(ElSelectV2)
  const options = available.props('options')
  line.vm.$emit('update:modelValue', 2)
  await nextTick()
  expect(wrapper.vm.formParams.line).toBe(2)
  expect(available.props('options')).toBe(options)
  wrapper.unmount()
})

test('successful requests apply their isolated snapshot while later draft changes stay editable', async () => {
  const request = deferred<void>()
  const onSearch = vi.fn((params: SearchFormParams) => {
    params.keyword = 'callback mutation'
    return request.promise
  })
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'requested' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { onSearch },
    },
  })
  expect(wrapper.vm.appliedParams).toBeNull()
  const pending = wrapper.vm.searchFn()
  await flushPromises()
  expect(wrapper.emitted('applied')).toBeUndefined()
  await wrapper.get('input').setValue('new draft')
  request.resolve()
  expect(await pending).toBe(true)
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'requested' })
  expect(wrapper.vm.formParams).toEqual({ keyword: 'new draft' })
  expect(wrapper.vm.hasUnappliedChanges).toBe(true)
  expect(wrapper.emitted('applied')).toEqual([[{ keyword: 'requested' }]])
  wrapper.vm.cleanFn()
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'requested' })
  expect(wrapper.vm.formParams.keyword).toBe('')
  wrapper.unmount()
})

test('request failure preserves the last applied query and permits retry', async () => {
  const feedback = { error: vi.fn() }
  const onSearch = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(undefined)
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'first' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { onSearch, feedback },
    },
  })
  expect(await wrapper.vm.searchFn()).toBe(true)
  await wrapper.get('input').setValue('second')
  expect(await wrapper.vm.searchFn()).toBe(false)
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'first' })
  expect(wrapper.emitted('applied')).toHaveLength(1)
  expect(feedback.error).toHaveBeenCalledTimes(1)
  expect(await wrapper.vm.searchFn()).toBe(true)
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'second' })
  wrapper.unmount()
})

test('fixed scope remains locked and reset-safe, and a late response cannot apply after scope replacement', async () => {
  const request = deferred<void>()
  const wrapper = mount(Search, {
    props: {
      modelValue: { tenant: '001', keyword: 'first' },
      formItemList: [
        { type: 'input', prop: 'tenant', fixed: true, defaultValue: 'wrong' },
        { type: 'input', prop: 'keyword' },
      ],
      config: { onSearch: () => request.promise },
    },
  })
  const [tenant] = wrapper.findAllComponents(ElInput)
  tenant.vm.$emit('update:modelValue', 'unsafe')
  expect(wrapper.vm.formParams.tenant).toBe('001')
  wrapper.vm.cleanFn()
  expect(wrapper.vm.formParams.tenant).toBe('001')
  await wrapper.get('input:not([disabled])').setValue('request')
  const pending = wrapper.vm.searchFn()
  await flushPromises()
  await wrapper.setProps({
    modelValue: { tenant: '002', keyword: 'new scope' },
  })
  request.resolve()
  expect(await pending).toBe(false)
  expect(wrapper.vm.appliedParams).toBeNull()
  expect(wrapper.emitted('applied')).toBeUndefined()
  wrapper.unmount()
})

test('switching query scope allows a fresh query while rejecting stale results and feedback', async () => {
  const stale = deferred<void>()
  const feedback = { error: vi.fn() }
  const onSearch = vi
    .fn()
    .mockReturnValueOnce(true)
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true)
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: '炉次' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
      config: { queryScope: 'actual', onSearch, feedback },
    },
  })

  expect(await wrapper.vm.searchFn()).toBe(true)
  const pending = wrapper.vm.searchFn()
  await flushPromises()
  expect(onSearch).toHaveBeenCalledTimes(2)
  expect(await wrapper.vm.searchFn()).toBe(false)

  await wrapper.setProps({
    config: { queryScope: 'plan', onSearch, feedback },
  })
  expect(wrapper.vm.appliedParams).toBeNull()
  expect(wrapper.vm.formParams).toEqual({ keyword: '炉次' })
  expect(await wrapper.vm.searchFn()).toBe(false)
  expect(wrapper.vm.appliedParams).toBeNull()
  await wrapper.get('input').setValue('计划')
  expect(await wrapper.vm.searchFn()).toBe(true)

  stale.reject(new Error('stale request'))
  expect(await pending).toBe(false)
  expect(wrapper.vm.appliedParams).toEqual({ keyword: '计划' })
  expect(wrapper.emitted('applied')).toEqual([
    [{ keyword: '炉次' }],
    [{ keyword: '计划' }],
  ])
  expect(feedback.error).not.toHaveBeenCalled()
  wrapper.unmount()
})

test('schema option updates preserve a local draft without producing echo loops or clearing applied state', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'old', enabled: false },
      config: { onSearch: () => undefined },
      formItemList: [
        { type: 'input', prop: 'keyword' },
        {
          type: 'select',
          prop: 'enabled',
          list: [{ label: '停用', value: false }],
        },
      ],
    },
  })
  await wrapper.get('input').setValue('draft')
  expect(await wrapper.vm.searchFn()).toBe(true)
  const updates = wrapper.emitted('update:modelValue')?.length
  await wrapper.setProps({
    formItemList: [
      { type: 'input', prop: 'keyword', label: '搜索词' },
      {
        type: 'select',
        prop: 'enabled',
        list: [{ label: '新标签', value: false }],
      },
    ],
  })
  await nextTick()
  expect(wrapper.vm.formParams.keyword).toBe('draft')
  expect(wrapper.vm.appliedParams).toEqual({ keyword: 'draft', enabled: false })
  expect(wrapper.getComponent(ElSelectV2).text()).toContain('新标签')
  expect(wrapper.emitted('update:modelValue')?.length).toBe(updates)
  wrapper.unmount()
})

test('new numeric, partial range and formatted date/month controls preserve model and clearing types', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { count: 0, bounds: null, date: null, month: null },
      formItemList: [
        { type: 'number', prop: 'count', label: '数量', defaultValue: 0 },
        { type: 'number-range', prop: 'bounds', label: '数量范围' },
        { type: 'date', prop: 'date', valueMode: 'formatted' },
        { type: 'month', prop: 'month', valueMode: 'formatted' },
      ],
      config: { density: 'compact' },
    },
  })
  const numbers = wrapper.findAllComponents(ElInputNumber)
  expect(numbers).toHaveLength(3)
  expect(numbers[0].props('modelValue')).toBe(0)
  expect(numbers[0].props('controls')).toBe(false)
  numbers[1].vm.$emit('update:modelValue', 0)
  expect(wrapper.vm.formParams.bounds).toEqual([0, null])
  numbers[2].vm.$emit('update:modelValue', 10)
  expect(wrapper.vm.formParams.bounds).toEqual([0, 10])
  await vi.waitFor(() =>
    expect(wrapper.findAllComponents(ElDatePicker)).toHaveLength(2)
  )
  const dates = wrapper.findAllComponents(ElDatePicker)
  expect(dates.map(date => date.props('type'))).toEqual(['date', 'month'])
  dates[0].vm.$emit('update:modelValue', new Date(2026, 9, 28))
  dates[1].vm.$emit('update:modelValue', new Date(2026, 9, 1))
  expect(wrapper.vm.formParams.date).toBe('2026-10-28')
  expect(wrapper.vm.formParams.month).toBe('2026-10')
  dates[0].vm.$emit('update:modelValue', null)
  expect(wrapper.vm.formParams.date).toBeNull()
  wrapper.vm.cleanFn()
  expect(wrapper.vm.formParams).toEqual({
    count: 0,
    bounds: null,
    date: null,
    month: null,
  })
  wrapper.unmount()
})

test('custom slots and renderers use a guarded update channel including fixed and readonly fields', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { custom: 'first', fixed: false },
      formItemList: [
        { type: 'custom', prop: 'custom', slot: 'lookup', defaultValue: '' },
        {
          type: 'custom',
          prop: 'fixed',
          fixed: true,
          defaultValue: false,
          render: context =>
            h(
              'button',
              {
                class: 'fixed-update',
                type: 'button',
                onClick: () => context.updateValue(true),
              },
              String(context.value)
            ),
        },
      ],
    },
    slots: {
      lookup: ({ value, updateValue }) =>
        h(
          'button',
          {
            class: 'custom-update',
            type: 'button',
            onClick: () => updateValue('second'),
          },
          String(value)
        ),
    },
  })
  await wrapper.get('.custom-update').trigger('click')
  expect(wrapper.vm.formParams.custom).toBe('second')
  await wrapper.get('.fixed-update').trigger('click')
  expect(wrapper.vm.formParams.fixed).toBe(false)
  await wrapper.setProps({
    formItemList: [
      {
        type: 'custom',
        prop: 'custom',
        slot: 'lookup',
        readonly: true,
        defaultValue: '',
      },
    ],
  })
  await wrapper.get('.custom-update').trigger('click')
  expect(wrapper.vm.formParams.custom).toBe('second')
  wrapper.unmount()
})

test('controlled options preserve boolean codes and refresh without replacing the draft', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: '', enabled: false },
      formItemList: [
        { type: 'input', prop: 'keyword' },
        { type: 'select', prop: 'enabled', list: [] },
      ],
    },
  })
  await wrapper.get('input').setValue('draft')
  await wrapper.setProps({
    formItemList: [
      { type: 'input', prop: 'keyword' },
      {
        type: 'select',
        prop: 'enabled',
        list: [
          { label: '停用', value: false },
          { label: '启用', value: true },
        ],
      },
    ],
  })
  const select = wrapper.getComponent(ElSelectV2)
  expect(select.text()).toContain('停用')
  expect(wrapper.vm.formParams.keyword).toBe('draft')
  const next = select.props('options')![1]
  select.vm.$emit('update:modelValue', next.value, next)
  expect(wrapper.vm.formParams.enabled).toBe(true)
  await wrapper.setProps({
    formItemList: [
      { type: 'input', prop: 'keyword' },
      {
        type: 'select',
        prop: 'enabled',
        list: [{ label: '可用', value: true }],
      },
    ],
  })
  expect(select.text()).toContain('可用')
  expect(wrapper.vm.formParams.keyword).toBe('draft')
  wrapper.unmount()
})

test('folded and hidden active conditions remain counted, including zero and false', async () => {
  const wrapper = mount(Search, {
    attachTo: document.body,
    props: {
      modelValue: { keyword: '', zero: 0, enabled: false, hidden: 'scope' },
      formItemList: [
        { type: 'input', prop: 'keyword' },
        { type: 'number', prop: 'zero', label: '库存' },
        { type: 'select', prop: 'enabled', label: '启用状态' },
        {
          type: 'input',
          prop: 'hidden',
          label: '业务范围',
          show: false,
          fixed: true,
        },
      ],
      config: { foldThreshold: 1 },
    },
  })
  expect(wrapper.vm.hiddenActiveCount).toBe(3)
  expect(wrapper.get('[role="status"]').text()).toContain('3 项隐藏条件生效')
  const trigger = wrapper.get('button[aria-label="查看隐藏条件（3 项）"]')
  expect(trigger.attributes('type')).toBe('button')
  await trigger.trigger('click')
  await vi.waitFor(() =>
    expect(trigger.attributes('aria-expanded')).toBe('true')
  )
  const panel = new DOMWrapper(document.body).get(
    '[role="region"][aria-label="隐藏条件"]'
  )
  expect(panel.attributes('id')).toBe(trigger.attributes('aria-controls'))
  expect(panel.findAll('li').map(row => row.text())).toEqual([
    '库存已折叠',
    '启用状态已折叠',
    '业务范围固定',
  ])
  expect(panel.text()).not.toContain('scope')
  await trigger.trigger('keydown', { key: 'Escape' })
  expect(trigger.attributes('aria-expanded')).toBe('false')
  wrapper.vm.changeFoldState()
  await nextTick()
  expect(wrapper.vm.hiddenActiveCount).toBe(1)
  wrapper.vm.cleanFn()
  expect(wrapper.vm.formParams.hidden).toBe('scope')
  wrapper.unmount()
})

test('grid layout responds to the panel container and clamps spans without remounting controls', async () => {
  const observed: Array<{
    callback: ResizeObserverCallback
    element?: Element
    disconnect: () => void
  }> = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      entry: (typeof observed)[number]
      constructor(callback: ResizeObserverCallback) {
        this.entry = { callback, disconnect: vi.fn() }
        observed.push(this.entry)
      }
      observe(element: Element) {
        this.entry.element = element
      }
      unobserve() {}
      disconnect() {
        this.entry.disconnect()
      }
    }
  )
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: '', range: [0, 5] },
      formItemList: [
        { type: 'input', prop: 'keyword', label: '名称' },
        {
          type: 'number-range',
          prop: 'range',
          span: 2,
          minWidth: 300,
          label: '范围',
        },
      ],
      config: {
        density: 'compact',
        layout: 'grid',
        fieldMinWidth: 200,
        columns: 4,
        foldThreshold: 1,
        labelPlacement: 'left',
        labelWidth: 80,
      },
    },
    slots: { actions: () => h('button', { type: 'button' }, '进阶查询') },
  })
  const observer = observed.find(
    entry => entry.element === wrapper.get('.form-search-layout').element
  )!
  const resize = async (width: number) => {
    observer.callback(
      [{ contentRect: { width } } as ResizeObserverEntry],
      {} as ResizeObserver
    )
    await nextTick()
  }
  const fields = wrapper.get('.form-search-layout')
  const actions = wrapper.get('.form-search-actions')
  expect(fields.element.nextElementSibling).toBe(actions.element)
  expect(actions.text()).toContain('进阶查询')
  expect(actions.get('[role="status"]').text()).toBe('1 项隐藏条件生效')
  const { uid } = wrapper.getComponent(ElInput).vm.$
  await resize(900)
  expect(fields.attributes('style')).toContain('repeat(4, minmax(0, 1fr))')
  expect(fields.attributes('style')).toContain('column-gap: 32px')
  await actions.get('[aria-label="展开搜索条件"]').trigger('click')
  expect(
    actions.get('[aria-label="收起搜索条件"]').attributes('aria-expanded')
  ).toBe('true')
  expect(fields.element.nextElementSibling).toBe(actions.element)
  expect(
    wrapper.findAll('.form-search-item-box')[1].attributes('style')
  ).toContain('span 2')
  expect(wrapper.getComponent(ElForm).props('labelPosition')).toBe('left')
  expect(wrapper.getComponent(ElForm).props('labelWidth')).toBe(80)
  await resize(740)
  expect(fields.attributes('style')).toContain('repeat(3, minmax(0, 1fr))')
  await resize(280)
  expect(fields.attributes('style')).toContain('repeat(1, minmax(0, 1fr))')
  expect(
    wrapper.findAll('.form-search-item-box')[1].attributes('style')
  ).toContain('span 1')
  expect(wrapper.getComponent(ElInput).vm.$.uid).toBe(uid)
  wrapper.unmount()
  expect(observer.disconnect).toHaveBeenCalled()
})

test('left labels share a width in grid mode while explicit widths still win', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: '' },
      formItemList: [{ type: 'input', prop: 'keyword', label: '名称' }],
      config: { layout: 'grid', labelPlacement: 'left' },
    },
  })
  const form = wrapper.getComponent(ElForm)
  expect(form.props('labelWidth')).toBe('auto')
  expect(wrapper.classes()).not.toContain('custom-card')
  await wrapper.setProps({
    config: { layout: 'grid', labelPlacement: 'left', labelWidth: 96 },
  })
  expect(form.props('labelWidth')).toBe(96)
  await wrapper.setProps({ config: { labelPlacement: 'left' } })
  expect(form.props('labelWidth')).toBe('')
})

test('a legacy custom field named actions retains its own scoped slot', () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { actions: '原有字段' },
      formItemList: [{ prop: 'actions', type: 'custom' }],
    },
    slots: {
      actions: context =>
        h('span', String((context as SearchFieldContext).value)),
    },
  })
  expect(wrapper.get('.form-search-layout').text()).toContain('原有字段')
  expect(wrapper.get('.form-search-actions').text()).not.toContain('原有字段')
  wrapper.unmount()
})

test('legacy event-only search dispatches without fabricating a successful applied result', async () => {
  const wrapper = mount(Search, {
    props: {
      modelValue: { keyword: 'query' },
      formItemList: [{ type: 'input', prop: 'keyword' }],
    },
  })
  expect(await wrapper.vm.searchFn()).toBe(true)
  expect(wrapper.emitted('search')).toEqual([[{ keyword: 'query' }]])
  expect(wrapper.vm.appliedParams).toBeNull()
  expect(wrapper.emitted('applied')).toBeUndefined()
  wrapper.unmount()
})

test('fixed context changes away and back still invalidate an earlier in-flight search', async () => {
  const request = deferred<void>()
  const wrapper = mount(Search, {
    props: {
      modelValue: { tenant: 'A', keyword: 'query' },
      formItemList: [
        { type: 'input', prop: 'tenant', fixed: true },
        { type: 'input', prop: 'keyword' },
      ],
      config: { onSearch: () => request.promise },
    },
  })
  const pending = wrapper.vm.searchFn()
  await flushPromises()
  await wrapper.setProps({ modelValue: { tenant: 'B', keyword: 'other' } })
  await wrapper.setProps({ modelValue: { tenant: 'A', keyword: 'query' } })
  request.resolve()
  expect(await pending).toBe(false)
  expect(wrapper.vm.appliedParams).toBeNull()
  wrapper.unmount()
})

test('controlled option failures stay local and retry only when clicked', async () => {
  const retry = vi.fn()
  const wrapper = mount(Search, {
    attachTo: document.body,
    props: {
      modelValue: { enabled: false },
      formItemList: [
        {
          type: 'select',
          prop: 'enabled',
          list: [],
          optionsState: { error: new Error('offline'), retry },
          attrs: { show: true, teleported: false },
        },
      ],
    },
  })
  await flushPromises()
  const select = wrapper.getComponent(C_Select)
  expect(Reflect.get(select.props(), 'status')).toBe('error')
  expect(retry).not.toHaveBeenCalled()
  const button = wrapper
    .findAllComponents(ElButton)
    .find(item => item.text() === '重试')
  expect(button).toBeDefined()
  await button!.trigger('click')
  expect(retry).toHaveBeenCalledOnce()
  await wrapper.setProps({
    formItemList: [
      {
        type: 'select',
        prop: 'enabled',
        list: [{ value: false, label: '停用' }],
        optionsState: { loading: false, error: null },
      },
    ],
  })
  expect(Reflect.get(select.props(), 'status')).toBeUndefined()
  expect(wrapper.vm.formParams.enabled).toBe(false)
  wrapper.unmount()
})
