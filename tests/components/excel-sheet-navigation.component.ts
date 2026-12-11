import { expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import * as XLSX from 'xlsx'
import ExcelViewer from '../../src/components/C_FilePreview/components/ExcelViewer/index.vue'
import { loadExcel } from '../../src/components/C_FilePreview/data'
import { loadInteractiveExcel } from '../../src/components/C_FilePreview/excelWorkerClient'
import type { ExcelSheet } from '../../src/components/C_FilePreview/types'

test('真实 Element Plus 页签显示工作表名称，点击后按需读取并切换数据', async () => {
  const loadReview = vi.fn(() => ({
    data: [{ A: { value: '跨表核对' } }],
    columns: [{ key: 'A', title: '工作项', width: 120 }],
  }))
  const sheets: ExcelSheet[] = [
    {
      name: '结算明细',
      merges: [],
      columns: [{ key: 'A', title: '业务编号', width: 120 }],
      data: [{ A: { value: '000042', displayValue: '000042' } }],
    },
    {
      name: '复核记录',
      merges: [],
      columns: [],
      data: [],
      load: loadReview,
    },
  ]
  const wrapper = mount(ExcelViewer, {
    props: { sheets },
    global: { stubs: { C_Icon: true } },
  })
  const tabs = wrapper.findAll('[role="tab"]')
  expect(tabs.map(tab => tab.text())).toEqual(['结算明细', '复核记录'])
  expect(loadReview).not.toHaveBeenCalled()
  expect(wrapper.get('.excel-table').text()).toContain('000042')

  await tabs[1].trigger('click')
  expect(loadReview).toHaveBeenCalledOnce()
  expect(wrapper.get('.excel-info').text()).toContain('当前工作表: 复核记录')
  expect(wrapper.get('.excel-table').text()).toContain('跨表核对')
  expect(wrapper.get('.excel-table').text()).not.toContain('000042')

  await tabs[0].trigger('click')
  expect(wrapper.get('.excel-table').text()).toContain('000042')
  expect(wrapper.get('.excel-table').text()).not.toContain('跨表核对')

  await tabs[1].trigger('click')
  expect(wrapper.get('.excel-table').text()).toContain('跨表核对')
  expect(loadReview).toHaveBeenCalledOnce()

  const loadReplacement = vi.fn(() => ({
    data: [{ A: { value: '新文件同名工作表' } }],
    columns: [{ key: 'A', title: '业务编号', width: 120 }],
  }))
  await wrapper.setProps({
    sheets: [sheets[0], { ...sheets[1], load: loadReplacement }],
  })
  await wrapper.findAll('[role="tab"]')[1].trigger('click')
  expect(wrapper.get('.excel-table').text()).toContain('新文件同名工作表')
  expect(loadReplacement).toHaveBeenCalledOnce()
})

test('无 Worker 时保留可读工作表，编程接口保留原有首表错误语义', async () => {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, { '!ref': 'A1:A5' }, '超限表')
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([['可预览的数据']]),
    '可读表'
  )
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' })
  const file = new File([bytes], 'sample.xlsx')
  const limits = { maxCells: 4 }
  const { signal } = new AbortController()
  vi.stubGlobal('Worker', undefined)
  try {
    const { sheets } = await loadInteractiveExcel(file, limits, signal)
    const wrapper = mount(ExcelViewer, {
      props: { sheets },
      global: { stubs: { C_Icon: true } },
    })
    expect(wrapper.get('.excel-empty').text()).toContain('预览上限')
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs.map(tab => tab.text())).toEqual(['超限表', '可读表'])
    await tabs[1].trigger('click')
    expect(wrapper.get('.excel-table').text()).toContain('可预览的数据')
    await tabs[0].trigger('click')
    expect(wrapper.get('.excel-empty').text()).toContain('预览上限')
    await expect(loadExcel(file, limits)).rejects.toThrow('预览上限')
    wrapper.unmount()
  } finally {
    vi.unstubAllGlobals()
  }
})
