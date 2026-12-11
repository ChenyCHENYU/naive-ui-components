import { createApp, h } from 'vue'
import 'element-plus/dist/index.css'
import { C_Select } from '@robot-admin/element-plus-components/C_Select'
import { C_AutoComplete } from '@robot-admin/element-plus-components/C_AutoComplete'
import { C_DataPicker } from '@robot-admin/element-plus-components/C_DataPicker'
import { C_Form } from '@robot-admin/element-plus-components/C_Form'
import { C_FormSearch } from '@robot-admin/element-plus-components/C_FormSearch'
import { C_Tree } from '@robot-admin/element-plus-components/C_Tree'
import { C_OrgChart } from '@robot-admin/element-plus-components/C_OrgChart'
import { C_UserPicker } from '@robot-admin/element-plus-components/C_UserPicker'
import { C_WorkFlow } from '@robot-admin/element-plus-components/C_WorkFlow'
import { C_Table } from '@robot-admin/element-plus-components/C_Table'
import '@robot-admin/element-plus-components/C_Select/style.css'
import '@robot-admin/element-plus-components/C_AutoComplete/style.css'
import '@robot-admin/element-plus-components/C_DataPicker/style.css'
import '@robot-admin/element-plus-components/C_Form/style.css'
import '@robot-admin/element-plus-components/C_FormSearch/style.css'
import '@robot-admin/element-plus-components/C_Tree/style.css'
import '@robot-admin/element-plus-components/C_OrgChart/style.css'
import '@robot-admin/element-plus-components/C_UserPicker/style.css'
import '@robot-admin/element-plus-components/C_WorkFlow/style.css'
import '@robot-admin/element-plus-components/C_Table/style.css'

const rows = [{ id: 0, name: 'Consumer', code: '001' }]
const source = {
  value: row => row.id,
  label: row => row.name,
  request: async () => ({ rows, total: rows.length }),
  resolve: async values => rows.filter(row => values.includes(row.id)),
}
createApp({
  render: () =>
    h('main', [
      h(C_Tree, {
        data: [{ key: 0, label: 'Root', isLeaf: false }],
        keyField: 'key',
        labelField: 'label',
        checkable: true,
        searchSource: {
          request: async () => [
            [
              { key: 0, label: 'Root', isLeaf: false },
              { key: 1, label: 'Leaf', isLeaf: true },
            ],
          ],
        },
      }),
      h(C_OrgChart, {
        data: {
          id: 0,
          label: 'Company',
          children: [{ id: 1, label: 'Team' }],
        },
        selectedKey: 0,
        lineStyle: 'stepped',
      }),
      h(C_Table, {
        data: rows,
        columns: [
          {
            type: 'group',
            title: 'Details',
            children: [{ key: 'name', title: 'Name' }],
          },
        ],
        config: { pagination: false },
      }),
      h(C_Select, { source, modelValue: 0 }),
      h(C_UserPicker, { source: { ...source, rowKey: 'id' }, modelValue: 0 }),
      h(C_WorkFlow, { readonly: true }),
      h(C_AutoComplete, {
        source,
        modelValue: '',
        renderLabel: row => h('span', [row.name, h('small', row.code)]),
      }),
      h(C_DataPicker, {
        source: { ...source, rowKey: 'id' },
        columns: [{ key: 'name', title: 'Name' }],
        presentation: 'popover',
      }),
      h(C_Form, {
        modelValue: { customer: null, note: '' },
        options: [
          { type: 'select', prop: 'customer', source },
          { type: 'autocomplete', prop: 'note', source },
        ],
      }),
      h(C_FormSearch, {
        modelValue: { customer: null, note: '' },
        formItemList: [
          { type: 'select', prop: 'customer', source },
          { type: 'autocomplete', prop: 'note', source },
        ],
      }),
    ]),
}).mount('#app')
