import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ElSelect, ElSelectV2 } from 'element-plus'
import C_Select from '../../src/components/C_Select/index.vue'
import type { SelectOptionNode } from '../../src/components/C_Select'

const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
})

test('grouped boolean and numeric leaves retain the complete original record and selected order', () => {
  const zero = { label: 'Zero', value: 0, code: 'zero' }
  const no = { label: 'No', value: false, code: 'false' }
  const groups: SelectOptionNode<number | boolean>[] = [
    { type: 'group', label: 'System', children: [zero, no] },
  ]
  const wrapper = mount(C_Select, {
    props: { options: groups, multiple: true, modelValue: [0, false] },
  })
  wrappers.push(wrapper)
  const select = wrapper.getComponent(ElSelectV2)
  const group = select.props('options')![0]
  const children = group.options as Array<{ value: string | number | boolean }>
  expect(select.props('modelValue')).toEqual([0, children[1].value])
  expect(children[1].value).toBe(false)
  select.vm.$emit('update:modelValue', [children[1].value, 0])
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[false, 0]])
  expect(wrapper.emitted('select')?.at(-1)).toEqual([[no, zero]])
  expect(groups[0]).toEqual({
    type: 'group',
    label: 'System',
    children: [zero, no],
  })
})

test('native group select returns the raw leaf; clear and readonly retain their original contracts', async () => {
  const leaf = { label: 'No', value: false, payload: { id: 7 } }
  const wrapper = mount(C_Select, {
    props: {
      options: [{ type: 'group', label: 'Group', children: [leaf] }],
      modelValue: false,
    },
  })
  wrappers.push(wrapper)
  const select = wrapper.getComponent(ElSelectV2)
  const children = select.props('options')![0].options as Array<{
    value: boolean
  }>
  select.vm.$emit('update:modelValue', children[0].value)
  expect(wrapper.emitted('select')?.at(-1)).toEqual([leaf])
  select.vm.$emit('update:modelValue', null)
  expect(wrapper.emitted('select')?.at(-1)).toEqual([null])
  await wrapper.setProps({ readonly: true })
  select.vm.$emit('update:modelValue', children[0].value)
  expect(wrapper.emitted('select')).toHaveLength(2)
})

test('real native group menu selects a boolean leaf through pointer interaction', async () => {
  const leaf = { value: false, label: 'Disabled', code: 'off' }
  const wrapper = mount(C_Select, {
    attachTo: document.body,
    props: {
      show: true,
      virtualScroll: false,
      options: [{ type: 'group', label: 'System', children: [leaf] }],
    },
    attrs: { teleported: false },
  })
  wrappers.push(wrapper)
  await flushPromises()
  expect(wrapper.findComponent(ElSelect).exists()).toBe(true)
  const option = wrapper
    .findAll('.el-select-dropdown__item')
    .find(item => item.text() === 'Disabled')!
  await option.trigger('click')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
  expect(wrapper.emitted('select')?.at(-1)).toEqual([leaf])
})

test('local duplicate values retain the existing first-record selection contract', () => {
  const first = { value: 0, label: 'First' }
  const duplicate = { value: 0, label: 'Second' }
  const wrapper = mount(C_Select, { props: { options: [first, duplicate] } })
  wrappers.push(wrapper)
  wrapper.getComponent(ElSelectV2).vm.$emit('update:modelValue', 0)
  expect(wrapper.emitted('select')?.at(-1)).toEqual([first])
})

test('virtual groups have distinct native identities without changing leaf values', () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const wrapper = mount(C_Select, {
    props: {
      options: [
        {
          type: 'group',
          label: 'Shared title',
          children: [{ label: 'No', value: false }],
        },
        {
          type: 'group',
          label: 'Shared title',
          children: [{ label: 'Zero', value: 0 }],
        },
      ],
    },
  })
  wrappers.push(wrapper)
  const select = wrapper.getComponent(ElSelectV2)
  const [first, second] = select.props('options')!
  expect(first.value).not.toBe(second.value)
  expect(first.options).toMatchObject([{ value: false }])
  expect(second.options).toMatchObject([{ value: 0 }])
  expect(warning).not.toHaveBeenCalled()
  select.vm.$emit('update:modelValue', 0)
  expect(wrapper.emitted('update:modelValue')).toEqual([[0]])
})
