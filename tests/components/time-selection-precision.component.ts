import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ElTimePicker, type TimePickerInstance } from 'element-plus'
import C_Time from '../../src/components/C_Time/index.vue'

const clock = (minute: number, second = 0) =>
  new Date(2026, 10, 7, 9, minute, second).getTime()

async function openTimePanel(picker: { vm: unknown }) {
  ;(picker.vm as TimePickerInstance).handleOpen()
  await flushPromises()
}

test.each([
  { format: 'HH:mm:ss' },
  { format: 'HH:mm', attrs: { format: 'HH:mm:ss' } },
])('Element panel and keyboard agree for explicit seconds: %j', async props => {
  const wrapper = mount(C_Time, {
    attachTo: document.body,
    props: {
      ...props,
      mode: 'range',
      minuteStep: 1,
      enableTimeRestriction: true,
      modelValue: [clock(30, 10), clock(30, 15)],
    },
    global: { stubs: { teleport: true } },
  })
  const end = wrapper.findAllComponents(ElTimePicker)[1]
  await openTimePanel(end)
  const columns = wrapper.findAll('.el-time-spinner__wrapper')
  expect(columns).toHaveLength(3)
  const minute = columns[1].findAll('.el-time-spinner__item')[30]
  expect(minute.classes('is-disabled')).toBe(false)
  const seconds = columns[2].findAll('.el-time-spinner__item')
  expect(seconds[10].classes('is-disabled')).toBe(true)
  await seconds[20].trigger('click')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [clock(30, 10), clock(30, 20)],
  ])
  await end.get('input').setValue('09:30:25')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [clock(30, 10), clock(30, 25)],
  ])
  await end.get('input').setValue('09:30:10')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [clock(30, 10), null],
  ])
  wrapper.unmount()
})

test('minute-only panel and typed input enforce strict ordering', async () => {
  const wrapper = mount(C_Time, {
    props: {
      mode: 'range',
      minuteStep: 1,
      enableTimeRestriction: true,
      modelValue: [clock(30, 10), clock(31, 20)],
    },
    global: { stubs: { teleport: true } },
  })
  const end = wrapper.findAllComponents(ElTimePicker)[1]
  await openTimePanel(end)
  const columns = wrapper.findAll('.el-time-spinner__wrapper')
  expect(columns).toHaveLength(2)
  const minutes = columns[1].findAll('.el-time-spinner__item')
  expect(minutes[30].classes('is-disabled')).toBe(true)
  expect(minutes[32].classes('is-disabled')).toBe(false)
  await end.get('input').setValue('09:30')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [clock(30, 10), null],
  ])
  await end.get('input').setValue('09:32')
  const model = wrapper
    .emitted<[number, number][]>('update:modelValue')
    ?.at(-1)?.[0]
  expect(model).toBeDefined()
  const [start, accepted] = model!
  expect(start).toBe(clock(30, 10))
  const selected = new Date(accepted)
  expect([selected.getHours(), selected.getMinutes()]).toEqual([9, 32])
  wrapper.unmount()
})

test.each([{ useMinutes: false }, { format: 'HH' }])(
  'hour-only restrictions ignore hidden minutes: %j',
  async props => {
    const start = clock(0)
    const wrapper = mount(C_Time, {
      props: {
        ...props,
        mode: 'range',
        enableTimeRestriction: true,
        modelValue: [start, clock(30) + 3600000],
      },
      global: { stubs: { teleport: true } },
    })
    const end = wrapper.findAllComponents(ElTimePicker)[1]
    await openTimePanel(end)
    expect(end.props('popperClass')).toContain('c-time-popper--hide-minutes')
    const hours = wrapper
      .findAll('.el-time-spinner__wrapper')[0]
      .findAll('.el-time-spinner__item')
    expect(hours[9].classes('is-disabled')).toBe(true)
    expect(hours[10].classes('is-disabled')).toBe(false)
    await hours[9].trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await end.get('input').setValue('11')
    const model = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as [
      number,
      number,
    ]
    expect(new Date(model[1]).getHours()).toBe(11)
    wrapper.unmount()
  }
)

test('hour and second fields ignore hidden minutes for both selection and typing', async () => {
  const start = clock(10, 10)
  const wrapper = mount(C_Time, {
    props: {
      mode: 'range',
      format: 'HH:ss',
      minuteStep: 1,
      enableTimeRestriction: true,
      modelValue: [start, clock(20, 15)],
    },
    global: { stubs: { teleport: true } },
  })
  const end = wrapper.findAllComponents(ElTimePicker)[1]
  await openTimePanel(end)
  expect(end.props('popperClass')).toContain('c-time-popper--hide-minutes')
  const seconds = wrapper
    .findAll('.el-time-spinner__wrapper')[2]
    .findAll('.el-time-spinner__item')
  expect(seconds[10].classes('is-disabled')).toBe(true)
  await seconds[20].trigger('click')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [start, clock(20, 20)],
  ])
  await end.get('input').setValue('09:25')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
    [start, clock(0, 25)],
  ])
  wrapper.unmount()
})

test('stepped lists and native callbacks combine without changing an existing value', async () => {
  const disabledMinutes = () => [30]
  const wrapper = mount(C_Time, {
    props: {
      mode: 'single',
      minuteStep: 15,
      modelValue: clock(17),
      attrs: { disabledMinutes },
    },
    global: { stubs: { teleport: true } },
  })
  const picker = wrapper.getComponent(ElTimePicker)
  await openTimePanel(picker)
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(picker.get('input').element.value).toBe('09:17')
  const minutes = wrapper
    .findAll('.el-time-spinner__wrapper')[1]
    .findAll('.el-time-spinner__item')
  expect(minutes[14].classes('is-disabled')).toBe(true)
  expect(minutes[30].classes('is-disabled')).toBe(true)
  expect(minutes[45].classes('is-disabled')).toBe(false)
  wrapper.unmount()
})

test('undefined native formats continue to inherit the component or endpoint format', async () => {
  const wrapper = mount(C_Time, {
    props: {
      mode: 'range',
      format: 'HH:mm:ss',
      attrs: { format: 'HH:mm' },
      startTimeProps: { format: undefined },
      endTimeProps: { format: 'HH:ss' },
    },
  })
  const [start, end] = wrapper.findAllComponents(ElTimePicker)
  expect(start.props('format')).toBe('HH:mm')
  expect(end.props('format')).toBe('HH:ss')
  await wrapper.setProps({ mode: 'single', attrs: { format: undefined } })
  expect(wrapper.getComponent(ElTimePicker).props('format')).toBe('HH:mm:ss')
  wrapper.unmount()
})
