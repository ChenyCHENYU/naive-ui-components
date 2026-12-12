import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ElDatePicker, ElTimePicker } from 'element-plus'
import C_Date from '../../src/components/C_Date/index.vue'
import C_Time from '../../src/components/C_Time/index.vue'
import C_Form from '../../src/components/C_Form/index.vue'
import C_FormSearch from '../../src/components/C_FormSearch/index.vue'

test('搜索日期和时间字段保留提示文案并使用各自的尺寸', async () => {
  const search = mount(
    C_FormSearch<{ delivery: number | null; cutoff: number | null }>,
    {
      props: {
        config: { density: 'compact' },
        formItemList: [
          {
            type: 'date',
            prop: 'delivery',
            placeholder: '选择交付日',
            attrs: { size: 'medium' },
          },
          {
            type: 'time',
            prop: 'cutoff',
            placeholder: '选择截止时间',
            attrs: { size: 'default' },
          },
        ],
      },
    }
  )
  await vi.dynamicImportSettled()
  const date = search.getComponent(ElDatePicker)
  const time = search.getComponent(ElTimePicker)
  expect(date.get('input').attributes('placeholder')).toBe('选择交付日')
  expect(time.get('input').attributes('placeholder')).toBe('选择截止时间')
  expect(date.props('size')).toBe('default')
  expect(time.props('size')).toBe('default')
})

test('default date mode keeps standard and legacy bindings in their original event order', async () => {
  const events: string[] = []
  const wrapper = mount(C_Date, {
    props: {
      mode: undefined,
      'onUpdate:modelValue': () => events.push('model'),
      'onUpdate:singleDate': () => events.push('legacy'),
      onChange: () => events.push('change'),
    },
  })
  const picker = wrapper.getComponent(ElDatePicker)
  expect(picker.props('type')).toBe('date')
  picker.vm.$emit('update:modelValue', new Date(2026, 9, 20))
  expect(wrapper.emitted('update:modelValue')).toEqual([['2026-10-20']])
  expect(wrapper.emitted('update:singleDate')).toEqual([['2026-10-20']])
  expect(events).toEqual(['model', 'legacy', 'change'])
  wrapper.unmount()
})

test('date mode changes retain controlled model shapes and legacy range updates', async () => {
  const wrapper = mount(C_Date, {
    props: { mode: 'daterange', modelValue: ['2026-10-20', '2026-10-21'] },
  })
  expect(wrapper.getComponent(ElDatePicker).props('modelValue')).toEqual([
    new Date(2026, 9, 20),
    new Date(2026, 9, 21),
  ])
  wrapper
    .getComponent(ElDatePicker)
    .vm.$emit('update:modelValue', [
      new Date(2026, 9, 22),
      new Date(2026, 9, 23),
    ])
  expect(wrapper.emitted('update:dateRange')).toEqual([
    [['2026-10-22', '2026-10-23']],
  ])
  await wrapper.setProps({ mode: 'date', modelValue: '2026-10-24' })
  expect(wrapper.getComponent(ElDatePicker).props('modelValue')).toEqual(
    new Date(2026, 9, 24)
  )
  wrapper.unmount()
})

test('date input keeps its display format independent of the public date value format', async () => {
  const wrapper = mount(C_Date, {
    attachTo: document.body,
    props: {
      modelValue: '20261106',
      format: 'dd/MM/yyyy',
      valueFormat: 'yyyyMMdd',
    },
  })
  const input = wrapper.get('input')
  expect(input.element.value).toBe('06/11/2026')
  await input.setValue('14/11/2026')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toEqual([['20261114']])
  wrapper.unmount()
})

test('default time mode remains a range and changing to single emits a scalar', async () => {
  const wrapper = mount(C_Time, { props: { mode: undefined } })
  expect(wrapper.findAllComponents(ElTimePicker)).toHaveLength(2)
  const [start, end] = wrapper.findAllComponents(ElTimePicker)
  start.vm.$emit('update:modelValue', new Date(100))
  end.vm.$emit('update:modelValue', new Date(200))
  expect(wrapper.emitted('update:modelValue')).toEqual([
    [[100, null]],
    [[100, 200]],
  ])
  await wrapper.setProps({ mode: 'single', modelValue: 300 })
  expect(wrapper.findAllComponents(ElTimePicker)).toHaveLength(1)
  expect(wrapper.getComponent(ElTimePicker).props('modelValue')).toEqual(
    new Date(300)
  )
  wrapper
    .getComponent(ElTimePicker)
    .vm.$emit('update:modelValue', new Date(400))
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([400])
  wrapper.unmount()
})

test('smart date range respects configured formats and survives parent clear echo', async () => {
  const wrapper = mount(C_Date, {
    props: {
      mode: 'smart-range',
      valueFormat: 'yyyy年MM月dd日',
      modelValue: ['2026年11月06日', '2026年11月07日'],
    },
    attrs: { size: 'small', clearable: false },
  })
  const [start, end] = wrapper.findAllComponents(ElDatePicker)
  const checkEnd = end.props('disabledDate') as (day: Date) => boolean
  expect(start.props('size')).toBe('small')
  expect(end.props('clearable')).toBe(false)
  expect(checkEnd(new Date(2026, 10, 5))).toBe(true)
  expect(checkEnd(new Date(2026, 10, 6))).toBe(false)
  end.vm.$emit('update:modelValue', new Date(2026, 10, 5))
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()

  start.vm.$emit('update:modelValue', new Date(2026, 10, 8))
  expect(wrapper.emitted('update:modelValue')).toEqual([[null]])
  await wrapper.setProps({ modelValue: null })
  expect(start.props('modelValue')).toEqual(new Date(2026, 10, 8))
  expect(end.props('modelValue')).toBeNull()
  expect(end.props('disabled')).toBe(false)
  end.vm.$emit('update:modelValue', new Date(2026, 10, 9))
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    ['2026年11月08日', '2026年11月09日'],
  ])
  wrapper.unmount()
})

test('after-today limit permits times within the current local day', () => {
  const wrapper = mount(C_Date, {
    props: { mode: 'datetime', disabledAfterToday: true },
  })
  const check = wrapper.getComponent(ElDatePicker).props('disabledDate') as (
    day: Date
  ) => boolean
  const noon = new Date()
  noon.setHours(12, 0, 0, 0)
  expect(check(noon)).toBe(false)
  noon.setDate(noon.getDate() + 1)
  expect(check(noon)).toBe(true)
  wrapper.unmount()
})

test('formatted time uses strings and protects disabled or incomplete ranges', async () => {
  const wrapper = mount(C_Time, {
    props: {
      mode: 'range',
      valueMode: 'formatted',
      modelValue: null,
      attrs: { disabled: false },
    },
  })
  const [start, end] = wrapper.findAllComponents(ElTimePicker)
  expect(end.props('disabled')).toBe(true)
  end.vm.$emit('update:modelValue', new Date(2026, 10, 6, 9, 30))
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()

  start.vm.$emit('update:modelValue', new Date(2026, 10, 6, 0, 0))
  expect(wrapper.emitted('update:modelValue')).toEqual([[['00:00', null]]])
  await wrapper.setProps({ modelValue: ['00:00', '09:30'] })
  const parsed = end.props('modelValue') as Date
  expect([parsed.getHours(), parsed.getMinutes()]).toEqual([9, 30])
  await wrapper.setProps({ disabled: true })
  expect(start.get('input').element.disabled).toBe(true)
  expect(end.get('input').element.disabled).toBe(true)
  start.vm.$emit('update:modelValue', null)
  expect(wrapper.emitted('update:modelValue')).toEqual([[['00:00', null]]])
  wrapper.unmount()
})

test('formatted time stays on the string channel in form and search fields', async () => {
  const form = mount(C_Form, {
    props: {
      options: [
        {
          type: 'timePicker',
          prop: 'quietStart',
          valueMode: 'formatted',
          attrs: { valueFormat: 'HH:mm' },
        },
      ],
      modelValue: { quietStart: '08:30' },
    },
  })
  const search = mount(C_FormSearch<{ quietStart: string | null }>, {
    props: {
      formItemList: [
        { type: 'time', prop: 'quietStart', valueMode: 'formatted' },
      ],
      modelValue: { quietStart: null },
    },
  })
  await vi.waitFor(() => {
    expect(form.findComponent(ElTimePicker).exists()).toBe(true)
    expect(search.findComponent(ElTimePicker).exists()).toBe(true)
  })
  const nativeFormTime = form
    .getComponent(ElTimePicker)
    .props('modelValue') as Date
  expect(nativeFormTime.getHours()).toBe(8)
  expect(nativeFormTime.getMinutes()).toBe(30)
  expect(search.getComponent(ElTimePicker).props('modelValue')).toBeNull()
  form
    .getComponent(ElTimePicker)
    .vm.$emit('update:modelValue', new Date(2026, 0, 1))
  search
    .getComponent(ElTimePicker)
    .vm.$emit('update:modelValue', new Date(2026, 0, 1, 0, 0))
  await flushPromises()
  expect(form.emitted('update:modelValue')?.at(-1)).toEqual([
    { quietStart: '00:00' },
  ])
  expect(search.emitted('update:modelValue')?.at(-1)).toEqual([
    { quietStart: '00:00' },
  ])
  form.unmount()
  search.unmount()
})
