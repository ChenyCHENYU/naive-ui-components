import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import C_Table from '../../src/components/C_Table/index.vue'

const props = {
  columns: [{ key: 'id', title: 'ID' }],
  data: [] as { id: number }[],
  config: { toolbar: { show: false }, pagination: false as const },
}

test('默认采用 Element Plus 空态，数据恢复后移除', async () => {
  const wrapper = mount(C_Table<{ id: number }>, { props })
  expect(wrapper.find('.el-empty').exists()).toBe(true)
  await wrapper.setProps({ data: [{ id: 1 }] })
  expect(wrapper.find('.el-empty').exists()).toBe(false)
})

test('默认空态可以指定文案，单表 empty 插槽可以覆盖完整呈现', () => {
  const withText = mount(C_Table, {
    props,
    attrs: { emptyDescription: '暂无计划' },
  })
  expect(withText.get('.el-empty').text()).toBe('暂无计划')
  const withSlot = mount(C_Table<{ id: number }>, {
    props,
    slots: { empty: () => h('p', { class: 'custom-empty' }, '业务自定义') },
  })
  expect(withSlot.get('.custom-empty').text()).toBe('业务自定义')
  expect(withSlot.find('.el-empty').exists()).toBe(false)
})
