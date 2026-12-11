import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, onMounted } from 'vue'
import { ElFormItem, ElInput, ElInputNumber } from 'element-plus'
import C_FormSearch from '../../src/components/C_FormSearch/index.vue'
import type {
  SearchFormItem,
  SearchFormParams,
} from '../../src/components/C_FormSearch/types'

const Search = C_FormSearch<SearchFormParams>

test('大型搜索区只挂载首屏控件，展开后再次折叠保留实例和查询草稿', async () => {
  const fields: SearchFormItem[] = Array.from({ length: 40 }, (_, idx) => ({
    type: 'input',
    prop: `field-${idx}`,
    placeholder: `字段 ${idx}`,
  }))
  const onSearch = vi.fn()
  const wrapper = mount(Search, {
    props: { formItemList: fields, config: { foldThreshold: 5, onSearch } },
  })
  const layout = wrapper.get('.form-search-layout')
  expect(layout.findAllComponents(ElFormItem)).toHaveLength(40)
  expect(layout.findAllComponents(ElInput)).toHaveLength(5)

  await wrapper.get('[aria-label="展开搜索条件"]').trigger('click')
  expect(layout.findAllComponents(ElInput)).toHaveLength(40)
  const last = layout.get<HTMLInputElement>('input[placeholder="字段 39"]')
  const original = last.element
  await last.setValue('高级筛选')
  await wrapper.get('[aria-label="收起搜索条件"]').trigger('click')
  expect(layout.findAllComponents(ElInput)).toHaveLength(40)
  expect(
    last.element.closest<HTMLElement>('.form-search-item-box')?.style.display
  ).toBe('none')
  expect(last.element).toBe(original)
  expect(await wrapper.vm.searchFn()).toBe(true)
  expect(onSearch).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ 'field-39': '高级筛选' })
  )
})

test('动态字段按字段名和类型保留真正存活的控件', async () => {
  const first = { type: 'input', prop: 'first', placeholder: '第一项' } as const
  const second = {
    type: 'input',
    prop: 'second',
    placeholder: '第二项',
  } as const
  const third: SearchFormItem = { type: 'number', prop: 'first' }
  const wrapper = mount(Search, {
    props: {
      formItemList: [first, second],
      config: { foldThreshold: 1 },
    },
  })
  const initial = wrapper.get<HTMLInputElement>(
    'input[placeholder="第一项"]'
  ).element
  await wrapper.setProps({ formItemList: [second, first] })
  expect(wrapper.get('input[placeholder="第一项"]').element).toBe(initial)
  expect(
    initial.closest<HTMLElement>('.form-search-item-box')?.style.display
  ).toBe('none')

  await wrapper.setProps({ formItemList: [second, third] })
  expect(wrapper.findComponent(ElInputNumber).exists()).toBe(false)
  await wrapper.setProps({ formItemList: [second] })
  await wrapper.setProps({ formItemList: [second, first] })
  expect(wrapper.find('input[placeholder="第一项"]').exists()).toBe(false)

  wrapper.vm.changeFoldState()
  await nextTick()
  expect(wrapper.get('input[placeholder="第一项"]').element).not.toBe(initial)
})

test('自定义字段、有原生配置的控件和远程回显继续在折叠时初始化', async () => {
  const mountCustom = vi.fn()
  const mountNative = vi.fn()
  const resolve = vi.fn(async () => [{ value: 1, label: '已回填项目' }])
  const request = vi.fn(async () => ({ rows: [], total: 0 }))
  const Custom = defineComponent({
    setup() {
      onMounted(mountCustom)
      return () => h('div')
    },
  })
  const wrapper = mount(Search, {
    props: {
      formItemList: [
        { type: 'input', prop: 'first' },
        { type: 'custom', prop: 'custom' },
        {
          type: 'input',
          prop: 'native',
          attrs: { onVnodeMounted: mountNative },
        },
        {
          type: 'select',
          prop: 'remote',
          source: {
            request,
            resolve,
            value: () => 1,
            label: () => '已回填项目',
          },
        },
      ],
      modelValue: { remote: 1 },
      config: { foldThreshold: 1 },
    },
    slots: { custom: () => h(Custom) },
  })
  await vi.dynamicImportSettled()
  await flushPromises()
  expect(mountCustom).toHaveBeenCalledOnce()
  expect(mountNative).toHaveBeenCalledOnce()
  expect(resolve).toHaveBeenCalledExactlyOnceWith([1], expect.any(AbortSignal))
  expect(request).not.toHaveBeenCalled()
  expect(wrapper.get('.form-search-layout').text()).toContain('已回填项目')
})
