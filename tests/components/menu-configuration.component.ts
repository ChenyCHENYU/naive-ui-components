/*
 * @Description: 菜单图标尺寸的原生转发与默认行为回归
 */
import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { NMenu } from 'naive-ui'
import C_Menu from '../../src/components/C_Menu/index.vue'

const options = [{ key: 'home', label: '首页', icon: () => h('span', '图标') }]

test('常态图标尺寸转发至真实 NMenu，收起态继续使用独立尺寸', async () => {
  const wrapper = mount(C_Menu, {
    props: { options, iconSize: 18 },
    global: { components: { NMenu } },
  })
  const native = wrapper.getComponent(NMenu)
  expect(native.props('iconSize')).toBe(18)
  expect(native.props('collapsedIconSize')).toBe(22)
  expect(
    wrapper.get('.n-menu-item-content__icon').attributes('style')
  ).toContain('font-size: 18px')

  await wrapper.setProps({ collapsed: true })
  expect(
    wrapper.get('.n-menu-item-content__icon').attributes('style')
  ).toContain('font-size: 22px')

  await wrapper.setProps({ iconSize: 20, collapsedIconSize: 18 })
  expect(native.props('iconSize')).toBe(20)
  expect(native.props('collapsedIconSize')).toBe(18)
  expect(
    wrapper.get('.n-menu-item-content__icon').attributes('style')
  ).toContain('font-size: 18px')
})

test('未传常态图标尺寸时保留 NMenu 默认值，清除显式值后恢复默认', async () => {
  const baseline = mount(NMenu, { props: { options } })
  const wrapper = mount(C_Menu, {
    props: { options },
    global: { components: { NMenu } },
  })
  const native = wrapper.getComponent(NMenu)
  expect(native.props('iconSize')).toBe(baseline.props('iconSize'))

  await wrapper.setProps({ iconSize: 18 })
  expect(native.props('iconSize')).toBe(18)
  await wrapper.setProps({ iconSize: undefined })
  expect(native.props('iconSize')).toBe(baseline.props('iconSize'))
})

test('禁用项和禁用分组的子项均不启动路由预取', async () => {
  const wrapper = mount(C_Menu, {
    global: { components: { NMenu } },
    props: {
      options: [
        { key: 'blocked', label: '禁用', disabled: true },
        {
          key: 'group',
          type: 'group',
          label: '受限组',
          disabled: true,
          children: [{ key: 'hiddenRoute', label: '受限页面' }],
        },
        { key: 'open', label: '可用' },
      ],
    },
  })
  const [blocked, nested, enabled] = wrapper.findAll('.n-menu-item')
  await blocked.trigger('pointerenter')
  await nested.trigger('focusin')
  expect(wrapper.emitted('intent')).toBeUndefined()
  await enabled.trigger('pointerenter')
  expect(wrapper.emitted('intent')).toEqual([['open']])

  await wrapper.setProps({
    options: [{ key: 'blocked', label: '已启用' }],
  })
  await wrapper.get('.n-menu-item').trigger('focusin')
  expect(wrapper.emitted('intent')).toEqual([['open'], ['blocked']])
  expect(wrapper.emitted('select')).toBeUndefined()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
})

test('原生字段别名保留叶子预取、祖先禁用和数字键零', async () => {
  const wrapper = mount(C_Menu, {
    global: { components: { NMenu } },
    attrs: {
      'children-field': 'nodes',
      'key-field': 'id',
      'disabled-field': 'locked',
    },
    props: {
      options: [
        {
          id: 'group',
          type: 'group',
          label: '可用组',
          nodes: [
            { id: 0, label: '可用' },
            { id: 1, label: '禁用', locked: true },
          ],
        },
        {
          id: 'off',
          type: 'group',
          label: '禁用组',
          locked: true,
          nodes: [{ id: 'blocked', label: '禁用组内' }],
        },
      ],
    },
  })
  const [open, locked, nested] = wrapper.findAll('.n-menu-item')
  await locked.trigger('pointerenter')
  await nested.trigger('focusin')
  expect(wrapper.emitted('intent')).toBeUndefined()
  await open.trigger('focusin')
  expect(wrapper.emitted('intent')).toEqual([[0]])
  expect(wrapper.emitted('select')).toBeUndefined()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
})
