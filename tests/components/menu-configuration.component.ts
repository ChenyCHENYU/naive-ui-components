import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { h, nextTick } from 'vue'
import { ElMenu } from 'element-plus'
import C_Menu from '../../src/components/C_Menu/index.vue'

const options = [{ key: 'home', label: '首页', icon: () => h('span', '图标') }]

test('Element 菜单支持独立的常态和收起图标尺寸', async () => {
  const wrapper = mount(C_Menu, {
    props: { options, iconSize: 18 },
  })
  const native = wrapper.getComponent(ElMenu)
  const style = () => wrapper.get('.c-menu-icon').attributes('style')
  expect(native.props('collapse')).toBe(false)
  expect(style()).toContain('font-size: 18px')

  await wrapper.setProps({ collapsed: true })
  expect(native.props('collapse')).toBe(true)
  expect(style()).toContain('font-size: 22px')

  await wrapper.setProps({ iconSize: 20, collapsedIconSize: 18 })
  expect(style()).toContain('font-size: 18px')
  await wrapper.setProps({ collapsed: false })
  expect(style()).toContain('font-size: 20px')

  await wrapper.setProps({ iconSize: undefined })
  expect(style()).toContain('font-size: 16px')
  wrapper.unmount()
})

test('菜单保留数字与字符串身份，以及独立预取意图和选中事件', async () => {
  const wrapper = mount(C_Menu, {
    props: {
      modelValue: '0',
      options: [
        { key: 0, label: '数字' },
        { key: '0', label: '字符串' },
      ],
    },
  })
  const [numeric, text] = wrapper.findAll('.el-menu-item')
  expect(text.classes()).toContain('is-active')
  await numeric.trigger('pointerenter')
  expect(wrapper.emitted('intent')).toEqual([[0]])
  expect(wrapper.emitted('select')).toBeUndefined()
  await numeric.trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([[0]])
  expect(wrapper.emitted('select')).toEqual([[0]])
  await wrapper.setProps({ modelValue: 0 })
  expect(numeric.classes()).toContain('is-active')
  wrapper.unmount()
})

test('展开状态以宿主为准，宿主同意或撤回时同步原生子菜单', async () => {
  const wrapper = mount(C_Menu, {
    props: {
      options: [
        {
          key: 'parent',
          label: '父级',
          children: [{ key: 'child', label: '子级' }],
        },
      ],
      expandedKeys: [],
    },
  })
  const title = wrapper.get('.el-sub-menu__title')
  const opened = () =>
    wrapper.get('.el-sub-menu').classes().includes('is-opened')
  await title.trigger('click')
  await nextTick()
  expect(wrapper.emitted('update:expandedKeys')).toEqual([[['parent']]])
  expect(opened()).toBe(false)
  await wrapper.setProps({ expandedKeys: ['parent'] })
  expect(opened()).toBe(true)
  await wrapper.setProps({ expandedKeys: [] })
  expect(opened()).toBe(false)
  wrapper.unmount()
})

test('禁用项和禁用分组的子项均不启动路由预取', async () => {
  const wrapper = mount(C_Menu, {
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
  const [blocked, nested, enabled] = wrapper.findAll('.el-menu-item')
  await blocked.trigger('pointerenter')
  await nested.trigger('focusin')
  expect(wrapper.emitted('intent')).toBeUndefined()
  await enabled.trigger('pointerenter')
  expect(wrapper.emitted('intent')).toEqual([['open']])
})
