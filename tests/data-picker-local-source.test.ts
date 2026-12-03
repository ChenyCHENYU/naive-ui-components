import { expect, test } from 'bun:test'
import { createLocalDataPickerSource } from '../src/components/C_DataPicker/localSource'

const rows = [
  { id: 0, code: 0, name: '钢卷 A' },
  { id: 1, code: '0', name: '钢卷 B' },
  { id: 2, code: 'M02', name: '铁板' },
]

test('本地选择器先筛选再分页，批量回显保留业务编码类型', async () => {
  const source = createLocalDataPickerSource({
    rows,
    rowKey: 'id',
    value: row => row.code,
    label: row => row.name,
    searchText: row => `${row.code} ${row.name}`,
  })
  const { signal } = new AbortController()
  const page = await source.request({
    page: 2,
    pageSize: 1,
    search: ' 钢卷 ',
    signal,
  })
  expect(page).toEqual({ rows: [rows[1]], total: 2 })
  expect(
    await source.request({ page: 1, pageSize: 3, search: 'm02', signal })
  ).toEqual({ rows: [rows[2]], total: 1 })
  expect(await source.resolve?.([0, '0'], signal)).toEqual(rows.slice(0, 2))
  expect(await source.resolve?.(['0'], signal)).toEqual([rows[1]])
  await expect(
    source.request({
      page: 1,
      pageSize: 1,
      search: '',
      signal: AbortSignal.abort(),
    })
  ).rejects.toThrow()
})

test('本地候选组合类型化条件与关键词，精确回显仍查完整候选范围', async () => {
  const source = createLocalDataPickerSource({
    rows,
    rowKey: 'id',
    value: row => row.code,
    label: row => row.name,
    filter: (row, filters: Readonly<{ minimumId: number }> | undefined) =>
      row.id >= (filters?.minimumId ?? 0),
  })
  const { signal } = new AbortController()
  const request = { page: 1, pageSize: 1, search: ' 钢卷 ', signal }
  expect(await source.request(request)).toEqual({ rows: [rows[0]], total: 2 })
  expect(
    await source.request({ ...request, filters: { minimumId: 1 } })
  ).toEqual({ rows: [rows[1]], total: 1 })
  expect(await source.resolve?.([0], signal)).toEqual([rows[0]])
})

test('自定义筛选可以接管关键词，并保留取消语义', async () => {
  const controller = new AbortController()
  const source = createLocalDataPickerSource<
    (typeof rows)[number],
    string | number
  >({
    rows,
    rowKey: 'id',
    value: row => row.code,
    label: row => row.name,
    searchText: false,
    filter: (row, _, { search }) => {
      if (search === 'cancel') controller.abort()
      return String(row.code) === search
    },
  })
  const request = { page: 1, pageSize: 10, signal: controller.signal }
  expect(await source.request({ ...request, search: 'M02' })).toEqual({
    rows: [rows[2]],
    total: 1,
  })
  await expect(
    source.request({ ...request, search: 'cancel' })
  ).rejects.toThrow()
})
