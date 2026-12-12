import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import TablePagination from '../../src/components/C_Table/components/TablePagination'
import { ElSelect } from 'element-plus'
import { expect, test, vi } from 'vitest'
import C_Table from '../../src/components/C_Table/index.vue'

test('the page-size menu keeps custom labels, numeric values and its disabled state', async () => {
  const onUpdatePageSize = vi.fn()
  const pagination = {
    pageSize: 10,
    itemCount: 200,
    showSizePicker: true,
    pageSizes: [10, { label: '每页两打', value: 24 }],
    onUpdatePageSize,
  }
  const wrapper = mount(TablePagination, {
    props: { pagination },
    attachTo: document.body,
  })
  const menu = wrapper.get('.c-table-pagination__page-size')
  expect(menu.get('input').attributes('aria-label')).toBe('每页条数')
  await menu.get('.el-select__wrapper').trigger('click')
  await flushPromises()
  const options = new DOMWrapper(document.body).findAll('[role="option"]')
  expect(options.map(item => item.text())).toEqual(['10 条/页', '每页两打'])
  await options[1].trigger('click')
  expect(onUpdatePageSize.mock.calls).toEqual([[24]])
  await wrapper.setProps({ pagination: { ...pagination, disabled: true } })
  expect(menu.get('input').element.disabled).toBe(true)
})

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
      .findAll('.el-pager .number')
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
    const pager = wrapper.getComponent(TablePagination)
    expect(pager.element.firstElementChild?.textContent).toBe('共 20000 条')
    expect(pager.find('.c-table-pagination__suffix').exists()).toBe(false)
    expect(pager.find('.el-pagination__jump').exists()).toBe(true)
    expect(pager.props('pagination').showQuickJumpDropdown).toBe(false)
    expect(pager.findAll('.el-pager .number').map(item => item.text())).toEqual(
      ['1', '2', '3', '4', '5', '6', '2000']
    )
    await pager.get('.el-pager .more').trigger('click')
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
    expect(wrapper.findComponent(TablePagination).exists()).toBe(true)
    await wrapper.setProps({
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', remote: true, total: 0 },
      },
    })
    expect(wrapper.findComponent(TablePagination).exists()).toBe(false)
    await wrapper.setProps({
      data: [{ id: 1 }],
      config: {
        toolbar: { show: false },
        pagination: { variant: 'numbered', remote: true, total: 1 },
      },
    })
    const pager = wrapper.getComponent(TablePagination)
    expect(pager.get('.c-table-pagination__prefix').text()).toBe('共 1 条')
    expect(pager.get('.el-pager .is-active').text()).toBe('1')
    expect(pager.find('.c-table-pagination__page-size').exists()).toBe(true)
    expect(pager.find('.el-pagination__jump').exists()).toBe(false)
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
    global: { stubs: { C_Icon: true } },
  })
  try {
    const pager = wrapper.getComponent(TablePagination)
    const clickPage = async (page: string) =>
      pager
        .findAll('.el-pager .number')
        .find(item => item.text() === page)!
        .trigger('click')

    await clickPage('4')
    wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 20)
    await flushPromises()
    expect(pager.props('pagination').page).toBe(1)
    expect(pager.props('pagination').pageSize).toBe(20)
    expect(wrapper.emitted('pagination-change')).toEqual([
      [4, 10],
      [1, 20],
    ])
    await clickPage('2')
    await wrapper.setProps({
      config: { toolbar: { show: false }, pagination: { variant: 'classic' } },
    })
    expect(pager.props('pagination').page).toBe(2)
    expect(pager.props('pagination').pageSize).toBe(20)
    expect(pager.get('.c-table-pagination__suffix').text()).toBe('第 21-40 条')
    expect(wrapper.emitted('pagination-change')).toEqual([
      [4, 10],
      [1, 20],
      [2, 20],
    ])
  } finally {
    wrapper.unmount()
  }
})
