import { mount } from '@vue/test-utils'
import { ElButton, ElTooltip } from 'element-plus'
import { expect, test } from 'vitest'
import ThemeToggle from '../../src/components/C_Theme/index.vue'

test.each([
  ['system', 'light'],
  ['light', 'dark'],
  ['dark', 'system'],
] as const)(
  'ThemeToggle requests %s → %s without changing the document theme',
  async (current, next) => {
    const documentTheme = document.documentElement.className
    const wrapper = mount(ThemeToggle, { props: { modelValue: current } })
    const button = wrapper.getComponent(ElButton)
    const tooltip = wrapper.getComponent(ElTooltip)
    expect(button.attributes('aria-label')).toBe(tooltip.props('content'))
    await button.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[next]])
    expect(document.documentElement.className).toBe(documentTheme)
    wrapper.unmount()
  }
)
