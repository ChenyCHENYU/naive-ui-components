import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import PageLoading from '../../src/components/C_PageLoading/index.vue'

test('PageLoading shows a teleported status and inherits Element Plus theme roles', async () => {
  const wrapper = mount(PageLoading, {
    props: { show: false, label: '正在读取', description: '订单明细' },
  })
  expect(document.body.querySelector('.c-page-loading')).toBeNull()
  await wrapper.setProps({ show: true })
  const pane = document.body.querySelector<HTMLElement>('.c-page-loading')!
  expect(pane.querySelector('[role="status"]')?.textContent).toContain(
    '订单明细'
  )
  expect(pane.style.getPropertyValue('--c-theme-primary')).toContain(
    'var(--el-color-primary'
  )
  await wrapper.setProps({ color: '#ab1234' })
  expect(pane.style.color).toBe('#ab1234')
  await wrapper.setProps({ show: false })
  expect(document.body.querySelector('.c-page-loading')).toBeNull()
  wrapper.unmount()
})
