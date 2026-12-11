import { flushPromises, mount } from '@vue/test-utils'
import { NPagination } from 'naive-ui'
import { expect, test } from 'vitest'
import C_Table from '../../src/components/C_Table/index.vue'

test('classic pagination renders inclusive ranges and a real empty state', async () => {
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: Array.from({ length: 12 }, (_, id) => ({ id })),
      columns: [{ key: 'id', title: '编号' }],
      config: { toolbar: { show: false }, pagination: { pageSize: 10 } },
    },
    global: { stubs: { C_Icon: true } },
  })
  try {
    await flushPromises()
    expect(
      wrapper.get('.pagination-wrapper').element.firstElementChild?.textContent
    ).toBe('共 12 条')
    expect(wrapper.get('.pagination-wrapper').text()).toContain('第 1-10 条')
    const second = wrapper
      .findAll('.n-pagination-item')
      .find(item => item.text() === '2')!
    await second.trigger('click')
    await flushPromises()
    expect(wrapper.get('.pagination-wrapper').text()).toContain('第 11-12 条')
    expect(wrapper.findAll('tbody > tr')).toHaveLength(2)
    await wrapper.setProps({ data: [] })
    await flushPromises()
    expect(wrapper.get('.pagination-wrapper').text()).toContain('暂无数据')
  } finally {
    wrapper.unmount()
  }
})

test('a restored remote page reaches the native pager when its total arrives', async () => {
  const pagination = { page: 3, pageSize: 10, remote: true }
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: [],
      columns: [{ key: 'id', title: '编号' }],
      config: { pagination: { ...pagination, total: 0 } },
    },
    global: { stubs: { C_Icon: true } },
  })
  try {
    expect(wrapper.get('.pagination-wrapper').text()).toContain('暂无数据')
    await wrapper.setProps({
      data: [{ id: 21 }],
      config: { pagination: { ...pagination, total: 40 } },
    })
    await flushPromises()
    expect(wrapper.get('.pagination-wrapper').text()).toContain('第 21-30 条')
    expect(wrapper.emitted('pagination-change')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

test('numbered pagination shows a bounded page window and jumps to its nearest hidden page', async () => {
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: [{ id: 1 }],
      columns: [{ key: 'id', title: '编号' }],
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', remote: true, total: 20_000 },
      },
    },
    global: { stubs: { C_Icon: true } },
  })
  try {
    const pager = wrapper.getComponent(NPagination)
    expect(pager.element.firstElementChild?.textContent).toBe('共 20000 条')
    expect(pager.find('.n-pagination-suffix').exists()).toBe(false)
    expect(pager.find('.n-pagination-quick-jumper').exists()).toBe(true)
    expect(pager.props('showQuickJumpDropdown')).toBe(false)
    expect(
      pager.findAll('.n-pagination-item--clickable').map(item => item.text())
    ).toEqual(['1', '2', '3', '4', '5', '2000'])
    await pager
      .get(
        '.n-pagination-item:not(.n-pagination-item--clickable, .n-pagination-item--button)'
      )
      .trigger('click')
    expect(wrapper.emitted('pagination-change')).toEqual([[6, 10]])
  } finally {
    wrapper.unmount()
  }
})

test('numbered pagination hides confirmed empty results and keeps page size on one page', async () => {
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: [],
      columns: [{ key: 'id', title: '编号' }],
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', remote: true },
      },
    },
    global: { stubs: { C_Icon: true } },
  })
  try {
    expect(wrapper.findComponent(NPagination).exists()).toBe(true)
    await wrapper.setProps({
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', remote: true, total: 0 },
      },
    })
    expect(wrapper.findComponent(NPagination).exists()).toBe(false)
    await wrapper.setProps({
      data: [{ id: 1 }],
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', remote: true, total: 1 },
      },
    })
    const pager = wrapper.getComponent(NPagination)
    expect(pager.get('.n-pagination-prefix').text()).toBe('共 1 条')
    expect(pager.get('.n-pagination-item--active').text()).toBe('1')
    expect(pager.find('.n-select').exists()).toBe(true)
    expect(pager.find('.n-pagination-quick-jumper').exists()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

test('changing page size emits once and switching variant preserves the current page and size', async () => {
  const wrapper = mount(C_Table<{ id: number }>, {
    props: {
      data: Array.from({ length: 50 }, (_, id) => ({ id })),
      columns: [{ key: 'id', title: '编号' }],
      config: { toolbar: { show: false }, pagination: { variant: 'numbered' } },
    },
    global: { stubs: { C_Icon: true, Teleport: true } },
  })
  try {
    const pager = wrapper.getComponent(NPagination)
    const clickPage = async (page: string) =>
      pager
        .findAll('.n-pagination-item--clickable')
        .find(item => item.text() === page)!
        .trigger('click')

    await clickPage('4')
    await pager.get('.n-base-selection').trigger('click')
    await flushPromises()
    await pager
      .findAll('.n-base-select-option')
      .find(option => option.text().includes('20'))!
      .trigger('click')
    await flushPromises()
    expect(pager.props('page')).toBe(1)
    expect(pager.props('pageSize')).toBe(20)
    expect(wrapper.emitted('pagination-change')).toEqual([
      [4, 10],
      [1, 20],
    ])
    await clickPage('2')
    await wrapper.setProps({
      config: { toolbar: { show: false }, pagination: { variant: 'classic' } },
    })
    expect(pager.props('page')).toBe(2)
    expect(pager.props('pageSize')).toBe(20)
    expect(pager.get('.n-pagination-suffix').text()).toBe('第 21-40 条')
    expect(wrapper.emitted('pagination-change')).toEqual([
      [4, 10],
      [1, 20],
      [2, 20],
    ])
  } finally {
    wrapper.unmount()
  }
})
