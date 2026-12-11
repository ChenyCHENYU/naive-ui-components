import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { expect, test } from 'vitest'
import Density from '../../src/components/C_Density/index.vue'
import { fieldNodeKey } from '../../src/components/C_Form/layouts/fieldNode'
import Tree from '../../src/components/C_Tree/index.vue'

test('布局优先使用显式 VNode 键，无键时按路径或位置区分字段', () => {
  const identity = Symbol('field')
  expect(
    fieldNodeKey(h('div', { key: identity, path: 'name' }), 'fallback')
  ).toBe(identity)
  expect(fieldNodeKey(h('div', { key: 0, path: 'name' }), 'fallback')).toBe(0)
  expect(fieldNodeKey(h('div', { path: 'name' }), 'fallback')).toBe('name')
  expect(fieldNodeKey(h('div'), 'fallback')).toBe('fallback')
})

test('树使用区域密度，同时保留实例显式覆盖', async () => {
  const density = ref<'compact' | 'comfortable'>('compact')
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          Density,
          { density: density.value },
          {
            default: () => [
              h(Tree, { data: [] }),
              h(Tree, { data: [], density: 'default' }),
            ],
          }
        ),
    })
  )
  const heights = () =>
    wrapper
      .findAll<HTMLElement>('.c-tree-surface')
      .map(instance =>
        instance.element.style.getPropertyValue('--c-tree-row-height')
      )
  expect(heights()).toEqual(['28px', '34px'])
  density.value = 'comfortable'
  await nextTick()
  expect(heights()).toEqual(['40px', '34px'])
  wrapper.unmount()
})
