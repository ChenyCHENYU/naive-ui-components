import { expect, test } from 'bun:test'
import { getExportColumns } from '../src/components/C_Table/composables/useTableExport'
import type { TableColumn } from '../src/components/C_Table/types'

const columns: TableColumn[] = [
  { type: 'index', key: 'rank', title: '序号' },
  { key: 0, title: '首炉重量' },
  { key: 'amount', title: '数量' },
  { key: 'remark', title: '内部备注', allowExport: false },
  {
    type: 'group',
    title: '成本',
    allowExport: false,
    children: [{ key: 'price', title: '底价' }],
  },
  {
    type: 'group',
    title: '备用',
    visible: false,
    children: [{ key: 'alternate', title: '替代料号' }],
  },
]

test('exports business columns in display order, including numeric keys', () => {
  expect(getExportColumns(columns).map(column => column.key)).toEqual([
    0,
    'amount',
  ])
})

test('explicit keys can select hidden fields but respect column and group export exclusions', () => {
  const keys = ['alternate', 'price', 'remark', '0', 'rank']
  expect(getExportColumns(columns, keys).map(column => column.key)).toEqual([
    0,
    'alternate',
  ])
})
