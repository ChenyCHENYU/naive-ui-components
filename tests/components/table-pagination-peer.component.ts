import { mount } from '@vue/test-utils'
import { NPagination } from 'naive-ui'
import { expect, test, vi } from 'vitest'
import C_Table from '../../src/components/C_Table/index.vue'

vi.mock('naive-ui', async importOriginal => {
  const naive = await importOriginal<typeof import('naive-ui')>()
  const props: Record<string, unknown> = { ...naive.NPagination.props }
  delete props.showQuickJumpDropdown
  return { ...naive, NPagination: { ...naive.NPagination, props } }
})

test('numbered pagination keeps classic behavior with older Naive UI', async () => {
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: [],
      columns: [{ key: 'id', title: '编号' }],
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', simple: true },
      },
    },
    global: { stubs: { C_Icon: true } },
  })
  try {
    const pager = wrapper.getComponent(NPagination)
    expect(pager.get('.n-pagination-prefix').text()).toBe('共 0 条')
    expect(pager.get('.n-pagination-suffix').text()).toBe('暂无数据')
    expect(pager.props('pageSlot')).toBe(9)
    expect(pager.props('simple')).toBe(true)
    await wrapper.setProps({ data: [{ id: 1 }] })
    expect(pager.get('.n-pagination-suffix').text()).toBe('第 1-1 条')
    expect(wrapper.emitted('pagination-change')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})
