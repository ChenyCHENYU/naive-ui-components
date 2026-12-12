import { expect, test, vi } from 'vitest'
import { exportTableData } from '../../src/components/C_Table/composables/useTableExport'

const xlsx = vi.hoisted(() => {
  let resolve!: () => void
  const ready = new Promise<void>(done => {
    resolve = done
  })
  return {
    ready,
    resolve: () => resolve(),
    writeFile: vi.fn(),
    aoaToSheet: vi.fn(() => ({})),
  }
})
vi.mock('xlsx', async () => {
  await xlsx.ready
  return {
    utils: {
      aoa_to_sheet: xlsx.aoaToSheet,
      book_new: () => ({}),
      book_append_sheet: vi.fn(),
    },
    writeFile: xlsx.writeFile,
  }
})

test('revoked ownership during the XLSX chunk load prevents file generation and a fresh owner can export', async () => {
  let active = true
  const pending = exportTableData(
    [{ name: 'Old report' }],
    [{ key: 'name', title: 'Name' }],
    { format: 'xlsx', filename: 'old-report' },
    () => active
  )
  active = false
  xlsx.resolve()
  await pending
  expect(xlsx.aoaToSheet).not.toHaveBeenCalled()
  expect(xlsx.writeFile).not.toHaveBeenCalled()

  await exportTableData(
    [{ name: 'New report', internal: 'private', 0: 42 }],
    [
      { key: 'name', title: 'Name' },
      { key: 'internal', title: 'Internal', allowExport: false },
      { key: 0, title: 'Metric' },
    ],
    { format: 'xlsx', filename: 'new-report' }
  )
  expect(xlsx.aoaToSheet).toHaveBeenCalledWith([
    ['Name', 'Metric'],
    ['New report', '42'],
  ])
  expect(xlsx.writeFile).toHaveBeenCalledWith({}, 'new-report.xlsx')
})

test('a revoked owner cannot initiate CSV download', async () => {
  const createUrl = vi.spyOn(URL, 'createObjectURL')
  await exportTableData(
    [{ name: 'Old report' }],
    [{ key: 'name', title: 'Name' }],
    { format: 'csv' },
    () => false
  )
  expect(createUrl).not.toHaveBeenCalled()
})

test('CSV omits excluded fields and includes numeric field keys', async () => {
  const createUrl = vi
    .spyOn(URL, 'createObjectURL')
    .mockReturnValue('blob:export')
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await exportTableData(
    [{ 0: 'zero', internal: 'private' }],
    [
      { key: 0, title: 'Metric' },
      { key: 'internal', title: 'Internal', allowExport: false },
    ]
  )
  const [file] = createUrl.mock.lastCall!
  expect((await (file as Blob).text()).trim()).toBe('Metric\nzero')
})
