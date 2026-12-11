/* eslint-disable @typescript-eslint/no-require-imports -- Verify real published CJS workspace contracts. */
import Data = require('@robot-admin/element-plus-components/data')
import Workflows = require('@robot-admin/element-plus-components/workflows')
import Picker = require('@robot-admin/element-plus-components/C_DataPicker')
import Config = require('@robot-admin/element-plus-components/config')

interface Item {
  id: string
  count: number
  note: string | null
}
const exact: string | null = Data.createNumberCodec({
  storage: 'decimal-string',
}).parse('9007199254740993.01')
const patch = Data.createBatchPatch<Item>([
  { field: 'note', operation: 'clear' },
])
Data.createBatchPatch<Item>([
  // @ts-expect-error Assignments preserve the actual field type.
  { field: 'count', operation: 'set', value: 'wrong' },
])
const source: Picker.DataPickerSource<Item> = {
  rowKey: 'id',
  value: row => row.id,
  label: row => row.id,
  request: async () => ({ rows: [], total: 0 }),
}
const identitySource: Picker.DataPickerSourceInput<Item> = {
  rowKey: 'id',
  label: source.label,
  request: source.request,
}
const pickerProps: Picker.DataPickerProps<Item> = {
  source: identitySource,
  columns: [],
}
const businessValue = source.value({ id: 'one', count: 0, note: null })
void [
  exact,
  patch,
  source,
  pickerProps,
  businessValue,
  Workflows.useDataResource,
  Workflows.useTabbedQuery,
  Workflows.useValidationScope,
  Config.COMPONENT_LOCALE_KEY,
]
