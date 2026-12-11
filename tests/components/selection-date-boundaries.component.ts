import { afterEach, expect, test, vi } from 'vitest'
import {
  DOMWrapper,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils'
import { ElDatePicker } from 'element-plus'
import C_Select from '../../src/components/C_Select/index.vue'
import C_Form from '../../src/components/C_Form/index.vue'
import C_FormSearch from '../../src/components/C_FormSearch/index.vue'
import C_Date from '../../src/components/C_Date/index.vue'

const tokenString = '__c_option_boolean_true__'
const model = () => [false, tokenString]
const options = [{ label: 'Zero', value: 0 }]
const fallbackOption = () => ({
  label: '已保存的选项',
  class: 'custom-fallback',
})
type Model = { tags: Array<string | number | boolean> }

afterEach(() => vi.useRealTimers())
async function clickZero(wrapper: VueWrapper, teleported = false) {
  await flushPromises()
  expect(wrapper.text()).toContain('已保存的选项')
  const menu = teleported ? new DOMWrapper(document.body) : wrapper
  const option = menu
    .findAll('.el-select-dropdown__item')
    .find(option => option.text() === 'Zero')!
  expect(option).toBeTruthy()
  await option.trigger('click')
  await flushPromises()
}

test('standalone select retains unloaded booleans and token-shaped strings with custom fallback', async () => {
  const wrapper = mount(C_Select, {
    attachTo: document.body,
    props: {
      multiple: true,
      modelValue: model(),
      options,
      fallbackOption,
      virtualScroll: false,
    },
    attrs: { show: true, teleported: false },
  })
  await clickZero(wrapper)
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [false, tokenString, 0],
  ])
  wrapper.unmount()
})

test.each([true, false])(
  'form select preserves values through its native menu (teleported %s)',
  async teleported => {
    const wrapper = mount(C_Form<Model>, {
      attachTo: document.body,
      props: {
        modelValue: { tags: model() },
        options: [
          {
            type: 'select',
            prop: 'tags',
            attrs: {
              options,
              multiple: true,
              fallbackOption,
              show: true,
              teleported,
              virtualScroll: false,
            },
          },
        ],
      },
    })
    await vi.waitFor(() =>
      expect(wrapper.find('.el-select').exists()).toBe(true)
    )
    await clickZero(wrapper, teleported)
    expect(wrapper.vm.getModel().tags).toEqual([false, tokenString, 0])
    wrapper.unmount()
  }
)

test('search select preserves the same values through its real native menu', async () => {
  const wrapper = mount(C_FormSearch<Model>, {
    attachTo: document.body,
    props: {
      modelValue: { tags: model() },
      formItemList: [
        {
          type: 'select',
          prop: 'tags',
          list: options,
          attrs: {
            multiple: true,
            fallbackOption,
            show: true,
            teleported: false,
            virtualScroll: false,
          },
        },
      ],
    },
  })
  await clickZero(wrapper)
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    { tags: [false, tokenString, 0] },
  ])
})

test('new free tags that resemble an internal token remain strings', async () => {
  const wrapper = mount(C_Select, {
    attachTo: document.body,
    props: {
      multiple: true,
      tag: true,
      filterable: true,
      modelValue: [false],
      options,
      fallbackOption,
      virtualScroll: false,
    },
    attrs: { show: true, teleported: false },
  })
  const input = wrapper.get('input')
  await input.setValue(tokenString)
  await flushPromises()
  const option = wrapper
    .findAll('.el-select-dropdown__item')
    .find(option => option.text() === tokenString)!
  expect(option).toBeTruthy()
  await option.trigger('click')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [false, tokenString],
  ])
})

const today = new Date(2026, 10, 9, 12).getTime()
const day = (value: number) => new Date(2026, 10, value)

test.each(['date', 'datetime', 'daterange', 'datetimerange'] as const)(
  '%s combines public local-day limits and the Element disabledDate callback',
  async mode => {
    vi.useFakeTimers()
    vi.setSystemTime(today)
    const business = vi.fn((date: Date) => date.getDate() === 10)
    const wrapper = mount(C_Date, {
      props: { mode, disabledBeforeToday: true, disabledDate: business },
    })
    const check = wrapper.getComponent(ElDatePicker).props('disabledDate')!
    expect(check(day(8))).toBe(true)
    expect(check(day(10))).toBe(true)
    expect(business).toHaveBeenLastCalledWith(day(10))
    expect(check(day(11))).toBe(false)
    await wrapper.setProps({
      disabledBeforeToday: false,
      disabledAfterToday: true,
    })
    expect(check(day(8))).toBe(false)
    expect(check(day(11))).toBe(true)
    wrapper.unmount()
  }
)

test('smart range uses endpoint rules ahead of the shared native rule, keeping legacy input context', () => {
  vi.useFakeTimers()
  vi.setSystemTime(today)
  const common = vi.fn((value: Date) => value.getDate() === 11)
  const startRule = vi.fn(
    (timestamp: number, detail: { type: string }) =>
      detail.type === 'date' && timestamp === day(10).getTime()
  )
  const wrapper = mount(C_Date, {
    props: {
      mode: 'smart-range',
      disabledBeforeToday: true,
      modelValue: ['2026-11-09', '2026-11-12'],
      disabledDate: common,
      startDateProps: { isDateDisabled: startRule },
    },
  })
  const [start, end] = wrapper.findAllComponents(ElDatePicker)
  const checkStart = start.props('disabledDate')!
  const checkEnd = end.props('disabledDate')!
  common.mockClear()
  startRule.mockClear()
  const detail = { type: 'date', year: 2026, month: 11, date: 10 }
  expect(checkStart(day(8))).toBe(true)
  expect(checkStart(day(10))).toBe(true)
  expect(startRule).toHaveBeenLastCalledWith(day(10).getTime(), detail)
  expect(common).not.toHaveBeenCalled()
  expect(checkEnd(day(11))).toBe(true)
  expect(common).toHaveBeenLastCalledWith(day(11))
  start.vm.$emit('update:modelValue', day(10))
  expect(startRule).toHaveBeenLastCalledWith(day(10).getTime(), {
    type: 'input',
  })
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    ['2026-11-10', '2026-11-12'],
  ])
  wrapper.unmount()
})
