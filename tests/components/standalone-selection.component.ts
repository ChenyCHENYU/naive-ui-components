import { flushPromises, mount } from '@vue/test-utils'
import { ElPopover, ElSelect, ElSelectV2 } from 'element-plus'
import { expect, test, vi } from 'vitest'
import C_Cascade from '../../src/components/C_Cascade/index.vue'
import C_City from '../../src/components/C_City/index.vue'

test('locked cascade keeps its value and re-enables descendants only after a valid parent', async () => {
  const parent = {
    label: '华东',
    value: 0,
    children: [{ label: '杭州', value: 1 }],
  }
  const wrapper = mount(C_Cascade, {
    attachTo: document.body,
    props: { data: [parent], readonly: true },
  })
  const [primary, secondary] = wrapper.findAllComponents(ElSelect)
  expect(primary.props('disabled')).toBe(true)
  primary.vm.$emit('update:modelValue', 0)
  expect(wrapper.emitted('change')).toBeUndefined()

  await wrapper.setProps({ readonly: false })
  expect(primary.props('disabled')).toBe(false)
  expect(secondary.props('disabled')).toBe(true)
  primary.vm.$emit('update:modelValue', 'unknown')
  await flushPromises()
  expect(secondary.props('disabled')).toBe(true)
  expect(wrapper.emitted('change')).toBeUndefined()
  await primary.get('.el-select__wrapper').trigger('click')
  await flushPromises()
  const option = [
    ...document.querySelectorAll<HTMLElement>('.el-select-dropdown__item'),
  ].find(item => item.textContent === '华东')
  expect(option).toBeDefined()
  option?.click()
  await flushPromises()
  expect(secondary.props('disabled')).toBe(false)
  expect(secondary.props('options')).toEqual([{ label: '杭州', value: 1 }])
  expect(wrapper.emitted('change')).toEqual([
    [{ primary: { label: '华东', value: 0 }, secondary: null, tertiary: null }],
  ])
  wrapper.unmount()
})

test('city picker closes and keeps its selected label when the field becomes disabled', async () => {
  const wrapper = mount(C_City, {
    props: { modelValue: '杭州' },
    attachTo: document.body,
  })
  const trigger = wrapper.get('button[aria-label="选择城市"]')
  await trigger.trigger('click')
  await vi.waitFor(() =>
    expect(trigger.attributes('aria-expanded')).toBe('true')
  )
  await wrapper.setProps({ disabled: true })
  expect(trigger.attributes('disabled')).toBeDefined()
  expect(wrapper.getComponent(ElPopover).props('disabled')).toBe(true)
  expect(trigger.attributes('aria-expanded')).toBe('false')
  expect(trigger.text()).toBe('杭州')
  expect(wrapper.emitted('change')).toBeUndefined()
  wrapper.unmount()
})

test('同名城市搜索用不同选项键，仍向宿主回传城市名称', async () => {
  const wrapper = mount(C_City, { attachTo: document.body })
  await wrapper.get('button[aria-label="选择城市"]').trigger('click')
  const options = () =>
    wrapper
      .getComponent(ElSelectV2)
      .props('options')
      ?.filter(option => option.label === '吉安') ?? []
  await vi.waitFor(() => expect(options()).toHaveLength(2))
  const [first, second] = options()
  expect(first.value).not.toBe(second.value)
  wrapper.getComponent(ElSelectV2).vm.$emit('update:modelValue', second.value)
  expect(wrapper.emitted('update:modelValue')).toEqual([['吉安']])
  wrapper.unmount()
})

test('城市搜索在原生虚拟下拉中筛选并选择，提交后关闭外层弹层', async () => {
  const wrapper = mount(C_City, { attachTo: document.body })
  const trigger = wrapper.get('button[aria-label="选择城市"]')
  await trigger.trigger('click')
  const getSearch = () => wrapper.getComponent(ElSelectV2)
  await vi.waitFor(() => {
    const options = Reflect.get(getSearch().props(), 'options')
    expect(options.length).toBeGreaterThan(100)
  })
  const input = getSearch().get('input')
  input.element.focus()
  await input.setValue('杭州')
  const findOption = () =>
    Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="option"]')
    ).find(option => option.textContent?.trim() === '杭州')
  await vi.waitFor(() => expect(findOption()).toBeDefined())
  findOption()!.click()
  await vi.waitFor(() => {
    expect(wrapper.emitted('update:modelValue')).toEqual([['杭州']])
    expect(trigger.attributes('aria-expanded')).toBe('false')
  })
  wrapper.unmount()
})
