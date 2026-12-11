import { mount } from '@vue/test-utils'
import { ElTooltip } from 'element-plus'
import { expect, test } from 'vitest'
import AvatarGroup from '../../src/components/C_AvatarGroup/index.vue'

test('AvatarGroup uses Element overlays and preserves item and overflow actions', async () => {
  const items = [
    { id: 'a', name: 'Alice', tooltip: 'Team lead', status: 'online' as const },
    { id: 'b', name: 'Bob' },
  ]
  const wrapper = mount(AvatarGroup, {
    props: { items, max: 1, clickable: true },
    attrs: { style: { '--c-primary': '#7520cc' } },
  })
  const [itemTip, overflowTip] = wrapper.findAllComponents(ElTooltip)
  expect(itemTip.props('content')).toBe('Team lead')
  expect(overflowTip.exists()).toBe(true)
  const { style } = wrapper.element as HTMLElement
  expect(style.getPropertyValue('--c-theme-primary')).toContain(
    '--el-color-primary'
  )
  expect(style.getPropertyValue('--c-primary')).toBe('#7520cc')
  await wrapper.get('[aria-label="Alice"]').trigger('click')
  await wrapper.get('.c-avatar-group__overflow').trigger('click')
  expect(wrapper.emitted('itemClick')).toEqual([[items[0]]])
  expect(wrapper.emitted('overflowClick')).toEqual([[[items[1]]]])
})
