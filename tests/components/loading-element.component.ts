import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import Loading from '../../src/components/C_Loading/index.vue'

test('Loading preserves SVG references and follows the Element primary token', async () => {
  const wrapper = mount(Loading, { props: { size: 32, label: '读取数据' } })
  const status = wrapper.get<HTMLElement>('[role="status"]')
  expect(status.attributes('aria-label')).toBe('读取数据')
  expect(status.element.style.getPropertyValue('--c-loading-size')).toBe('32px')
  expect(status.element.style.getPropertyValue('--c-theme-primary')).toContain(
    '--el-color-primary'
  )
  const gradient = wrapper.get('linearGradient').attributes('id')
  expect(wrapper.find(`[stroke="url(#${gradient})"]`).exists()).toBe(true)
  await wrapper.setProps({ color: '#aabbcc' })
  expect(status.element.style.color).toBe('#aabbcc')
  wrapper.unmount()
})
