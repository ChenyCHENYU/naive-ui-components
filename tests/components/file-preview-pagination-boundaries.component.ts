import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ElPagination } from 'element-plus'
import WordViewer from '../../src/components/C_FilePreview/components/WordViewer/index.vue'
import ExcelViewer from '../../src/components/C_FilePreview/components/ExcelViewer/index.vue'
import { processExcelSheet } from '../../src/components/C_FilePreview/excel'

test('Word outline navigation stays inside its own document, including special IDs', async () => {
  const targets: string[] = []
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (
    this: Element
  ) {
    targets.push(this.textContent ?? '')
  })
  const heading = { id: 'heading:0', text: 'Heading', level: 1 }
  mount(WordViewer, {
    attachTo: document.body,
    props: { content: '<h1 id="heading:0">First</h1>', headings: [heading] },
    global: { stubs: { C_Icon: true } },
  })
  const second = mount(WordViewer, {
    attachTo: document.body,
    props: { content: '<h1 id="heading:0">Second</h1>', headings: [heading] },
    global: { stubs: { C_Icon: true } },
  })
  await second.get('.outline-item').trigger('click')
  expect(targets).toEqual(['Second'])
})

test('Excel projects a cross-page merged anchor and spans without changing parsed data', async () => {
  const merges = [{ s: { r: 48, c: 0 }, e: { r: 102, c: 1 } }]
  const worksheet = { '!ref': 'A1:C110', A49: { t: 's', v: '业务组' } }
  const sheet = {
    name: 'Sheet',
    merges,
    ...processExcelSheet(worksheet, merges),
  }
  const original = JSON.stringify(sheet)
  const wrapper = mount(ExcelViewer, {
    props: { sheets: [sheet] },
    global: { stubs: { C_Icon: true } },
  })
  const pagination = wrapper.getComponent(ElPagination)
  const anchor = () =>
    wrapper.findAll('.excel-cell').find(cell => cell.text() === '业务组')!
  expect(anchor().attributes('rowspan')).toBe('2')
  expect(anchor().attributes('colspan')).toBe('2')
  pagination.vm.$emit('update:current-page', 2)
  await flushPromises()
  expect(anchor().attributes('rowspan')).toBe('50')
  expect(anchor().attributes('colspan')).toBe('2')
  expect(anchor().attributes('style') ?? '').not.toContain('display: none')
  pagination.vm.$emit('update:current-page', 3)
  await flushPromises()
  expect(anchor().attributes('rowspan')).toBe('3')
  pagination.vm.$emit('update:page-size', 100)
  await flushPromises()
  expect(anchor().attributes('rowspan')).toBe('52')
  expect(JSON.stringify(sheet)).toBe(original)
})

test('Excel limits wide-sheet DOM across column and row pages and keeps clipped merge content', async () => {
  const merges = [
    { s: { r: 2, c: 56 }, e: { r: 2, c: 58 } },
    { s: { r: 48, c: 56 }, e: { r: 50, c: 58 } },
  ]
  const worksheet = {
    '!ref': 'A1:ALL100',
    BE3: { t: 's', v: '跨列分组' },
    BE49: { t: 's', v: '跨行列分组' },
  }
  const sheet = {
    name: '宽表',
    merges,
    ...processExcelSheet(worksheet, merges),
  }
  const wrapper = mount(ExcelViewer, {
    props: { sheets: [sheet] },
    global: { stubs: { C_Icon: true } },
  })
  const [columns, rows] = wrapper.findAllComponents(ElPagination)
  const cell = (text: string) =>
    wrapper.findAll('.excel-cell').find(cell => cell.text() === text)!
  expect(wrapper.findAll('th, td').length).toBeLessThanOrEqual(3000)
  expect(wrapper.get('.excel-column-pagination').text()).toContain('A–BE')
  expect(cell('跨列分组').attributes('colspan')).toBe('1')
  expect(cell('跨行列分组').attributes('rowspan')).toBe('2')

  const table = wrapper.get('.excel-table-wrapper').element
  table.scrollLeft = 100
  columns.vm.$emit('update:current-page', 2)
  await flushPromises()
  expect(table.scrollLeft).toBe(0)
  expect(wrapper.get('.excel-column-pagination').text()).toContain('BF–')
  expect(wrapper.get('.column-letter').text()).toBe('BF')
  expect(cell('跨列分组').attributes('colspan')).toBe('2')
  expect(cell('跨行列分组').attributes('colspan')).toBe('2')

  rows.vm.$emit('update:current-page', 2)
  await flushPromises()
  expect(cell('跨行列分组').attributes('rowspan')).toBe('1')
  expect(cell('跨行列分组').attributes('colspan')).toBe('2')
  expect(wrapper.findAll('th, td').length).toBeLessThanOrEqual(3000)

  rows.vm.$emit('update:page-size', 100)
  await flushPromises()
  expect(wrapper.findAllComponents(ElPagination)).toHaveLength(2)
  expect(wrapper.get('.excel-pagination').text()).toContain('100')
  expect(cell('跨行列分组').attributes('rowspan')).toBe('3')
  expect(wrapper.findAll('th, td').length).toBeLessThanOrEqual(3000)
  rows.vm.$emit('update:page-size', 50)
  await flushPromises()
  expect(wrapper.get('.excel-pagination').text()).toContain('50')
  expect(cell('跨行列分组').attributes('rowspan')).toBe('2')
  expect(sheet.data[48].col_56.colspan).toBe(3)
  expect(sheet.data[50].col_57.hidden).toBe(true)
  wrapper.unmount()
})
