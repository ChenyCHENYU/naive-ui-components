import { mount } from '@vue/test-utils'
import { ElPagination } from 'element-plus'
import { expect, test } from 'vitest'
import C_Table from '../../src/components/C_Table/index.vue'

test('classic pagination supports a compact Element-native simple pager', async () => {
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: [],
      columns: [{ key: 'id', title: '编号' }],
      config: {
        toolbar: { show: false },
        pagination: { variant: 'classic', simple: true },
      },
    },
    global: { stubs: { C_Icon: true } },
  })
  try {
    const pager = wrapper.getComponent(ElPagination)
    expect(pager.props('layout')).toContain('slot')
    expect(wrapper.get('.c-table-pagination__prefix').text()).toBe('共 0 条')
    expect(wrapper.get('.c-table-pagination__suffix').text()).toBe('暂无数据')
    await wrapper.setProps({ data: [{ id: 1 }] })
    expect(wrapper.get('.c-table-pagination__suffix').text()).toBe('第 1-1 条')
    expect(wrapper.emitted('pagination-change')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})
